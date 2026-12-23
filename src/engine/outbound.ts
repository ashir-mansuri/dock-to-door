// Shipping: waves, stock removal, replenishment, packing, loading and goods issue.
import { areaOf, fixedBin, product, SHELF_MAX, SHELF_MIN } from '../data/warehouse.ts';
import { available, addTask, closeTask, count, daysBetween, dropEmpty, error, fieldNote, incoming, newDocument, newOrder, newUnit, ok, onHand, put, store, sum, today } from './core.ts';
import type { Confirmation, Game, Message, OutboundOrder, Quant, Task } from './types.ts';

/** Hollis takes dated goods only with this many days left */
export const MIN_DAYS = 90;

export const orderOf = (g: Game, id: string) => g.orders.find((o) => o.id === id);
export const picksOf = (g: Game, id: string) => g.picks.filter((p) => p.order === id);

/** Cases of an order item that are neither picked nor in an open task */
export function openQty(g: Game, o: OutboundOrder, id: string): number {
  const ordered = sum(o.items.filter((i) => i.product === id), (i) => i.qty);
  const planned = sum(g.tasks.filter((t) => t.open && t.request === o.id && t.product === id), (t) => t.qty);

  return ordered - planned - sum(picksOf(g, o.id).filter((p) => p.product === id), (p) => p.qty);
}

/** An order can still ship while its truck has not left */
export const canShip = (g: Game, o: OutboundOrder) => o.issued === '' && g.trailers.some((t) => t.id === o.tu && t.left === null);

/** Cases of an order that are not picked yet */
export const unpicked = (g: Game, o: OutboundOrder) => sum(o.items, (i) => i.qty) - sum(picksOf(g, o.id), (p) => p.qty);

const byAge = (a: Quant, b: Quant) => (a.expires || a.received).localeCompare(b.expires || b.received) || a.bin.localeCompare(b.bin);

/** SAP's stock removal strategies: which quants to pick from, and how much of each */
function findStock(g: Game, id: string, qty: number): Array<{ from: Quant; qty: number; whole: boolean }> {
  const p = product(id);
  const usable = g.stock.filter((q) => q.product === id && q.type === 'F2' && !g.noPick.includes(q.bin) && available(g, q) > 0).toSorted(byAge);
  const plan: Array<{ from: Quant; qty: number; whole: boolean }> = [];
  let left = qty;

  const take = (rows: Array<Quant>, wholeOnly = false) => {
    for (const from of rows) {
      const cases = Math.min(left, available(g, from));
      const whole = from.hu !== '' && cases === from.qty && cases === p.pallet;

      if (cases > 0 && (whole || !wholeOnly) && !plan.some((x) => x.from === from)) {
        plan.push({ from, qty: cases, whole });
        left -= cases;
      }
    }
  };

  // Full pallets come from the rack by FIFO, single cases from the pick shelf, and only then from a rack pallet
  const rack = usable.filter((q) => areaOf(q.bin) === '0010');
  const shelf = usable.filter((q) => areaOf(q.bin) === '0050');

  if (p.area === '0010') {
    take(rack.filter((q) => q.qty === p.pallet), true);
    take(shelf);
    take(rack.toSorted((a, b) => Number(a.qty === p.pallet) - Number(b.qty === p.pallet) || byAge(a, b)));
  } else {
    take(usable);
  }

  return plan;
}

function createPicks(g: Game, o: OutboundOrder, id: string, qty: number, orderFor: (area: string) => string): number {
  const plan = findStock(g, id, qty);

  for (const { from, qty: cases, whole } of plan) {
    addTask(g, { order: orderFor(areaOf(from.bin) ?? ''), process: '2010', request: o.id, hu: from.hu, product: id, qty: cases, quant: from.id, whole, from: from.bin, to: whole ? 'GI-ZONE' : 'PACK', batch: from.batch, expires: from.expires });
  }

  return qty - sum(plan, (x) => x.qty);
}

export function createWave(g: Game, ids: Array<string>): Message {
  const orders = g.orders.filter((o) => ids.includes(o.id));

  if (orders.length === 0 || orders.some((o) => o.wave !== '' || !canShip(g, o))) {
    return error('Select outbound delivery orders that have no wave yet');
  }

  const id = String(7_000_010 + g.waves.length + 1);
  g.waves.push({ id, orders: orders.map((o) => o.id), released: false });

  for (const o of orders) {
    o.wave = id;
  }

  g.minute += 1;

  return ok(`Wave ${id} created with ${count(orders.length, 'outbound delivery order')}`);
}

