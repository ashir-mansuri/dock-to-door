// Status blocks, shift reports and the final score.
import { AREAS, areaOf, product } from '../data/warehouse.ts';
import { DATES, SHIFTS, TRAILERS } from '../data/trailers.ts';
import { clock, count, dollars, mismatches, SHIFT_END, sum } from './core.ts';
import { CAUSES, dueBins, solved } from './counting.ts';
import { otif } from './outbound.ts';
import type { Delivery, Game, HandlingUnit } from './types.ts';

export const FREE_MINUTES = 120;
const DETENTION_RATE = 75;

/** Four people at $24 an hour, paid 1.5 times */
const OVERTIME_RATE = 144;

/** Tasks per labor hour for full points */
const TARGET_RATE = 3.6;

export type Status = 'Not Started' | 'Partially Completed' | 'Completed';

export function progress(done: number, all: number): Status {
  if (done === 0) {
    return 'Not Started';
  }

  return done < all ? 'Partially Completed' : 'Completed';
}

/** The status block of an inbound delivery */
export function deliveryStatus(g: Game, d: Delivery) {
  const units = g.units.filter((u) => u.delivery === d.id);
  const stored = units.filter((u) => u.state === 'stored').length;

  return {
    unloading: progress(units.filter((u) => u.state !== 'trailer').length, units.length),
    receipt: progress(d.receipt ? 1 : 0, 1),
    planned: progress(units.filter((u) => g.tasks.some((t) => t.hu === u.hu && t.process === '1010')).length, units.length),
    putaway: progress(stored, units.length),
    completion: progress(d.receipt ? stored : 0, units.length),
  };
}

/** Detention in dollars: inbound trailers held at a door beyond the free time */
export const detention = (g: Game) =>
  Math.round(sum(g.trailers, (t) => (t.cutoff === null && t.docked !== null && t.left !== null ? (Math.max(0, t.left - t.docked - FREE_MINUTES) / 60) * DETENTION_RATE : 0)));

export const overtime = (g: Game) => Math.round((Math.max(0, g.minute - SHIFT_END) / 60) * OVERTIME_RATE);

/** Pallets that arrived and have no bin yet */
export const onDock = (g: Game) => g.units.filter((u) => u.state !== 'stored').length;

/** What still has to happen before the shift can end. A full rack must not trap anyone, so pallets may stay on the dock with `leave`. */
export function openWork(g: Game, leave = false): Array<string> {
  const here = g.trailers.filter((t) => t.status !== 'Completed').map((t) => `${t.cutoff === null ? 'trailer' : 'truck'} ${t.id} has not left`);
  const waiting = onDock(g);
  const receipts = g.deliveries.filter((d) => !d.receipt).length;
  const tasks = g.tasks.filter((t) => t.open && t.process === '3010').length;
  const rows = [...here];

  if (waiting > 0 && !leave) {
    rows.push(`${count(waiting, 'pallet')} ${waiting === 1 ? 'is' : 'are'} not put away`);
  }

  if (receipts > 0 && leave) {
    rows.push(`goods receipt is missing for ${receipts === 1 ? 'one delivery' : `${receipts} deliveries`}`);
  }

  if (tasks > 0) {
    rows.push(`${count(tasks, 'replenishment task')} ${tasks === 1 ? 'is' : 'are'} open`);
  }

  if (g.shift === 'THU' || g.shift === 'FRI') {
    const due = g.shift === 'THU' ? dueBins(g).length : 0;
    const open = g.counts.filter((c) => c.status !== 'Posted').length;
    const gaps = g.differences.filter((d) => !d.posted).length;

    if (due > 0) {
      rows.push(`${count(due, 'bin')} due for counting`);
    }

    if (open > 0) {
      rows.push(`${count(open, 'count')} not posted`);
    }

    if (gaps > 0) {
      rows.push(`${count(gaps, 'gap')} in the difference analyzer`);
    }
  }

  return rows;
}

export interface Check {
  good: boolean;
  title: string;
  text: string;
}

