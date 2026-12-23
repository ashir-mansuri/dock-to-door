// Physical inventory: which bins are due, counting, recounting, and posting the gaps.
import { areaOf, BINS, COUNT_EVERY, isBin, product } from '../data/warehouse.ts';
import { addStock, count, dollars, error, inBin, newUnit, ok, onHand, sum, today, workdaysBetween } from './core.ts';
import type { Cause, Count, Game, Message } from './types.ts';

/** A recount is needed above 2% of the quantity or $100 */
const RECOUNT_SHARE = 0.02;
const RECOUNT_VALUE = 100;

/** Gaps above this need Dana's approval */
export const POSTING_LIMIT = 500;

export const CAUSES: Array<{ id: Cause; text: string }> = [
  { id: 'receipt', text: 'Goods receipt posted twice' },
  { id: 'units', text: 'Units typed as cases' },
  { id: 'product', text: 'Wrong product picked' },
  { id: 'digits', text: 'Digits swapped' },
  { id: 'bin', text: 'Pallet in the wrong bin' },
  { id: 'broken', text: 'Broken in the warehouse' },
  { id: 'entry', text: 'Mistake in an earlier confirmation' },
];

/** What really is in a bin */
export function look(g: Game, bin: string) {
  const there = g.floor.filter((f) => f.bin === bin);

  return { product: there.at(0)?.product ?? '', qty: sum(there, (f) => f.qty) };
}

/** Bins with stock whose count is due, or where a picker found a problem */
export function dueBins(g: Game) {
  return BINS.flatMap((b) => {
    const id = inBin(g, b.id).at(0)?.product;
    const last = g.counted[b.id] ?? '';

    if (!id || g.counts.some((c) => c.bin === b.id && c.status !== 'Posted')) {
      return [];
    }

    const denied = g.noPick.includes(b.id);

    return denied || (last !== '' && workdaysBetween(last, today(g)) >= COUNT_EVERY[product(id).abc]) ? [{ bin: b.id, product: id, last, denied }] : [];
  });
}

export function createCounts(g: Game, bins: Array<string>, procedure: Count['procedure']): Message {
  const fresh = [...new Set(bins)].filter((bin) => isBin(bin) && !g.counts.some((c) => c.bin === bin && c.status !== 'Posted'));

  if (fresh.length === 0) {
    return error('Select storage bins without an open physical inventory document');
  }

  for (const bin of fresh) {
    g.counts.push({ id: String(3_000_010 + g.counts.length + 1), bin, product: inBin(g, bin).at(0)?.product ?? '', book: onHand(g, bin), found: null, first: null, status: 'Active', procedure });
  }

  g.minute += 1;

  return ok(`${count(fresh.length, 'physical inventory document')} created`);
}

export function enterCounts(g: Game, rows: Array<{ count: string; product: string; qty: number }>): Message {
  let recounts = 0;

  if (rows.length === 0) {
    return error('Select physical inventory documents to count');
  }

  for (const row of rows) {
    const c = g.counts.find((x) => x.id === row.count);

    if (!c || (c.status !== 'Active' && c.status !== 'Recount')) {
      return error('Select physical inventory documents that still need a count');
    }

    if (!Number.isInteger(row.qty) || row.qty < 0 || (row.qty > 0 && !row.product)) {
      return error(`Enter a whole number for bin ${c.bin}, and the product if the bin is not empty`);
    }

    c.found = { product: row.qty > 0 ? row.product : c.product, qty: row.qty };
    g.minute += 5;
    const gap = Math.abs(row.qty - c.book);
    const outside = c.found.product !== c.product || gap > c.book * RECOUNT_SHARE || gap * product(c.found.product || 'LF-1010').price > RECOUNT_VALUE;

    if (c.status === 'Active' && gap > 0 && outside) {
      c.status = 'Recount';
      c.first = row.qty;
      recounts += 1;
      continue;
    }

    c.status = 'Counted';
    const real = look(g, c.bin);

    if (real.qty !== row.qty || (real.qty > 0 && real.product !== row.product)) {
      g.slips += 1;
    }
  }

  return recounts > 0 ? { kind: 'W', text: `${count(rows.length, 'count')} saved. ${count(recounts, 'bin')} outside the tolerance: count again` } : ok(`${count(rows.length, 'count')} saved`);
}

