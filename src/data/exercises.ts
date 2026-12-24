// Twelve short exercises in a practice warehouse. They never touch the scored week.
// A step is done when the postings show it, not when the student says so.
import { act } from '../engine/index.ts';
import { addStock, emptyBins, newUnit, sum } from '../engine/core.ts';
import { picksOf, unpicked } from '../engine/outbound.ts';
import { openWarehouse, plannedTruck, planOrders, planTrailers } from '../engine/setup.ts';
import type { Action, Game } from '../engine/types.ts';
import type { Shift, Stop, Trailer, Truck } from './trailers.ts';
import { areaOf, fixedBin, product, PRODUCTS } from './warehouse.ts';

export interface ExerciseStep {
  text: string;
  why: string;
  code: string;
  /** Without a test the student only looks at a screen, and presses Next */
  done?: (g: Game) => boolean;
}

export interface Exercise {
  id: string;
  title: string;
  goal: string;
  prepare: () => Game;
  steps: Array<ExerciseStep>;
  /** A wrong turn that the postings alone would not show as a mistake */
  wrong?: (g: Game) => string;
}

/** Every student practices in the same building, so a class can talk about the same bins */
const SEED = 41;

const quiet = (shift: Shift): Game => ({ ...openWarehouse(SEED), shift, phase: 'work' });
const run = (g: Game, ...actions: Array<Action>): Game => ({ ...actions.reduce((state, a) => act(state, a), g), message: null });

/** A trailer that has been unloaded, received and sent away. Its pallets wait on the dock. */
function onDock(trailer: Trailer): Game {
  const g = quiet('MON');
  planTrailers(g, [trailer]);
  const { tu, delivery } = trailer;

  return run(g, { type: 'checkIn', tu }, { type: 'dock', tu, door: 'DI01' }, { type: 'unload', units: g.units.map((u) => u.hu) }, { type: 'receive', delivery }, { type: 'undock', tu }, { type: 'checkOut', tu });
}

const withTasks = (g: Game): Game => run(g, { type: 'createTasks', units: g.units.map((u) => u.hu) });

/** One truck for Hollis, with its orders */
function shipping(stops: Array<Stop>, change: (g: Game) => void = () => {}): Game {
  const g = quiet('WED');
  const truck: Truck = { tu: 'PRAF 3390', carrier: 'Prairie Arrow Freight', route: 'Practice route', eta: 360, cutoff: 480, stops };
  change(g);
  g.trailers.push(plannedTruck(truck));
  planOrders(g, truck, false);

  return g;
}

const wave = (g: Game): Game => {
  const next = run(g, { type: 'createWave', orders: g.orders.map((o) => o.id) });

  return run(next, { type: 'releaseWave', wave: next.waves[0].id });
};

/** Put a quantity on a pick shelf, in the system and really */
function setShelf(g: Game, id: string, system: number, real = system) {
  const bin = fixedBin(id);

  for (const row of g.stock.filter((q) => q.bin === bin)) {
    row.qty = system;
  }

  for (const row of g.floor.filter((f) => f.bin === bin)) {
    row.qty = real;
  }
}

const BUCKLEY = { carrier: 'Flint Hills Freight', eta: 360, vendor: 'Buckley Tool Works', city: 'Toledo, OH' };
const stored = (g: Game, id: string) => g.units.every((u) => u.product !== id || u.state === 'stored');
const allStored = (g: Game) => g.units.every((u) => u.state === 'stored');
const released = (g: Game) => g.waves.some((w) => w.released);
const picked = (g: Game) => g.orders.every((o) => unpicked(g, o) === 0);
const gone = (g: Game) => g.trailers.every((t) => t.status === 'Completed');
const loadedStop = (g: Game, stop: number) => g.orders.filter((o) => o.stop === stop).every((o) => picksOf(g, o.id).every((p) => p.loaded));
const open = (g: Game, process: string) => g.tasks.some((t) => t.open && t.process === process);

const PUMPS = 'LF-2040';

