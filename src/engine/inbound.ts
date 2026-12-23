// Receiving and putaway.
import { areaOf, BINS, fixedBin, GR_ZONE, product, ROW_MAX, SHELF_MAX } from '../data/warehouse.ts';
import { addStock, addTask, available, closeTask, count, dropEmpty, emptyBins, error, fieldNote, hasRoom, inBin, incoming, newDocument, newOrder, newUnit, ok, onHand, put, refusal, store, sum, today } from './core.ts';
import type { Confirmation, Delivery, Game, Message, Task } from './types.ts';

export const deliveryOf = (g: Game, id: string) => g.deliveries.find((d) => d.id === id);
const trailerOf = (g: Game, d: Delivery | undefined) => g.trailers.find((t) => t.id === d?.tu);

export function unload(g: Game, ids: Array<string>): Message {
  const units = g.units.filter((u) => ids.includes(u.hu) && u.state === 'trailer');

  if (units.length === 0) {
    return error('Select handling units that are still on the trailer');
  }

  if (units.some((u) => (trailerOf(g, deliveryOf(g, u.delivery))?.docked ?? null) === null)) {
    return error('The transportation unit is not at a door yet');
  }

  for (const u of units) {
    u.state = 'dock';
  }

  g.minute += 4 * units.length;

  return ok(`${count(units.length, 'handling unit')} unloaded to ${GR_ZONE}`);
}

function postReceipt(g: Game, d: Delivery) {
  d.receipt = newDocument(g);

  for (const u of g.units.filter((x) => x.delivery === d.id)) {
    addStock(g, { bin: GR_ZONE, hu: u.hu, product: u.product, qty: u.qty, type: 'F1', received: today(g), batch: u.batch, expires: u.expires });
  }
}

export function receive(g: Game, id: string): Message {
  const d = deliveryOf(g, id);

  if (!d) {
    return error('Select an inbound delivery');
  }

  if (d.receipt) {
    return error(`Goods receipt for ${d.id} is already posted: material document ${d.receipt}`);
  }

  if ((trailerOf(g, d)?.docked ?? null) === null) {
    return error(`Transportation unit ${d.tu} is not at a door yet`);
  }

  postReceipt(g, d);
  g.minute += 2;

  return ok(`Goods receipt posted for ${d.id}: material document ${d.receipt}`);
}

/** Split a mixed pallet into one handling unit per product */
export function deconsolidate(g: Game, pallet: string): Message {
  const units = g.units.filter((u) => pallet !== '' && u.pallet === pallet && u.state === 'dock');

  if (units.length === 0) {
    return error('Select a mixed pallet that is on the dock');
  }

  for (const u of units) {
    u.pallet = '';
  }

  g.minute += 6;

  return ok(`Mixed pallet ${pallet} deconsolidated into ${count(units.length, 'handling unit')}`);
}

/** SAP's putaway rule for the product's storage type. Undefined when no bin fits. */
function findBin(g: Game, id: string, qty: number): string | undefined {
  const { area } = product(id);

  if (area === '0050') {
    const bin = fixedBin(id) ?? '';

    return onHand(g, bin) + sum(incoming(g, bin), (t) => t.qty) + qty <= SHELF_MAX ? bin : undefined;
  }

  if (area === '0020') {
    const pallets = (bin: string) => [...inBin(g, bin), ...incoming(g, bin)];
    const row = BINS.find((b) => b.area === '0020' && pallets(b.id).length > 0 && pallets(b.id).length < ROW_MAX && pallets(b.id).every((x) => x.product === id));

    return row?.id ?? emptyBins(g, area)[0];
  }

  return emptyBins(g, area)[0];
}

export function createTasks(g: Game, ids: Array<string>): Message {
  const units = g.units.filter((u) => ids.includes(u.hu) && u.state === 'dock' && !g.tasks.some((t) => t.hu === u.hu && t.process === '1010'));
  const mixed = units.find((u) => u.pallet !== '');

  if (units.length === 0) {
    return error('Select unloaded handling units that have no warehouse task yet');
  }

  if (mixed) {
    return error(`Pallet ${mixed.pallet} holds more than one product. Deconsolidate it with /SCWM/DCONS first`);
  }

  // One warehouse order per delivery and activity area, as SAP's standard creation rule does
  const orders = new Map<string, string>();
  let homeless = 0;

  for (const u of units) {
    const to = findBin(g, u.product, u.qty);

    if (!to) {
      homeless += 1;
      continue;
    }

    const key = `${u.delivery} ${product(u.product).area}`;
    const order = orders.get(key) ?? newOrder(g);
    orders.set(key, order);
    addTask(g, { order, process: '1010', request: u.delivery, hu: u.hu, product: u.product, qty: u.qty, quant: 0, whole: true, from: GR_ZONE, to, batch: u.batch, expires: u.expires });
  }

  const created = units.length - homeless;

  if (homeless > 0) {
    const text = `No empty bin found for ${count(homeless, 'handling unit')}. Make room in the storage type, then try again`;

    return created > 0 ? { kind: 'W', text: `${count(created, 'warehouse task')} created. ${text}` } : error(text);
  }

  g.minute += 1;

  return ok(`${count(created, 'warehouse task')} created in ${count(orders.size, 'warehouse order')}`);
}

