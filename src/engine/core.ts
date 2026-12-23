// Shared rules: random numbers, stock on the books, and what really stands on the floor.
import { areaOf, BINS, fixedBin, isBin, product, ROW_MAX, SHELF_MAX } from '../data/warehouse.ts';
import type { Area } from '../data/warehouse.ts';
import { DATES } from '../data/trailers.ts';
import type { ExceptionCode, Game, Message, Pallet, Quant, Task } from './types.ts';

export const SHIFT_START = 360; // 06:00
export const SHIFT_END = 840; // 14:00

export const ok = (text: string): Message => ({ kind: 'S', text });
export const error = (text: string): Message => ({ kind: 'E', text });
export const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const dollars = (n: number) => `${n < 0 ? '-' : ''}$${Math.abs(Math.round(n)).toLocaleString('en-US')}`;
export const clock = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
export const sum = <T>(rows: Array<T>, value: (row: T) => number) => rows.reduce((total, row) => total + value(row), 0);

/** Seeded random number from 0 up to 1 (mulberry32); the state is saved with the game */
export function random(g: { random: number }): number {
  g.random = (g.random + 0x6d_2b_79_f5) | 0;
  let t = Math.imul(g.random ^ (g.random >>> 15), 1 | g.random);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

  return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
}

export function pick<T>(g: { random: number }, rows: Array<T>): T {
  const row = rows[Math.floor(random(g) * rows.length)];

  if (row === undefined) {
    throw new Error('Nothing to pick from');
  }

  return row;
}

export function shuffle<T>(g: { random: number }, rows: Array<T>): Array<T> {
  return rows
    .map((row) => ({ row, key: random(g) }))
    .toSorted((a, b) => a.key - b.key)
    .map(({ row }) => row);
}

const DAY = 86_400_000;
export const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);
const isWorkday = (date: string) => ![0, 6].includes(new Date(Date.parse(date)).getUTCDay());

export function minusWorkdays(date: string, workdays: number): string {
  let day = date;

  for (let left = workdays; left > 0; left -= isWorkday(day) ? 1 : 0) {
    day = addDays(day, -1);
  }

  return day;
}

export function workdaysBetween(from: string, to: string): number {
  let days = 0;

  for (let day = from; day < to; day = addDays(day, 1)) {
    days += isWorkday(day) ? 1 : 0;
  }

  return days;
}

export const today = (g: Game) => DATES[g.shift];

export function newUnit(g: Game): string {
  g.numbers.hu += 1;

  return String(1_120_000_100 + g.numbers.hu);
}

export function newDocument(g: Game): string {
  g.numbers.document += 1;

  return String(5_000_000_100 + g.numbers.document);
}

export function newOrder(g: Game): string {
  g.numbers.order += 1;

  return String(2_000_100 + g.numbers.order);
}

export function addTask(g: Game, task: Omit<Task, 'id' | 'open' | 'actual' | 'exception'>): Task {
  g.numbers.task += 1;
  const row: Task = { ...task, id: String(100_000_200 + g.numbers.task), open: true, actual: 0, exception: '' };
  g.tasks.push(row);

  return row;
}

export function closeTask(g: Game, task: Task, actual: number, exception: ExceptionCode) {
  Object.assign(task, { open: false, actual, exception });
  g.confirmed += 1;
}

export function addStock(g: Game, row: Omit<Quant, 'id'>) {
  g.numbers.quant += 1;
  g.stock.push({ id: g.numbers.quant, ...row });
}

/** Book stock into a bin: added to the same loose stock or handling unit, or as a new quant */
export function store(g: Game, row: Omit<Quant, 'id'>) {
  const same = g.stock.find((q) => q.bin === row.bin && q.product === row.product && q.hu === row.hu);

  if (!same) {
    addStock(g, row);

    return;
  }

  same.qty += row.qty;
  // Merged stock keeps the older date, so FIFO still picks it first
  same.received = same.received < row.received ? same.received : row.received;
}

/** Really put cases into a bin */
export function put(g: Game, row: Pallet) {
  const same = g.floor.find((f) => f.bin === row.bin && f.product === row.product && f.hu === row.hu);

  if (same) {
    same.qty += row.qty;
  } else if (row.qty > 0) {
    g.floor.push(row);
  }
}

