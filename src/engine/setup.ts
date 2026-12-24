// The opening stock, and what each night brings: trailers, orders and other people's mistakes.
import { areaOf, BINS, COUNT_EVERY, fixedBin, product, PRODUCTS, SHELF_MAX } from '../data/warehouse.ts';
import { DATES, SHORT, SHIFTS, TRAILERS, TRUCKS } from '../data/trailers.ts';
import type { Shift, Trailer, Truck } from '../data/trailers.ts';
import { addDays, addStock, emptyBins, inBin, minusWorkdays, mismatches, newDocument, newUnit, onHand, pick, random, SHIFT_START, shuffle, today } from './core.ts';
import type { DeliveryItem, Game, TransportUnit } from './types.ts';

/** Rush orders reach the warehouse on Friday at 08:00 */
export const RUSH_AT = 480;

const usShort = (date: string) => `${date.slice(5, 7)}/${date.slice(8)}`;

/** The warehouse with its opening stock, where system and floor agree. Nothing is due yet. */
export function openWarehouse(seed: number, student = ''): Game {
  const g: Game = {
    version: 2,
    seed,
    random: seed,
    student,
    shift: 'MON',
    phase: 'briefing',
    minute: SHIFT_START,
    numbers: { quant: 0, hu: 0, task: 0, order: 0, document: 0, outbound: 0, pick: 0 },
    stock: [],
    floor: [],
    deliveries: [],
    units: [],
    trailers: [],
    tasks: [],
    orders: [],
    waves: [],
    picks: [],
    counts: [],
    differences: [],
    misplaced: null,
    planted: [],
    trail: {},
    blocked: [],
    noPick: [],
    unreachable: '',
    counted: {},
    slips: 0,
    ruleBreaks: 0,
    worked: 0,
    confirmed: 0,
    costs: { hollis: 0, detention: 0, overtime: 0, writtenOff: 0 },
    notice: '',
    message: null,
  };

  const open = (bin: string, id: string, qty: number, received: string, life = 1800) => {
    const dated = product(id).area === '0060';
    const hu = areaOf(bin) === '0050' ? '' : newUnit(g);
    addStock(g, { bin, hu, product: id, qty, type: 'F2', received, batch: dated ? `L${received.slice(2, 4)}${received.slice(5, 7)}${received.slice(8)}` : '', expires: dated ? addDays(received, life) : '' });
    g.floor.push({ bin, hu, product: id, qty });
  };

  const day = () => addDays(DATES.MON, -7 - Math.floor(random(g) * 60));
  const racked = PRODUCTS.filter((p) => p.area === '0010');
  const free = shuffle(g, BINS.filter((b) => b.area === '0010').map((b) => b.id));
  const nextFree = () => free.pop() ?? '';

  // 44 of 60 rack bins: 32 full pallets, and six products split over two part pallets received on the same day
  for (let i = 0; i < 32; i++) {
    const p = racked[i % racked.length];
    open(nextFree(), p.id, p.pallet, day());
  }

  for (const p of shuffle(g, racked).slice(0, 6)) {
    const received = day();
    const layers = p.pallet / p.layer;
    open(nextFree(), p.id, p.layer * Math.floor(layers / 2), received);
    open(nextFree(), p.id, p.layer * (1 + Math.floor(random(g) * Math.floor(layers / 2))), received);
  }

  for (const p of PRODUCTS) {
    const bin = fixedBin(p.id);

    if (bin) {
      open(bin, p.id, 6 + Math.floor(random(g) * 12), day());
    }
  }

  const dated = BINS.filter((b) => b.area === '0060');
  ['LF-3010', 'LF-3020', 'LF-3030'].forEach((id, i) => open(dated[i * 2].id, id, product(id).pallet, day()));
  // This lot is too old for Hollis by Friday
  open(dated[6].id, 'LF-3040', 36, '2026-05-15', 360);

  for (const { bin, id, pallets } of [{ bin: 'B-01', id: 'LF-4010', pallets: 2 }, { bin: 'B-03', id: 'LF-4020', pallets: 4 }, { bin: 'B-04', id: 'LF-4020', pallets: 2 }, { bin: 'B-06', id: 'LF-4030', pallets: 3 }]) {
    for (let i = 0; i < pallets; i++) {
      open(bin, id, product(id).pallet, day());
    }
  }

  return g;
}

/** Monday morning of the scored week */
export function newGame(seed: number, student = ''): Game {
  const g = openWarehouse(seed, student);
  planTrailers(g, TRAILERS.MON);
  // Monday's one surprise: a layer is missing
  pick(g, g.units.filter((u) => product(u.product).layer === 12)).actual -= 12;

  return g;
}

