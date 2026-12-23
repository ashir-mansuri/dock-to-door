import type { Shift } from '../data/trailers.ts';

/** Stock as the system records it. Stock type F1 is received on the dock, F2 is available for sale. */
export interface Quant {
  id: number;
  bin: string;
  hu: string;
  product: string;
  qty: number;
  type: 'F1' | 'F2';
  received: string;
  batch: string;
  expires: string;
}

/** Cases really standing in a bin */
export interface Pallet {
  bin: string;
  hu: string;
  product: string;
  qty: number;
}

export interface HandlingUnit {
  hu: string;
  /** The mixed pallet it stands on until it is deconsolidated, or empty */
  pallet: string;
  delivery: string;
  item: number;
  product: string;
  /** Cases on the label, cases really on the pallet, and cases that break on the way to the bin */
  qty: number;
  actual: number;
  broken: number;
  batch: string;
  expires: string;
  state: 'trailer' | 'dock' | 'stored';
}

export interface DeliveryItem {
  no: number;
  product: string;
  qty: number;
  ordered: number;
  batch: string;
  expires: string;
}

export interface Delivery {
  id: string;
  po: string;
  vendor: string;
  city: string;
  tu: string;
  items: Array<DeliveryItem>;
  /** Material document of the goods receipt, empty until it is posted */
  receipt: string;
}

export interface TransportUnit {
  id: string;
  carrier: string;
  eta: number;
  status: 'Planned' | 'Active' | 'Completed';
  door: string;
  docked: number | null;
  left: number | null;
  /** Latest departure of an outbound truck; null for an inbound trailer */
  cutoff: number | null;
  route: string;
}

export type ExceptionCode = '' | 'CHBD' | 'DIFD' | 'DIFW' | 'BIDP' | 'BIDF' | 'CHBA';

/** Process types: 1010 putaway, 2010 stock removal, 3010 replenishment, 9999 movement by the supervisor */
export interface Task {
  id: string;
  order: string;
  process: '1010' | '2010' | '3010' | '9999';
  /** The inbound delivery or outbound delivery order it belongs to */
  request: string;
  hu: string;
  product: string;
  qty: number;
  /** Source quant of a pick, 0 for a putaway */
  quant: number;
  /** The pick takes the whole pallet with its handling unit */
  whole: boolean;
  from: string;
  to: string;
  batch: string;
  expires: string;
  open: boolean;
  actual: number;
  exception: ExceptionCode;
}

export interface OutboundOrder {
  id: string;
  customer: string;
  city: string;
  tu: string;
  stop: number;
  shift: Shift;
  rush: boolean;
  cutoff: number;
  items: Array<{ no: number; product: string; qty: number }>;
  wave: string;
  /** Outbound delivery number, empty until the goods issue is posted */
  issued: string;
  left: number | null;
}

export interface Wave {
  id: string;
  orders: Array<string>;
  released: boolean;
}

/** Cases taken for an order: what was confirmed and what was really taken */
export interface Pick {
  id: number;
  order: string;
  product: string;
  qty: number;
  real: number;
  batch: string;
  expires: string;
  /** Shipping handling unit, empty until it is packed */
  hu: string;
  loaded: boolean;
}

export interface Count {
  id: string;
  bin: string;
  /** What the system expected, hidden from the counter */
  product: string;
  book: number;
  found: { product: string; qty: number } | null;
  first: number | null;
  status: 'Active' | 'Recount' | 'Counted' | 'Posted';
  procedure: 'Cycle Counting' | 'Ad Hoc';
}

export type Cause = 'receipt' | 'units' | 'product' | 'digits' | 'bin' | 'broken' | 'entry';

/** A gap found by a count or an exception, waiting to be posted to the books */
export interface Difference {
  id: number;
  bin: string;
  product: string;
  qty: number;
  cause: Cause | '';
  posted: boolean;
}

export interface Message {
  kind: 'S' | 'E' | 'W' | 'I';
  text: string;
}

interface Costs {
  hollis: number;
  detention: number;
  overtime: number;
  writtenOff: number;
}

export interface Game {
  version: 2;
  seed: number;
  random: number;
  student: string;
  shift: Shift;
  phase: 'briefing' | 'work' | 'report' | 'score';
  minute: number;
  numbers: { quant: number; hu: number; task: number; order: number; document: number; outbound: number; pick: number };
  stock: Array<Quant>;
  floor: Array<Pallet>;
  deliveries: Array<Delivery>;
  units: Array<HandlingUnit>;
  trailers: Array<TransportUnit>;
  tasks: Array<Task>;
  orders: Array<OutboundOrder>;
  waves: Array<Wave>;
  picks: Array<Pick>;
  counts: Array<Count>;
  differences: Array<Difference>;
  /** The pallet that stands in another bin than the records say, from Tuesday on */
  misplaced: { from: string; to: string } | null;
  /** What the night crew got wrong, for the count to find */
  planted: Array<{ cause: Cause; bins: Array<string> }>;
  /** Postings to look at when a bin has a gap */
  trail: Record<string, Array<string>>;
  /** Bins blocked for putaway, blocked for stock removal, and the one nobody can reach */
  blocked: Array<string>;
  noPick: Array<string>;
  unreachable: string;
  /** Date of the last count, by bin */
  counted: Record<string, string>;
  /** Confirmations and counts that don't say what really happened */
  slips: number;
  /** Lots shipped too close to their date, or out of order */
  ruleBreaks: number;
  /** Minutes worked and tasks confirmed, for the labor score */
  worked: number;
  confirmed: number;
  costs: Costs;
  notice: string;
  message: Message | null;
}

export interface Confirmation {
  task: string;
  bin: string;
  qty: number;
  exception: ExceptionCode;
}

export type Action =
  | { type: 'start' }
  | { type: 'wait' }
  | { type: 'checkIn'; tu: string }
  | { type: 'dock'; tu: string; door: string }
  | { type: 'undock'; tu: string; leave?: boolean }
  | { type: 'checkOut'; tu: string }
  | { type: 'unload'; units: Array<string> }
  | { type: 'receive'; delivery: string }
  | { type: 'deconsolidate'; pallet: string }
  | { type: 'createTasks'; units: Array<string> }
  | { type: 'confirm'; rows: Array<Confirmation>; scanned: boolean }
  | { type: 'move'; quant: number; qty: number; bin: string }
  | { type: 'createWave'; orders: Array<string> }
  | { type: 'releaseWave'; wave: string }
  | { type: 'replenish'; products: Array<string> }
  | { type: 'pack'; picks: Array<number> }
  | { type: 'load'; units: Array<string> }
  | { type: 'issue'; order: string; split?: boolean }
  | { type: 'createCounts'; bins: Array<string>; procedure: Count['procedure'] }
  | { type: 'count'; rows: Array<{ count: string; product: string; qty: number }> }
  | { type: 'postCounts'; counts: Array<string> }
  | { type: 'postDifferences'; product: string; causes: Record<string, Cause>; reason: string }
  | { type: 'endShift'; leave?: boolean }
  | { type: 'nextShift' }
  | { type: 'finish' };