export function releaseWave(g: Game, id: string): Message {
  const wave = g.waves.find((w) => w.id === id);

  if (!wave) {
    return error('Select a wave');
  }

  const orders = g.orders.filter((o) => wave.orders.includes(o.id) && canShip(g, o)).toSorted((a, b) => a.cutoff - b.cutoff || a.stop - b.stop);
  const before = g.tasks.length;
  const numbers = new Map<string, string>();

  const orderFor = (area: string) => {
    const number = numbers.get(area) ?? newOrder(g);
    numbers.set(area, number);

    return number;
  };

  let short = 0;

  for (const o of orders) {
    for (const item of o.items) {
      const need = openQty(g, o, item.product);
      short += need > 0 ? createPicks(g, o, item.product, need, orderFor) : 0;
    }
  }

  const created = g.tasks.length - before;
  wave.released = true;

  if (created === 0) {
    return error(short > 0 ? `No stock found for ${count(short, 'case')}` : `Wave ${id} has nothing left to release`);
  }

  g.minute += 1;
  const rack = g.tasks.slice(before).filter((t) => !t.whole && areaOf(t.from) === '0010').length;
  const text = `Wave ${id} released: ${count(created, 'warehouse task')} in ${count(numbers.size, 'warehouse order')}`;

  if (short > 0) {
    return { kind: 'W', text: `${text}. No stock found for ${count(short, 'case')}. You can release the wave again later` };
  }

  return rack > 0 ? { kind: 'W', text: `${text}. ${count(rack, 'pick')} of single cases must come from the high rack, which is slow` } : ok(text);
}

/** Pick shelf bins with their stock, what is on its way and what open orders still need */
export function shelfNeeds(g: Game) {
  return [...new Set(g.stock.filter((q) => areaOf(q.bin) === '0010').map((q) => q.product))].toSorted().flatMap((id) => {
    const bin = fixedBin(id);

    if (!bin) {
      return [];
    }

    const p = product(id);
    const held = sum(g.stock.filter((q) => q.bin === bin), (q) => available(g, q));
    const coming = sum(incoming(g, bin), (t) => t.qty);
    const demand = sum(g.orders.filter((o) => canShip(g, o)), (o) => Math.max(0, openQty(g, o, id)) % p.pallet);
    const [from] = g.stock.filter((q) => q.product === id && areaOf(q.bin) === '0010' && !g.noPick.includes(q.bin) && available(g, q) === q.qty).toSorted((a, b) => Number(a.qty === p.pallet) - Number(b.qty === p.pallet) || byAge(a, b));
    const qty = from ? Math.min(SHELF_MAX - onHand(g, bin) - coming, from.qty) : 0;

    return [{ id, bin, held, coming, demand, from, qty, low: held + coming < Math.max(SHELF_MIN, demand) }];
  });
}

export function replenish(g: Game, ids: Array<string>): Message {
  const rows = shelfNeeds(g).filter((r) => ids.includes(r.id) && r.from && r.qty > 0);

  if (rows.length === 0) {
    return error('Select products whose pick shelf has room and that have stock in the high rack');
  }

  const order = newOrder(g);

  for (const { id, bin, from, qty } of rows) {
    if (from) {
      addTask(g, { order, process: '3010', request: '', hu: from.hu, product: id, qty, quant: from.id, whole: false, from: from.bin, to: bin, batch: '', expires: '' });
    }
  }

  g.minute += 1;

  return ok(`${count(rows.length, 'replenishment task')} created in warehouse order ${order}`);
}

/** Minutes a pick takes: shelves are quick, single cases from the rack need the forklift twice */
function pickMinutes(task: Task): number {
  if (task.process === '3010') {
    return 8;
  }

  const area = areaOf(task.from);

  return area === '0050' ? 3 : area === '0010' ? (task.whole ? 6 : 10) : 5;
}

/** Shipping a lot that is too old, or a younger lot while an older good one is waiting */
function breaksDateRule(g: Game, task: Task, quant: Quant): boolean {
  const left = (q: Quant) => daysBetween(today(g), q.expires);

  if (task.process !== '2010' || !quant.expires) {
    return false;
  }

  return left(quant) < MIN_DAYS || g.stock.some((q) => q.product === quant.product && q.type === 'F2' && q.expires < quant.expires && left(q) >= MIN_DAYS && !g.noPick.includes(q.bin) && available(g, q) >= task.qty);
}