/** Create inbound deliveries and handling units for the trailers of a shift */
export function planTrailers(g: Game, trailers: Array<Trailer>) {
  for (const t of trailers) {
    g.trailers.push({ id: t.tu, carrier: t.carrier, eta: t.eta, status: 'Planned', door: '', docked: null, left: null, cutoff: null, route: '' });
    const items: Array<DeliveryItem> = [];

    const add = (id: string, pallets: number, cases: number, pallet: string) => {
      const p = product(id);
      const dated = p.area === '0060';
      const no = (items.length + 1) * 10;
      const batch = dated ? `L27${today(g).slice(5, 7)}${10 + items.length}` : '';
      const expires = dated ? addDays(today(g), id === 'LF-3040' ? 540 : 1800) : '';
      items.push({ no, product: id, qty: cases * pallets, ordered: cases * pallets, batch, expires });

      for (let n = 0; n < pallets; n++) {
        g.units.push({ hu: newUnit(g), pallet, delivery: t.delivery, item: no, product: id, qty: cases, actual: cases, broken: 0, batch, expires, state: 'trailer' });
      }
    };

    for (const [id, pallets] of t.items) {
      add(id, pallets, product(id).pallet, '');
    }

    if (t.mixed) {
      const pallet = newUnit(g);

      for (const [id, cases] of t.mixed) {
        add(id, 1, cases, pallet);
      }
    }

    g.deliveries.push({ id: t.delivery, po: t.po, vendor: t.vendor, city: t.city, tu: t.tu, items, receipt: '' });
  }
}

export const plannedTruck = (t: Truck): TransportUnit => ({ id: t.tu, carrier: t.carrier, eta: t.eta, status: 'Planned', door: '', docked: null, left: null, cutoff: t.cutoff, route: t.route });

/** Create the outbound delivery orders of a truck's stops */
export function planOrders(g: Game, truck: Truck, rush: boolean) {
  truck.stops.forEach((stop, i) => {
    if (Boolean(stop.rush) !== rush) {
      return;
    }

    g.numbers.outbound += 1;
    const [short] = g.planted.flatMap((p) => (p.cause === 'product' ? p.bins : []));

    const items = stop.lines.map(([line, amount], n) => {
      const id = line === SHORT ? (inBin(g, short).at(0)?.product ?? 'LF-2010') : line;
      const shelf = onHand(g, fixedBin(id) ?? '');
      const qty = amount === 'pallet' ? product(id).pallet : amount === 'shelf' ? Math.max(4, shelf) : amount === 'shelf+4' ? shelf + 4 : amount;

      return { no: (n + 1) * 10, product: id, qty };
    });

    g.orders.push({ id: String(80_001_200 + g.numbers.outbound), customer: `Hollis store ${stop.store}`, city: stop.city, tu: truck.tu, stop: i + 1, shift: g.shift, rush, cutoff: truck.cutoff, items, wave: '', issued: '', left: null });
  });
}

/** Rush orders join trucks that are already planned */
export function addRushOrders(g: Game) {
  for (const truck of TRUCKS[g.shift]) {
    planOrders(g, truck, true);
  }

  g.notice = '08:00: two rush orders from Hollis. They go on the Oklahoma truck and on the Omaha truck.';
}

const right = (g: Game, bin: string) => !mismatches(g).includes(bin);

/** Rack pallets that system and floor agree on */
function soundPallets(g: Game) {
  const wrong = new Set(mismatches(g));

  return g.stock.filter((q) => areaOf(q.bin) === '0010' && !wrong.has(q.bin) && !g.noPick.includes(q.bin) && g.floor.some((f) => f.bin === q.bin && f.hu === q.hu));
}

const shiftQty = (g: Game, bin: string, change: number, where: 'stock' | 'floor') => {
  const row = g[where].find((x) => x.bin === bin);

  if (row) {
    row.qty += change;
  }
};

/** One full pallet really stands in a bin that the system thinks is empty */
function plantMisplaced(g: Game) {
  const full = soundPallets(g).filter((q) => q.qty === product(q.product).pallet);
  const free = emptyBins(g, '0010').slice(0, 5);

  // A student can empty or fill the rack, and then there is nothing to misplace
  if (full.length === 0 || free.length === 0) {
    return;
  }

  const quant = pick(g, full);
  const to = pick(g, free);
  const pallet = g.floor.find((f) => f.hu === quant.hu);

  if (pallet) {
    pallet.bin = to;
    g.misplaced = { from: quant.bin, to };
    const line = `04/12 night shift: pallet ${quant.hu} moved from paper list, task for bin ${quant.bin}`;
    g.trail[quant.bin] = [line];
    g.trail[to] = [line];
  }
}

/** Someone took three cases from the shelf next door, and one rack bin can't be reached */
function plantShipping(g: Game) {
  const pairs = [['LF-1010', 'LF-1020'], ['LF-2010', 'LF-2020']].map(([a, b]) => [fixedBin(a) ?? '', fixedBin(b) ?? '']);
  const sound = pairs.filter(([a, b]) => right(g, a) && right(g, b) && onHand(g, a) >= 5 && onHand(g, b) > 0);

  if (sound.length > 0) {
    const [short, over] = pick(g, sound);
    shiftQty(g, short, -3, 'floor');
    shiftQty(g, over, 3, 'floor');
    g.planted.push({ cause: 'product', bins: [short, over] });
    const wanted = inBin(g, over).at(0)?.product;
    g.trail[short] = [`04/13 store pick-up: no pick posted for this bin`];
    g.trail[over] = [`04/13 store pick-up: 3 CS of ${wanted} confirmed`];
  }

  const reachable = soundPallets(g).filter((q) => q.product === 'LF-1030' && q.qty === 24).toSorted((a, b) => a.received.localeCompare(b.received) || a.bin.localeCompare(b.bin));

  if (reachable.length > 1) {
    g.unreachable = reachable[0].bin;
  }
}