export function confirmPutaway(g: Game, task: Task, row: Confirmation, scanned: boolean): Message {
  const unit = g.units.find((u) => u.hu === task.hu);
  const delivery = deliveryOf(g, task.request);

  if (!unit || !delivery) {
    return error('Select an open warehouse task');
  }

  const missing = task.qty - row.qty;
  const moved = row.bin !== task.to;

  if (moved && missing > 0) {
    return error('Only one exception code per task. Confirm the quantity first, then move the stock with /SCWM/ADPROD');
  }

  if (moved && row.exception !== 'CHBD') {
    return error(`Bin ${row.bin || '(blank)'} is not the destination bin ${task.to}. To use another bin, enter exception code CHBD`);
  }

  if (missing > 0 && row.exception !== 'DIFD' && row.exception !== 'DIFW') {
    return error(`Actual quantity ${row.qty} is below the target quantity ${task.qty}. Enter exception code DIFD or DIFW`);
  }

  if (row.exception && !moved && missing === 0) {
    return error(`Exception code ${row.exception} does not match the entries for handling unit ${task.hu}`);
  }

  const reason = refusal(g, task.product, row.qty, row.bin, task.id);

  if (reason) {
    return error(reason);
  }

  // With a scanner the student stands at the bin. On paper the operator has already found a place.
  const note = fieldNote(g, task);
  const place = scanned ? row.bin : note.bin;

  if (!place) {
    return error(`Tasha: bin ${task.to} is taken and I can't find a free one. Make room first`);
  }

  if (scanned && !hasRoom(g, task.product, place)) {
    return error(`Tasha: there is already a pallet in ${place}`);
  }

  const taken = row.exception === 'CHBD' && !hasRoom(g, task.product, task.to) ? task.to : '';

  if (taken) {
    g.blocked.push(taken);
  }

  if (!delivery.receipt) {
    postReceipt(g, delivery);
  }

  g.stock = g.stock.filter((q) => !(q.hu === task.hu && q.type === 'F1'));
  const hu = areaOf(row.bin) === '0050' ? '' : task.hu;

  if (row.qty > 0) {
    store(g, { bin: row.bin, hu, product: task.product, qty: row.qty, type: 'F2', received: today(g), batch: unit.batch, expires: unit.expires });
  }

  put(g, { bin: place, hu, product: task.product, qty: note.qty });
  const code = unit.actual < unit.qty ? 'DIFD' : unit.broken > 0 ? 'DIFW' : '';

  if (place !== row.bin || note.qty !== row.qty || (missing > 0 && row.exception !== code)) {
    g.slips += 1;
  }

  task.to = row.bin;
  closeTask(g, task, row.qty, row.exception);
  unit.state = 'stored';
  g.minute += scanned ? 8 : 7;

  if (row.exception === 'DIFD') {
    const item = delivery.items.find((i) => i.no === unit.item);

    if (item) {
      item.qty -= missing;
    }

    return ok(`Task ${task.id} confirmed. Inbound delivery ${delivery.id} and its goods receipt reduced by ${count(missing, 'case')}`);
  }

  if (row.exception === 'DIFW') {
    g.differences.push({ id: g.differences.length + 1, bin: row.bin, product: task.product, qty: -missing, cause: 'broken', posted: false });

    return ok(`Task ${task.id} confirmed. ${count(missing, 'case')} posted to the warehouse difference account`);
  }

  return ok(`Warehouse task ${task.id} confirmed${taken ? `. Bin ${taken} is now blocked for putaway` : ''}`);
}

/** Move stock without a delivery, confirmed at once */
export function move(g: Game, a: { quant: number; qty: number; bin: string }): Message {
  const from = g.stock.find((q) => q.id === a.quant && q.type === 'F2');

  if (!from) {
    return error('Select stock to move');
  }

  const free = available(g, from);

  if (!Number.isInteger(a.qty) || a.qty < 1 || a.qty > free) {
    return error(`Enter a whole number from 1 to ${free}`);
  }

  if (a.bin === from.bin) {
    return error('Source and destination bin are the same');
  }

  if (from.bin === g.unreachable) {
    return error(`Tasha: I can't reach ${from.bin}. The aisle is taped off`);
  }

  const p = product(from.product);
  const area = areaOf(a.bin);
  const target = area === '0010' ? g.stock.find((q) => q.bin === a.bin && q.product === from.product) : undefined;

  if (target && target.qty + a.qty > p.pallet) {
    return error(`A pallet of ${p.id} holds ${count(p.pallet, 'case')}. Bin ${a.bin} already has ${target.qty}`);
  }

  const reason = target ? '' : refusal(g, from.product, a.qty, a.bin);

  if (reason) {
    return error(reason);
  }

  const pallet = g.floor.find((f) => f.bin === from.bin && f.product === from.product && f.hu === from.hu);

  if (!pallet) {
    return error(`Tasha: ${from.bin} is empty. The pallet isn't there`);
  }

  if (target && !g.floor.some((f) => f.bin === a.bin && f.hu === target.hu)) {
    return error(`Tasha: ${a.bin} is empty. The pallet isn't there`);
  }

  if (!target && !hasRoom(g, from.product, a.bin)) {
    return error(`Tasha: there is already a pallet in ${a.bin}`);
  }

  const whole = a.qty === from.qty;
  const hu = area === '0050' ? '' : (target?.hu ?? (whole && from.hu ? from.hu : newUnit(g)));
  const real = whole ? pallet.qty : Math.min(pallet.qty, a.qty);
  const task = addTask(g, { order: newOrder(g), process: '9999', request: '', hu, product: from.product, qty: a.qty, quant: 0, whole: false, from: from.bin, to: a.bin, batch: from.batch, expires: from.expires });
  closeTask(g, task, a.qty, '');
  // A tidy-up move is not part of the workload that the labor score measures
  g.confirmed -= 1;
  from.qty -= a.qty;
  pallet.qty -= real;
  store(g, { ...from, bin: a.bin, hu, qty: a.qty });
  put(g, { bin: a.bin, hu, product: from.product, qty: real });
  dropEmpty(g);
  g.minute += 5;

  return ok(`Warehouse task ${task.id} created and confirmed: ${count(a.qty, 'case')} of ${from.product} moved to ${a.bin}`);
}