/** Bring the system in line with a count. The same pallets keep their handling units. */
function correctStock(g: Game, bin: string, id: string, qty: number) {
  const old = inBin(g, bin).find((q) => q.product === id);
  const there = g.floor.filter((f) => f.bin === bin && f.product === id);
  const exact = sum(there, (f) => f.qty) === qty;
  g.stock = g.stock.filter((q) => q.bin !== bin);
  // Tasks that wanted the old stock are void; a wave can be released again
  g.tasks = g.tasks.filter((t) => !(t.open && t.from === bin));

  for (const row of exact ? there : [{ hu: old?.hu ?? newUnit(g), qty }]) {
    const label = g.units.find((u) => u.hu === row.hu);

    if (row.qty > 0) {
      addStock(g, { bin, hu: areaOf(bin) === '0050' ? '' : row.hu, product: id, qty: row.qty, type: 'F2', received: old?.received ?? today(g), batch: old?.batch ?? label?.batch ?? '', expires: old?.expires ?? label?.expires ?? '' });
    }
  }
}

export function postCounts(g: Game, ids: Array<string>): Message {
  const counts = g.counts.filter((c) => ids.includes(c.id));

  if (counts.length === 0 || counts.some((c) => c.status !== 'Counted')) {
    return error('Select physical inventory documents that are counted');
  }

  let gaps = 0;

  for (const c of counts) {
    const found = c.found ?? { product: c.product, qty: 0 };
    const same = found.product === c.product;
    const changes = same ? [{ id: c.product, qty: found.qty - c.book }] : [{ id: c.product, qty: -c.book }, { id: found.product, qty: found.qty }];

    for (const { id, qty } of changes) {
      if (qty !== 0) {
        gaps += 1;
        g.differences.push({ id: g.differences.length + 1, bin: c.bin, product: id, qty, cause: '', posted: false });
      }
    }

    if (!same || found.qty !== c.book) {
      correctStock(g, c.bin, found.product, found.qty);
    }

    c.status = 'Posted';
    g.counted[c.bin] = today(g);
    g.blocked = g.blocked.filter((bin) => bin !== c.bin);
    g.noPick = g.noPick.filter((bin) => bin !== c.bin);
  }

  g.minute += 1;

  return ok(`${count(counts.length, 'document')} posted. ${gaps > 0 ? `${count(gaps, 'gap')} sent to the difference analyzer` : 'No gaps'}`);
}

export const netValue = (g: Game, id: string) => sum(g.differences.filter((d) => !d.posted && d.product === id), (d) => d.qty) * product(id).price;

export function postDifferences(g: Game, id: string, causes: Record<string, Cause>, reason: string): Message {
  const rows = g.differences.filter((d) => !d.posted && d.product === id);

  if (rows.length === 0) {
    return error('Select a product with open differences');
  }

  const causeOf = (row: { id: number; cause: Cause | '' }) => row.cause || causes[row.id];

  if (rows.some((d) => !causeOf(d))) {
    return error(`Choose a cause for every gap of ${id}`);
  }

  const value = netValue(g, id);

  if (Math.abs(value) > POSTING_LIMIT && reason.trim().length < 10) {
    return error(`${dollars(value)} is above your limit of ${dollars(POSTING_LIMIT)}. Write Dana a short reason first`);
  }

  for (const d of rows) {
    d.cause = causeOf(d);
    d.posted = true;
  }

  g.costs.writtenOff -= value;
  g.minute += 2;

  return ok(`Differences for ${id} posted to the books: ${dollars(value)}${Math.abs(value) > POSTING_LIMIT ? ', approved by Dana' : ''}`);
}

/** Whether every bin of a planted error was posted with its real cause */
export const solved = (g: Game, p: { cause: Cause; bins: Array<string> }) => p.bins.every((bin) => g.differences.some((d) => d.bin === bin && d.posted && d.cause === p.cause));