/** The night crew's posting errors, and which bins the cycle count will ask for */
function plantCounting(g: Game) {
  const date = usShort(DATES.WED);

  const loose = shuffle(g, ['LF-5010', 'LF-5020', 'LF-5050'].flatMap((id) => {
    const bin = fixedBin(id);

    return bin && right(g, bin) && onHand(g, bin) > 0 ? [bin] : [];
  }));

  const [twice, units] = loose;

  if (twice && onHand(g, twice) + 20 <= SHELF_MAX) {
    shiftQty(g, twice, 20, 'stock');
    g.planted.push({ cause: 'receipt', bins: [twice] });
    g.trail[twice] = [`${date} goods receipt ${newDocument(g)}: +20 CS`, `${date} goods receipt ${newDocument(g)}: +20 CS`];
  }

  const typed = units ? inBin(g, units).at(0) : undefined;

  if (typed) {
    const real = typed.qty;
    typed.qty = real * product(typed.product).units;
    g.planted.push({ cause: 'units', bins: [units] });
    g.trail[units] = [`${date} correction by the night shift: quantity set to ${typed.qty} CS. Note: "counted every single piece"`];
  }

  const rack = soundPallets(g).filter((q) => q.qty >= 48 && q.qty === product(q.product).pallet);

  if (rack.length > 0) {
    const quant = pick(g, rack);
    const [a, b] = pick(g, [[13, 31], [14, 41], [24, 42], [25, 52], [35, 53]].filter(([, high]) => high <= product(quant.product).pallet));
    const swap = random(g) < 0.5;
    const really = swap ? a : b;
    shiftQty(g, quant.bin, (swap ? b : a) - quant.qty, 'stock');
    const pallet = g.floor.find((f) => f.bin === quant.bin);

    if (pallet) {
      pallet.qty = really;
    }

    g.planted.push({ cause: 'digits', bins: [quant.bin] });
    g.trail[quant.bin] = [`${date} night shift, typed from paper: ${quant.qty} CS left on the pallet`];
  }

  if (g.misplaced) {
    g.planted.push({ cause: 'bin', bins: [g.misplaced.from, g.misplaced.to] });
  }

  // Only bins that still have a gap can be found
  const gaps = new Set(mismatches(g));
  g.planted = g.planted.map((p) => ({ ...p, bins: p.bins.filter((bin) => gaps.has(bin)) })).filter((p) => p.bins.length > 0);

  const stocked = [...new Set(g.stock.map((q) => q.bin))].filter((bin) => areaOf(bin));
  const extra = new Set(shuffle(g, stocked.filter((bin) => !gaps.has(bin))).slice(0, 5));

  for (const bin of stocked) {
    const every = COUNT_EVERY[product(inBin(g, bin)[0].product).abc];
    const ago = gaps.has(bin) || extra.has(bin) ? every + Math.floor(random(g) * 3) : 1 + Math.floor(random(g) * (every - 1));
    g.counted[bin] = minusWorkdays(DATES.THU, ago);
  }
}

/** Go to the next morning */
export function nextMorning(g: Game) {
  const next = SHIFTS[SHIFTS.indexOf(g.shift) + 1];
  g.shift = next;
  g.phase = 'briefing';
  g.minute = SHIFT_START;
  g.notice = '';
  g.trailers = TRUCKS[next].map((t) => plannedTruck(t));
  planTrailers(g, TRAILERS[next]);
  const units = (start: string, vendor: string) => g.units.filter((u) => u.state === 'trailer' && u.pallet === '' && u.product.startsWith(start) && g.deliveries.find((d) => d.id === u.delivery)?.vendor === vendor);

  const nights: Record<Shift, () => void> = {
    MON: () => {},
    TUE: () => {
      pick(g, units('LF-3', 'Lakeshore Cell Company')).broken = 2;
      pick(g, units('LF-4010', 'Wabash Motor Works')).actual -= 1;
      plantMisplaced(g);
    },
    WED: () => {
      plantShipping(g);
    },
    THU: () => {
      g.unreachable = '';
      plantCounting(g);
    },
    FRI: () => {
      pick(g, units('LF-2', 'Red Clay Canvas')).actual -= 12;
      pick(g, units('LF-3', 'Lakeshore Cell Company')).broken = 3;
    },
  };

  nights[next]();

  for (const truck of TRUCKS[next]) {
    planOrders(g, truck, false);
  }
}