export function dropEmpty(g: Game) {
  g.stock = g.stock.filter((q) => q.qty > 0);
  g.floor = g.floor.filter((f) => f.qty > 0);
}

export const inBin = (g: Game, bin: string) => g.stock.filter((q) => q.bin === bin);
export const onHand = (g: Game, bin: string) => sum(inBin(g, bin), (q) => q.qty);

/** Open tasks on their way into a bin */
export const incoming = (g: Game, bin: string) => g.tasks.filter((t) => t.open && t.to === bin);

/** Cases of a quant that no open task has claimed yet */
export const available = (g: Game, q: Quant) => q.qty - sum(g.tasks.filter((t) => t.open && t.quant === q.id), (t) => t.qty);

export function emptyBins(g: Game, area: Area): Array<string> {
  return BINS.flatMap((b) => (b.area === area && inBin(g, b.id).length === 0 && incoming(g, b.id).length === 0 && !g.blocked.includes(b.id) ? [b.id] : []));
}

/** Why the system refuses to put a product into this bin, or an empty string when it fits */
export function refusal(g: Game, id: string, qty: number, bin: string, ownTask = ''): string {
  if (!isBin(bin)) {
    return `Storage bin ${bin || '(blank)'} does not exist in warehouse KC01`;
  }

  if (g.blocked.includes(bin)) {
    return `Storage bin ${bin} is blocked for putaway`;
  }

  const area = areaOf(bin);
  const p = product(id);

  if (area !== p.area && bin !== fixedBin(id)) {
    return `Storage type ${area} is not allowed for product ${id}`;
  }

  const held = inBin(g, bin);
  const waiting = incoming(g, bin).filter((t) => t.id !== ownTask);

  if (area === '0050') {
    return bin === fixedBin(id) && onHand(g, bin) + qty <= SHELF_MAX ? '' : `Storage bin ${bin} is not a fixed bin for ${id}, or is full`;
  }

  if (area === '0020') {
    return [...held, ...waiting].every((x) => x.product === id) && held.length + waiting.length < ROW_MAX ? '' : `Bulk row ${bin} is full or holds another product`;
  }

  if (waiting.length > 0) {
    return `Storage bin ${bin} is reserved by warehouse task ${waiting[0].id}`;
  }

  return held.length === 0 ? '' : `Storage bin ${bin} is not empty in the system`;
}

/** Whether a new pallet physically fits into the bin */
export function hasRoom(g: Game, id: string, bin: string): boolean {
  const there = g.floor.filter((f) => f.bin === bin);

  switch (areaOf(bin)) {
    case '0050': {
      return true;
    }

    case '0020': {
      return there.length < ROW_MAX && there.every((f) => f.product === id);
    }

    default: {
      return there.length === 0;
    }
  }
}

interface FieldNote {
  bin: string;
  /** Cases really stored or taken */
  qty: number;
  broken: number;
  reach: boolean;
}

/** What the operator writes on the paper list for a task */
export function fieldNote(g: Game, task: Task): FieldNote {
  if (task.process !== '1010') {
    const reach = task.from !== g.unreachable;
    const there = sum(g.floor.filter((f) => f.bin === task.from && f.product === task.product && f.hu === task.hu), (f) => f.qty);

    return { bin: task.from, qty: reach ? Math.min(task.qty, there) : 0, broken: 0, reach };
  }

  const unit = g.units.find((u) => u.hu === task.hu);
  const broken = unit?.broken ?? 0;
  const qty = (unit?.actual ?? task.qty) - broken;
  const bin = hasRoom(g, task.product, task.to) ? task.to : (emptyBins(g, product(task.product).area).find((b) => hasRoom(g, task.product, b)) ?? '');

  return { bin, qty, broken, reach: true };
}

/** What a bin holds per product, as text to compare */
function content(rows: Array<{ bin: string; product: string; qty: number }>, bin: string): string {
  const totals = new Map<string, number>();

  for (const r of rows.filter((x) => x.bin === bin)) {
    totals.set(r.product, (totals.get(r.product) ?? 0) + r.qty);
  }

  return JSON.stringify([...totals].toSorted(([a], [b]) => a.localeCompare(b)));
}

/** Bins where the system and the shelf disagree */
export const mismatches = (g: Game): Array<string> => BINS.flatMap((b) => (content(g.stock, b.id) === content(g.floor, b.id) ? [] : [b.id]));