export function confirmPick(g: Game, task: Task, row: Confirmation, scanned: boolean): Message {
  const other = row.bin !== task.from;
  const quant = g.stock.find((q) => (other ? q.bin === row.bin && q.product === task.product && q.type === 'F2' : q.id === task.quant));
  const missing = task.qty - row.qty;

  if (other) {
    if (row.exception !== 'CHBA') {
      return error(`Bin ${row.bin || '(blank)'} is not the source bin ${task.from}. To pick another batch, enter exception code CHBA`);
    }

    if (!quant || !task.batch || quant.batch === task.batch) {
      return error(`Bin ${row.bin || '(blank)'} holds no other batch of ${task.product}`);
    }

    if (missing > 0 || available(g, quant) < task.qty) {
      return error(`Pick the full ${count(task.qty, 'case')} from the new batch. Bin ${row.bin} has ${available(g, quant)} free`);
    }
  }

  if (!quant) {
    return error(`The system shows no stock in ${task.from} any more`);
  }

  if (!other && missing > 0 && row.exception !== 'BIDP' && row.exception !== 'BIDF') {
    return error(`Picked quantity ${row.qty} is below the target quantity ${task.qty}. Enter exception code BIDP or BIDF`);
  }

  if (row.exception === 'BIDF' && row.qty > 0) {
    return error('Full bin denial and quantity not permitted. Enter 0, or use BIDP');
  }

  if (row.exception && !other && missing === 0) {
    return error(`Exception code ${row.exception} does not match the entries for task ${task.id}`);
  }

  const note = fieldNote(g, { ...task, from: quant.bin, hu: quant.hu });

  if (scanned && !note.reach && row.qty > 0) {
    return error(`Tasha: I can't reach ${quant.bin}. The aisle is taped off`);
  }

  const real = scanned ? Math.min(note.qty, row.qty) : note.qty;

  if (row.qty !== note.qty || (row.exception === 'BIDP' && !note.reach) || (row.exception === 'BIDF' && note.reach && note.qty > 0)) {
    g.slips += 1;
  }

  if (breaksDateRule(g, task, quant)) {
    g.ruleBreaks += 1;
  }

  const pallet = g.floor.find((f) => f.bin === quant.bin && f.product === quant.product && f.hu === quant.hu);
  quant.qty -= row.qty;

  if (pallet) {
    pallet.qty -= real;
  }

  if (task.process === '3010') {
    store(g, { ...quant, bin: task.to, hu: '', qty: row.qty });
    put(g, { bin: task.to, hu: '', product: task.product, qty: real });
  } else if (row.qty > 0) {
    g.numbers.pick += 1;
    g.picks.push({ id: g.numbers.pick, order: task.request, product: task.product, qty: row.qty, real, batch: quant.batch, expires: quant.expires, hu: task.whole ? quant.hu : '', loaded: false });
  }

  dropEmpty(g);
  Object.assign(task, { from: quant.bin, hu: quant.hu, batch: quant.batch, expires: quant.expires });
  closeTask(g, task, row.qty, row.exception);
  g.minute += pickMinutes(task);

  if (row.exception !== 'BIDP' && row.exception !== 'BIDF') {
    return ok(`Warehouse task ${task.id} confirmed`);
  }

  // A pick denial blocks the bin until somebody counts it, and looks for the rest elsewhere
  if (!g.noPick.includes(quant.bin)) {
    g.noPick.push(quant.bin);
  }

  const o = orderOf(g, task.request);
  const left = o ? createPicks(g, o, task.product, missing, () => task.order) : 0;
  const rest = !o ? '' : left > 0 ? ` No other stock found for ${count(left, 'case')}` : ` New task created for ${count(missing, 'case')} from another bin`;

  return { kind: left > 0 ? 'W' : 'S', text: `Task ${task.id} confirmed with ${row.exception}. Bin ${quant.bin} is blocked for stock removal.${rest}` };
}

export function pack(g: Game, ids: Array<number>): Message {
  const picks = g.picks.filter((p) => ids.includes(p.id) && p.hu === '');

  if (picks.length === 0) {
    return error('Select picked goods that are not packed yet');
  }

  if (new Set(picks.map((p) => p.order)).size > 1) {
    return error('One handling unit can only hold goods for one store');
  }

  const hu = newUnit(g);

  for (const p of picks) {
    p.hu = hu;
  }

  g.minute += 5;

  return ok(`Handling unit ${hu} packed, labeled and staged for order ${picks[0].order}`);
}

const truckOf = (g: Game, o: OutboundOrder | undefined) => g.trailers.find((t) => t.id === o?.tu);