export const EXERCISES: Array<Exercise> = [
  {
    id: 'receive',
    title: 'Receive a trailer, gate to rack',
    goal: 'Take two pallets from the gate to their bins and post every document on the way.',
    prepare: () => {
      const g = quiet('MON');
      planTrailers(g, [{ ...BUCKLEY, tu: 'FHFT 60112', delivery: '180000901', po: '4500018801', items: [['LF-1010', 1], ['LF-1060', 1]] }]);

      return g;
    },
    steps: [
      { text: 'Read the inbound delivery', why: 'It lists what the supplier says is on the trailer. Look at the tabs Items and Handling Units, then press Next.', code: '/SCWM/PRDI' },
      { text: 'Check the trailer in at the gate', why: 'Press Arrival at Checkpoint. The transportation unit changes from Planned to Active.', code: '/SCWM/TU', done: (g) => g.trailers.every((t) => t.status !== 'Planned') },
      { text: 'Bring it to a door', why: 'Assign a door, then press Arrival at Door. From now on the carrier\'s free time runs.', code: '/SCWM/TU', done: (g) => g.trailers.every((t) => t.docked !== null) },
      { text: 'Unload both pallets', why: 'Tick the handling units and press Unload. Then count the pallets on the dock and compare them with their labels.', code: '/SCWM/UNLOAD', done: (g) => g.units.every((u) => u.state !== 'trailer') },
      { text: 'Post the goods receipt', why: 'The stock is now ours, but it stands on the dock. The system shows it as stock type F1, in putaway.', code: '/SCWM/PRDI', done: (g) => g.deliveries.every((d) => d.receipt !== '') },
      { text: 'Send the empty trailer away', why: 'Press Departure from Door, then Departure from Checkpoint. The carrier\'s clock stops at the door.', code: '/SCWM/TU', done: gone },
      { text: 'Create the putaway tasks', why: 'Tick both pallets and press Create + Save. The system looks for an empty bin in the high rack for each one.', code: '/SCWM/TODLV_I', done: (g) => g.units.every((u) => g.tasks.some((t) => t.hu === u.hu)) },
      { text: 'Put both pallets away with the scanner', why: 'Press Enter to log on, then choose 03, 03, 01. Scan a pallet, scan the bin with the orange ring, type the cases you count and press Enter.', code: '/SCWM/RFUI', done: allStored },
      { text: 'Check the result', why: 'Open Stock and Bin, Physical Stock. Both pallets now have a bin and stock type F2: they can be sold.', code: '/SCWM/MON' },
    ],
  },
  {
    id: 'missing',
    title: 'Too few cases: who pays?',
    goal: 'Tell a short delivery from damage in our own building, and use the right code for each.',
    prepare: () => {
      const g = onDock({ ...BUCKLEY, tu: 'FHFT 60118', delivery: '180000902', po: '4500018802', items: [['LF-1070', 1], ['LF-1050', 1]] });

      for (const u of g.units) {
        if (u.product === 'LF-1070') {
          u.actual -= product(u.product).layer;
        } else {
          u.broken = 3;
        }
      }

      return withTasks(g);
    },
    steps: [
      { text: 'Put the garden hoses away', why: 'Scanner menu 03, 03, 01. The label says 30 cases. Count the pallet, enter what is there and choose DIFD: the supplier sent too few, so the delivery is corrected.', code: '/SCWM/RFUI', done: (g) => stored(g, 'LF-1070') },
      { text: 'Put the extension cords away', why: 'Cases slide off the forks and break. The supplier sent the right number, so this loss is ours. Enter what is left and choose DIFW.', code: '/SCWM/RFUI', done: (g) => stored(g, 'LF-1050') },
      { text: 'Post the loss to the books', why: 'DIFW sent the broken cases to the difference analyzer. The cause is already known, so press Post Differences.', code: '/SCWM/DIFF_ANALYZER', done: (g) => g.differences.length > 0 && g.differences.every((d) => d.posted) },
      { text: 'Compare the two in the delivery', why: 'On the tab Items, the hoses show 24 of 30 ordered: Larkfield pays for 24. The cords still show 40, because the supplier did deliver them.', code: '/SCWM/PRDI' },
    ],
  },
  {
    id: 'taken',
    title: 'The bin is already taken',
    goal: 'Use another bin without making the records wrong.',
    prepare: () => {
      const g = withTasks(onDock({ ...BUCKLEY, tu: 'FHFT 60123', delivery: '180000903', po: '4500018803', items: [['LF-1080', 1]] }));
      g.floor.push({ bin: g.tasks[0].to, hu: newUnit(g), product: 'LF-2020', qty: 48 });

      return g;
    },
    steps: [
      { text: 'Put the pallet in another free bin', why: 'Scanner menu 03, 03, 01. The bin with the orange ring is brown: a pallet stands there that the system doesn\'t know. Scan a white bin instead and choose CHBD, change destination bin.', code: '/SCWM/RFUI', done: allStored },
      { text: 'See what happened to the first bin', why: 'Enter the bin 01-03-3. It has a putaway block now, so nobody is sent there until it has been counted.', code: '/SCWM/LS03' },
    ],
  },
  {
    id: 'mixed',
    title: 'Two products on one pallet',
    goal: 'Split a mixed pallet, then confirm the work from a paper list.',
    prepare: () => {
      const g = onDock({ ...BUCKLEY, tu: 'FHFT 60131', delivery: '180000904', po: '4500018804', items: [], mixed: [['LF-5010', 10], ['LF-5050', 10]] });
      g.units[1].actual = 9;

      return g;
    },
    steps: [
      { text: 'Split the mixed pallet', why: 'Each product has its own bin, so one pallet can\'t have one task. Press Split into Handling Units.', code: '/SCWM/DCONS', done: (g) => g.units.every((u) => u.pallet === '') },
      { text: 'Create the putaway tasks', why: 'Tick both handling units. These products go to their fixed bins on the pick shelves.', code: '/SCWM/TODLV_I', done: (g) => g.units.every((u) => g.tasks.some((t) => t.hu === u.hu)) },
      { text: 'Confirm the tasks from the paper list', why: 'Tasha did the work without a scanner and wrote down what happened. Read her notes first. Where a quantity differs, change it and add the exception code for a short delivery. Then tick both tasks and press Confirm + Save.', code: '/SCWM/TO_CONF', done: allStored },
    ],
  },
  {
    id: 'room',
    title: 'The rack is full',
    goal: 'Make room by putting two part pallets together.',
    prepare: () => {
      const g = quiet('MON');

      for (const bin of emptyBins(g, '0010')) {
        const hu = newUnit(g);
        addStock(g, { bin, hu, product: 'LF-2010', qty: 48, type: 'F2', received: '2027-04-09', batch: '', expires: '' });
        g.floor.push({ bin, hu, product: 'LF-2010', qty: 48 });
      }

      const next = { ...onDock({ ...BUCKLEY, tu: 'FHFT 60140', delivery: '180000905', po: '4500018805', items: [['LF-1010', 1]] }), stock: g.stock, floor: g.floor, numbers: g.numbers };
      const [unit] = next.units;
      unit.hu = newUnit(next);
      addStock(next, { bin: 'GR-ZONE', hu: unit.hu, product: unit.product, qty: unit.qty, type: 'F1', received: '2027-04-12', batch: '', expires: '' });

      return next;
    },
    steps: [
      { text: 'Try to create the putaway task', why: 'Tick the pallet and press Create + Save. The system refuses, because no bin in the high rack is empty.', code: '/SCWM/TODLV_I', done: (g) => g.message?.text.startsWith('No empty bin') ?? false },
      { text: 'Put two part pallets together', why: 'The list is sorted by product. Find a product that stands in two rack bins with less than a full pallet in each. Select one of them, type the bin of the other as the destination and press Create + Save.', code: '/SCWM/ADPROD', done: (g) => emptyBins(g, '0010').length > 0 },
      { text: 'Create the putaway task again', why: 'The bin you emptied is free now.', code: '/SCWM/TODLV_I', done: (g) => g.tasks.some((t) => t.process === '1010') },
      { text: 'Put the pallet away', why: 'Scanner menu 03, 03, 01.', code: '/SCWM/RFUI', done: allStored },
    ],
  },
  {
    id: 'ship',
    title: 'Ship an order, rack to road',
    goal: 'Wave, pick, pack, load, goods issue, departure: always in this order.',
    prepare: () => shipping([{ store: 22, city: 'Topeka, KS', lines: [['LF-1060', 'pallet'], ['LF-5020', 4], ['LF-1010', 3]] }]),
    steps: [
      { text: 'Read the order', why: 'One full pallet and a few single cases. The truck must leave by 08:00.', code: '/SCWM/PRDO' },
      { text: 'Create a wave and release it', why: 'Tick the order and press Create Wave. Then press Release Wave: this is what creates the picking tasks.', code: '/SCWM/WAVE', done: released },
      { text: 'Pick the goods', why: 'Scanner menu 04, 01, 04. Scan a warehouse order, then the bin, and type the cases you take. The full pallet comes from the rack, single cases from the pick shelves.', code: '/SCWM/RFUI', done: picked },
      { text: 'Pack the loose cases', why: 'Tick everything for this store and press Create HU + Pack. The full pallet already has its own label.', code: '/SCWM/PACK', done: (g) => picked(g) && g.picks.every((p) => p.hu !== '') },
      { text: 'Bring the truck to a door', why: 'Press Arrival at Checkpoint, assign a door, then press Arrival at Door. Outbound doors start with DO.', code: '/SCWM/TU', done: (g) => g.trailers.every((t) => t.docked !== null) },
      { text: 'Load both pallets', why: 'Tick the handling units and press Load.', code: '/SCWM/LOAD', done: (g) => loadedStop(g, 1) && picked(g) },
      { text: 'Post the goods issue', why: 'The goods leave our stock at this moment. It is the counterpart of the goods receipt.', code: '/SCWM/PRDO', done: (g) => g.orders.every((o) => o.issued !== '') },
      { text: 'Send the truck off', why: 'Press Departure from Door, then Departure from Checkpoint. The customer measures the departure from the door.', code: '/SCWM/TU', done: gone },
    ],
  },
  {
    id: 'refill',
    title: 'Refill the shelf before you pick',
    goal: 'Avoid slow picks from the high rack.',
    prepare: () => shipping([{ store: 16, city: 'Emporia, KS', lines: [['LF-1040', 10]] }], (g) => {
        // Only one shelf is low, so the list shows one thing to do
        for (const { id } of PRODUCTS) {
          setShelf(g, id, id === 'LF-1040' ? 3 : 12);
        }
      }),
    steps: [
      { text: 'Schedule the replenishment', why: 'The order needs 10 cases of utility knives and the shelf has 3. Press Select Low Bins, look at what is ticked, then press Create + Save.', code: '/SCWM/REPL', done: (g) => g.tasks.some((t) => t.process === '3010' && t.product === 'LF-1040') },
      { text: 'Bring the cases to the shelf', why: 'Scanner menu 04, 01, 04. Scan the replenishment order, then the bin in the rack.', code: '/SCWM/RFUI', done: (g) => !open(g, '3010') && g.tasks.some((t) => t.process === '3010' && !t.open) },
      { text: 'Now release the wave', why: 'Tick the order, press Create Wave, then Release Wave. The task points to the pick shelf.', code: '/SCWM/WAVE', done: released },
      { text: 'Pick from the shelf', why: 'Scanner menu 04, 01, 04. A shelf pick takes 3 minutes. The same cases from the high rack take 10.', code: '/SCWM/RFUI', done: picked },
    ],
    wrong: (g) => (g.tasks.some((t) => t.process === '2010' && areaOf(t.from) === '0010') ? 'The wave was released before the shelf was full, so single cases must come from the high rack.' : ''),
  },
  {
    id: 'denial',
    title: 'Less in the bin than on the screen',
    goal: 'Report a bin that is short, and one that can\'t be reached.',
    prepare: () => {
      const g = shipping([{ store: 28, city: 'Manhattan, KS', lines: [['LF-1050', 9], [PUMPS, 'pallet']] }], (x) => setShelf(x, 'LF-1050', 12, 6));
      const next = wave(g);
      next.unreachable = next.tasks.find((t) => t.product === PUMPS)?.from ?? '';

      return next;
    },
    steps: [
      { text: 'Pick what is in the short bin', why: 'Scanner menu 04, 01, 04, with the order that has the extension cords. The task asks for 9 cases, but the bin holds fewer. Enter what you can take and choose BIDP, bin denial for a part.', code: '/SCWM/RFUI', done: (g) => g.tasks.some((t) => t.exception === 'BIDP') },
      { text: 'Pick the rest from the other bin', why: 'The system created a new task for the missing cases. It is in the same warehouse order.', code: '/SCWM/RFUI', done: (g) => sum(g.picks.filter((p) => p.product === 'LF-1050'), (p) => p.qty) === 9 },
      { text: 'Report the bin that Tasha can\'t reach', why: 'Scan the order with the pumps. The aisle is taped off. Enter 0 and choose BIDF, bin denial in full.', code: '/SCWM/RFUI', done: (g) => g.tasks.some((t) => t.exception === 'BIDF') },
      { text: 'Pick the pumps from the next bin', why: 'The system found another full pallet.', code: '/SCWM/RFUI', done: picked },
      { text: 'Look at the bins you reported', why: 'Open Stock and Bin, Storage Bin, and look for the stock removal block. No task sends anyone to these bins until somebody counts them.', code: '/SCWM/MON' },
    ],
  },
  {
    id: 'dates',
    title: 'The customer wants a later date',
    goal: 'Pick another lot than the one the system proposes.',
    prepare: () =>
      shipping([{ store: 35, city: 'Lawrence, KS', lines: [['LF-3030', 16]] }], (g) => {
        const [bin] = emptyBins(g, '0060');
        const hu = newUnit(g);
        addStock(g, { bin, hu, product: 'LF-3030', qty: 32, type: 'F2', received: '2026-08-03', batch: 'L260803', expires: '2027-05-28' });
        g.floor.push({ bin, hu, product: 'LF-3030', qty: 32 });
      }),
    steps: [
      { text: 'Release a wave for the order', why: 'The system picks by FEFO: the lot that expires first goes first.', code: '/SCWM/WAVE', done: released },
      { text: 'Pick from the lot with the later date', why: 'Hollis takes batteries only with 90 days or more left. Today is 04/14/2027, and the proposed lot expires on 05/28/2027. Scanner menu 04, 01, 04: scan the other bin, enter all 16 cases and choose CHBA, change batch.', code: '/SCWM/RFUI', done: picked },
      { text: 'Find the lot in the order', why: 'Open the tab Handling Units. The order now carries the batch that was really picked. In a recall, this is how you find the customer.', code: '/SCWM/PRDO' },
    ],
    wrong: (g) => (g.ruleBreaks > 0 ? 'That lot has fewer than 90 days left, and Hollis would send it back.' : ''),
  },
  {
    id: 'stops',
    title: 'Two stops on one truck',
    goal: 'Load in the right order and leave on time.',
    prepare: () => {
      let g = wave(shipping([{ store: 40, city: 'Junction City, KS', lines: [['LF-1020', 'pallet']] }, { store: 51, city: 'Colby, KS', lines: [['LF-2030', 'pallet']] }]));

      for (const t of g.tasks) {
        g = run(g, { type: 'confirm', scanned: true, rows: [{ task: t.id, bin: t.from, qty: t.qty, exception: '' }] });
      }

      return { ...g, minute: 420 };
    },
    steps: [
      { text: 'Bring the truck to a door', why: 'Press Arrival at Checkpoint, assign a door that starts with DO, then press Arrival at Door. It is 07:00, and the truck must leave its door by 08:00.', code: '/SCWM/TU', done: (g) => g.trailers.every((t) => t.docked !== null) },
      { text: 'Load the pallet for the last stop first', why: 'The driver unloads from the back. Tick only the pallet for stop 2, Colby, and press Load.', code: '/SCWM/LOAD', done: (g) => loadedStop(g, 2) },
      { text: 'Load the pallet for the first stop', why: 'Stop 1, Junction City, now stands at the back of the truck, where the driver needs it first.', code: '/SCWM/LOAD', done: (g) => loadedStop(g, 1) },
      { text: 'Post the goods issue for both orders', why: 'Select one order, press Goods Issue, then do the same for the other. The truck can\'t leave while one is missing.', code: '/SCWM/PRDO', done: (g) => g.orders.every((o) => o.issued !== '') },
      { text: 'Send the truck off', why: 'Departure from Door, then Departure from Checkpoint.', code: '/SCWM/TU', done: gone },
    ],
    wrong: (g) => (loadedStop(g, 1) && !loadedStop(g, 2) ? 'Stop 1 went on first, so the driver would have to unload it to reach stop 2.' : ''),
  },
  {
    id: 'unblock',
    title: 'Free a blocked bin',
    goal: 'Ask for a count of one bin and lift its block.',
    prepare: () => {
      const g = quiet('THU');
      g.blocked = emptyBins(g, '0010').slice(0, 1);

      return g;
    },
    steps: [
      { text: 'Create a document for the blocked bin', why: 'Somebody found this bin taken and used CHBD. The pallet has been moved since then. Tick Only blocked bins, select the bin and press Create + Save.', code: '/SCWM/PI_CREATE', done: (g) => g.counts.length > 0 },
      { text: 'Count the bin', why: 'Go and look. If the bin is empty, 0 is a count too: enter it and press Save Counts.', code: '/SCWM/PI_COUNT', done: (g) => g.counts.length > 0 && g.counts.every((c) => c.status === 'Counted' || c.status === 'Posted') },
      { text: 'Post the count', why: 'The shelf and the system agree, so there is no gap. Posting lifts the block, and the bin can be used again.', code: '/SCWM/PI_PROCESS', done: (g) => g.counts.length > 0 && g.blocked.length === 0 },
    ],
  },
  {
    id: 'count',
    title: 'Count two bins and explain a gap',
    goal: 'Run a cycle count from the due list to the books.',
    prepare: () => {
      const g = quiet('THU');
      const full = (id: string) => g.stock.find((q) => q.product === id && areaOf(q.bin) === '0010' && q.qty === product(id).pallet)?.bin ?? '';
      const pumps = full(PUMPS);

      for (const bin of [pumps, full('LF-2030')]) {
        g.counted[bin] = '2027-03-15';
      }

      for (const pallet of g.floor.filter((f) => f.bin === pumps)) {
        pallet.qty -= 2;
      }

      g.trail[pumps] = ['04/14 damage note, night shift: 2 CS crushed by a forklift and thrown away. Not entered in the system'];

      return g;
    },
    steps: [
      { text: 'Create the documents for the bins that are due', why: 'Both products are class B, counted every 20 workdays. Tick both bins and press Create + Save.', code: '/SCWM/PI_CC_CREATE', done: (g) => g.counts.length === 2 },
      { text: 'Count both bins', why: 'The system quantity is hidden, so you count what is there and not what you expect. Enter the cases for each bin and press Save Counts.', code: '/SCWM/PI_COUNT', done: (g) => g.counts.length === 2 && g.counts.every((c) => c.status !== 'Active') },
      { text: 'Count the pumps again', why: 'The gap is above the tolerance of 2% or $100. A second count makes sure that the first one was no mistake.', code: '/SCWM/PI_COUNT', done: (g) => g.counts.length === 2 && g.counts.every((c) => c.status === 'Counted' || c.status === 'Posted') },
      { text: 'Post both documents', why: 'Compare the book quantity with your count. Posting corrects the stock and sends the gap to the difference analyzer.', code: '/SCWM/PI_PROCESS', done: (g) => g.counts.length === 2 && g.counts.every((c) => c.status === 'Posted') },
      { text: 'Explain the gap and post it', why: 'Read what was noted for the bin and choose the cause. The gap is worth more than $500, so Dana wants one sentence.', code: '/SCWM/DIFF_ANALYZER', done: (g) => g.differences.length > 0 && g.differences.every((d) => d.posted) },
    ],
    wrong: (g) => (g.differences.some((d) => d.posted && d.cause !== 'broken') ? 'The note for the bin says that the cases were crushed. Another cause would send somebody looking in the wrong place.' : ''),
  },
];

/** What went wrong in an exercise, or an empty string. The engine counts every entry that doesn't say what really happened. */
export const mistake = (x: Exercise, g: Game) => x.wrong?.(g) || (g.slips > 0 ? 'That entry doesn\'t say what is really there, so the system and the shelf no longer agree. In a real warehouse nobody would notice until the next count.' : '');