function checkUnit(g: Game, u: HandlingUnit): Check | null {
  const task = g.tasks.find((t) => t.hu === u.hu && t.process === '1010');
  const { name, price } = product(u.product);
  const missing = u.qty - u.actual;
  const booked = task ? task.qty - task.actual : 0;
  const right = missing > 0 ? 'DIFD' : 'DIFW';
  const lost = missing + u.broken;

  if (!task || (lost === 0 && booked === 0)) {
    return null;
  }

  if (lost === 0) {
    return { good: false, title: `${name}: a full pallet was booked short`, text: `Pallet ${u.hu} held all ${count(u.qty, 'case')}, but ${booked} were written off.` };
  }

  const title = missing > 0 ? `${name}: the supplier sent ${count(missing, 'case')} too few` : `${name}: ${count(u.broken, 'case')} broke during putaway`;

  if (booked === lost && task.exception === right) {
    return { good: true, title, text: missing > 0 ? 'You used DIFD, so Larkfield pays only for what arrived.' : "You used DIFW, so the loss is on the warehouse's difference account, where it belongs." };
  }

  if (booked === 0) {
    return { good: false, title, text: `The task was confirmed for all ${count(u.qty, 'case')}. The system now shows ${count(lost, 'case')} that ${lost === 1 ? "doesn't" : "don't"} exist.` };
  }

  if (booked !== lost) {
    return { good: false, title, text: `You booked ${count(booked, 'case')} instead of ${lost}.` };
  }

  return {
    good: false,
    title,
    text: missing > 0 ? `You used DIFW, so the warehouse takes a loss of ${dollars(lost * price)} that the supplier should credit. DIFD was the right code.` : 'You used DIFD, which blames the supplier for damage that happened here. DIFW was the right code.',
  };
}

const percent = (share: number) => `${Math.round(share * 100)}%`;

function checkShipping(g: Game): Array<Check> {
  const { rows, onTime, inFull, charge } = otif(g, g.shift);

  if (rows.length === 0) {
    return [];
  }

  const checks = rows.flatMap(({ order, cases, sent, onTime: punctual }): Array<Check> => {
    const title = `${order.customer}, ${order.city}`;

    if (order.issued === '') {
      return [{ good: false, title, text: `The order never left. Hollis is missing ${count(cases, 'case')}.` }];
    }

    const late = punctual ? '' : `The truck left at ${clock(order.left ?? 0)}, after its ${clock(order.cutoff)} departure time. `;
    const short = sent < cases ? `${cases - sent} of ${count(cases, 'case')} did not arrive.` : '';

    return late || short ? [{ good: false, title, text: `${late}${short}`.trim() }] : [];
  });

  if (checks.length === 0) {
    checks.push({ good: true, title: 'Every order left complete and on time', text: `${count(rows.length, 'order')} for Hollis Farm & Home.` });
  }

  checks.push({ good: charge === 0, title: charge === 0 ? 'No charge from Hollis' : `Hollis charges ${dollars(charge)}`, text: `On time: ${percent(onTime)} (goal 90%). In full: ${percent(inFull)} (goal 95%). Hollis charges 3% of the goods' cost on the cases that miss a goal.` });

  return checks;
}

function checkCounting(g: Game): Array<Check> {
  return g.planted.map((p) => {
    const cause = CAUSES.find((c) => c.id === p.cause)?.text ?? '';
    const found = p.bins.every((bin) => g.differences.some((d) => d.bin === bin));
    const where = `Bin ${p.bins.join(' and ')}`;

    if (solved(g, p)) {
      return { good: true, title: cause, text: `${where}: you found the gap and its cause.` };
    }

    return { good: false, title: cause, text: found ? `${where}: you corrected the number, but the real cause was "${cause.toLowerCase()}".` : `${where}: this gap was not counted.` };
  });
}