export function load(g: Game, ids: Array<string>): Message {
  const picks = g.picks.filter((p) => p.hu !== '' && ids.includes(p.hu) && !p.loaded);

  if (picks.length === 0) {
    return error('Select staged handling units');
  }

  const orders = g.orders.filter((o) => picks.some((p) => p.order === o.id));

  if (orders.some((o) => (truckOf(g, o)?.docked ?? null) === null || truckOf(g, o)?.left !== null)) {
    return error('The truck for these goods is not at a door');
  }

  const aboard = g.orders.filter((o) => picksOf(g, o.id).some((p) => p.loaded));
  const inTheWay = orders.some((o) => aboard.some((x) => x.tu === o.tu && x.stop < o.stop));

  for (const p of picks) {
    p.loaded = true;
  }

  const units = new Set(picks.map((p) => p.hu)).size;
  g.minute += 2 * units + (inTheWay ? 10 : 0);

  if (inTheWay) {
    return { kind: 'W', text: `${count(units, 'handling unit')} loaded, but goods for an earlier stop were in the way. That cost 10 minutes. Load the last stop first` };
  }

  return ok(`${count(units, 'handling unit')} loaded`);
}

function dropOpenTasks(g: Game, o: OutboundOrder) {
  g.tasks = g.tasks.filter((t) => !(t.open && t.request === o.id));
}

export function issue(g: Game, id: string, split: boolean): Message {
  const o = orderOf(g, id);

  if (!o) {
    return error('Select an outbound delivery order');
  }

  if (o.issued) {
    return error(`Goods issue for ${id} is already posted: outbound delivery ${o.issued}`);
  }

  const picks = picksOf(g, id);

  if (picks.length === 0 || picks.some((p) => !p.loaded)) {
    return error(`Order ${id} is not fully loaded yet`);
  }

  const missing = unpicked(g, o);

  if (missing > 0 && !split) {
    return error(`${count(missing, 'case')} of order ${id} are not picked. Pick them, or allow a delivery split to ship short`);
  }

  dropOpenTasks(g, o);
  o.issued = newDocument(g);
  g.minute += 1;

  return ok(`Goods issue posted for ${id}: outbound delivery ${o.issued}${missing > 0 ? `, ${count(missing, 'case')} short` : ''}`);
}

/** Checks before an outbound truck may leave its door. Empty when it can go. */
export function holdTruck(g: Game, tu: string, leave: boolean): string {
  const orders = g.orders.filter((o) => o.tu === tu);
  const unposted = orders.find((o) => o.issued === '' && picksOf(g, o.id).length > 0);

  if (unposted) {
    return `Order ${unposted.id} has picked goods. Load them and post the goods issue first`;
  }

  const waiting = orders.filter((o) => o.issued === '');

  if (waiting.length > 0 && !leave) {
    return `${count(waiting.length, 'order')} for this truck ${waiting.length === 1 ? 'is' : 'are'} not shipped: ${waiting.map((o) => o.id).join(', ')}. Tick "Leave open orders behind" to send it anyway`;
  }

  for (const o of waiting) {
    dropOpenTasks(g, o);
  }

  return '';
}

const value = (id: string, qty: number) => qty * product(id).price;

/** On time, in full and Hollis's charge for one shift */
export function otif(g: Game, shift: string) {
  const orders = g.orders.filter((o) => o.shift === shift);

  const rows = orders.map((o) => {
    const shipped = o.issued === '' ? [] : picksOf(g, o.id);
    const items = o.items.map((i) => ({ ...i, sent: Math.min(i.qty, sum(shipped.filter((p) => p.product === i.product), (p) => p.real)) }));
    const cases = sum(items, (i) => i.qty);
    const sent = sum(items, (i) => i.sent);
    const onTime = o.left !== null && o.left <= o.cutoff;

    return { order: o, cases, sent, onTime, perfect: onTime && sent === cases, late: onTime ? 0 : sum(items, (i) => value(i.product, i.sent)), missing: sum(items, (i) => value(i.product, i.qty - i.sent)) };
  });

  const cases = sum(rows, (r) => r.cases) || 1;
  const onTime = sum(rows, (r) => (r.onTime ? r.cases : 0)) / cases;
  const inFull = sum(rows, (r) => r.sent) / cases;
  const charge = Math.round(0.03 * ((onTime < 0.9 ? sum(rows, (r) => r.late) : 0) + (inFull < 0.95 ? sum(rows, (r) => r.missing) : 0)));

  return { rows, onTime, inFull, charge };
}