/** The shift report */
export function review(g: Game): Array<Check> {
  const today = new Set(TRAILERS[g.shift].map((t) => t.delivery));
  const known = new Set([g.misplaced?.from, g.misplaced?.to, ...g.planted.flatMap((p) => p.bins)]);
  const counted = g.shift === 'THU' || g.shift === 'FRI';
  const wrong = mismatches(g).filter((bin) => counted || !known.has(bin));
  const cost = detention(g);
  const extra = overtime(g);
  const checks = g.units.filter((u) => today.has(u.delivery)).flatMap((u) => checkUnit(g, u) ?? []);
  checks.push(...checkShipping(g));

  if (g.shift === 'THU') {
    checks.push(...checkCounting(g));
  }

  checks.push(
    wrong.length === 0
      ? { good: true, title: 'The screen matches the shelf', text: counted ? 'Every bin in the warehouse holds what the system says.' : `Every bin you used holds what the system says${known.size > 2 ? ', apart from the ones that were wrong before your shift' : ''}.` }
      : { good: false, title: `${count(wrong.length, 'bin')} ${wrong.length === 1 ? "doesn't" : "don't"} match the system`, text: `Check ${wrong.map((bin) => `${bin} (${AREAS[areaOf(bin) ?? '0010'].name.toLowerCase()})`).join(', ')}.` },
  );

  if (onDock(g) > 0) {
    checks.push({ good: false, title: `${count(onDock(g), 'pallet')} left on the dock`, text: 'Stock without a bin can\'t be sold. Every pallet that is still there on Friday evening costs 2.5 points.' });
  }

  if (today.size > 0) {
    checks.push(
      cost === 0
        ? { good: true, title: 'No detention charges', text: `Every trailer left its door within ${FREE_MINUTES / 60} free hours.` }
        : { good: false, title: `Detention: ${dollars(cost)}`, text: `Carriers charge $${DETENTION_RATE} an hour once a trailer has stood at a door for ${FREE_MINUTES / 60} hours. Release trailers as soon as they are empty.` },
    );
  }

  checks.push(
    extra === 0
      ? { good: true, title: `Finished at ${clock(g.minute)}`, text: `No overtime: the shift ends at ${clock(SHIFT_END)}.` }
      : { good: false, title: `Finished at ${clock(g.minute)}`, text: `The shift ends at ${clock(SHIFT_END)}. The rest was overtime at 1.5 times pay: ${dollars(extra)}.` },
  );

  if (!counted && g.misplaced) {
    checks.push({ good: true, title: `Bin ${g.misplaced.to} holds a pallet that the system doesn't know`, text: "That was wrong before your shift, so it doesn't count against you. Remember the bin for Thursday's count." });
  }

  return checks;
}

const clamp = (n: number, max: number) => Math.max(0, Math.min(max, n));

/** The final score out of 100 */
export function score(g: Game) {
  const wrong = mismatches(g).length;
  const homeless = onDock(g);
  const orders = SHIFTS.flatMap((shift) => otif(g, shift).rows);
  const perfect = orders.filter((r) => r.perfect).length;
  const causes = g.planted.filter((p) => solved(g, p)).length;
  const rate = g.worked === 0 ? 0 : (g.confirmed / g.worked) * 60;

  const parts = [
    { name: 'Stock accuracy', max: 25, points: clamp(25 - 2.5 * (wrong + homeless), 25), text: `${wrong === 0 ? 'Every bin matches the system on Friday evening' : `${count(wrong, 'bin')} did not match the system on Friday evening`}${homeless > 0 ? `. ${count(homeless, 'pallet')} never left the dock` : ''}` },
    { name: 'On time and in full', max: 25, points: (25 * perfect) / Math.max(1, orders.length), text: `${perfect} of ${count(orders.length, 'order')} left complete and on time` },
    { name: 'Causes found', max: 20, points: (20 * causes) / Math.max(1, g.planted.length), text: `${causes} of ${count(g.planted.length, 'hidden error')} traced to the right cause` },
    { name: 'Clean postings', max: 15, points: clamp(15 - 1.5 * g.slips, 15), text: g.slips === 0 ? 'Every confirmation and count was right the first time' : `${count(g.slips, 'confirmation')} or counts did not say what really happened` },
    { name: 'Labor and stock rules', max: 15, points: clamp((9 * (rate - TARGET_RATE / 2)) / (TARGET_RATE / 2), 9) + clamp(6 - 3 * g.ruleBreaks, 6), text: `${rate.toFixed(1)} tasks per labor hour (goal ${TARGET_RATE}). ${g.ruleBreaks === 0 ? 'No lot was shipped too old or out of order' : `${count(g.ruleBreaks, 'lot')} shipped too old or out of order`}` },
  ].map((p) => ({ ...p, points: Math.round(p.points * 10) / 10 }));

  return { parts, total: Math.round(sum(parts, (p) => p.points)), week: `${DATES.MON} to ${DATES.FRI}` };
}
