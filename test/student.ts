// A careful student who plays the whole week by the rules. The tests use it to prove that the game can be won.
import assert from 'node:assert/strict';
import { act } from '../src/engine/index.ts';
import { available, daysBetween, fieldNote, today } from '../src/engine/core.ts';
import { dueBins, look, netValue } from '../src/engine/counting.ts';
import { MIN_DAYS, orderOf, picksOf, shelfNeeds, unpicked } from '../src/engine/outbound.ts';
import { openWork } from '../src/engine/report.ts';
import type { Action, Confirmation, ExceptionCode, Game, Task } from '../src/engine/types.ts';
import { areaOf, product } from '../src/data/warehouse.ts';

export function play(g: Game, a: Action): Game {
  const next = act(g, a);
  assert.notEqual(next.message?.kind, 'E', `${g.shift} ${a.type}: ${next.message?.text}`);

  return next;
}

/** Put two part pallets of one product together, which frees a rack bin */
function consolidate(g: Game): Game {
  const there = (bin: string, hu: string) => g.floor.some((f) => f.bin === bin && f.hu === hu);
  const racked = g.stock.filter((q) => areaOf(q.bin) === '0010' && there(q.bin, q.hu) && available(g, q) === q.qty);

  for (const a of racked) {
    const b = racked.find((q) => q.id !== a.id && q.product === a.product && q.qty + a.qty <= product(a.product).pallet);

    if (b) {
      return play(g, { type: 'move', quant: a.id, qty: a.qty, bin: b.bin });
    }
  }

  throw new Error('No part pallets left to put together');
}

/** The entry that says what really happened */
function truth(g: Game, t: Task): Confirmation {
  const note = fieldNote(g, t);
  const short = note.qty < t.qty;
  let exception: ExceptionCode = '';

  if (t.process === '1010') {
    exception = note.bin !== t.to ? 'CHBD' : short ? (note.broken > 0 ? 'DIFW' : 'DIFD') : '';
  } else if (short) {
    exception = note.reach ? 'BIDP' : 'BIDF';
  } else if (t.expires && daysBetween(today(g), t.expires) < MIN_DAYS) {
    const good = g.stock.filter((q) => q.product === t.product && q.type === 'F2' && daysBetween(today(g), q.expires) >= MIN_DAYS && available(g, q) >= t.qty).toSorted((a, b) => a.expires.localeCompare(b.expires)).at(0);
    assert.ok(good, 'there is a lot that is young enough');

    return { task: t.id, bin: good.bin, qty: t.qty, exception: 'CHBA' };
  }

  return { task: t.id, bin: note.bin, qty: note.qty, exception };
}

function putAway(start: Game, delivery: string): Game {
  let g = start;

  while (g.units.some((u) => u.delivery === delivery && u.state !== 'stored')) {
    const waiting = g.units.filter((u) => u.delivery === delivery && !g.tasks.some((t) => t.hu === u.hu && t.process === '1010')).map((u) => u.hu);

    if (waiting.length > 0) {
      const next = act(g, { type: 'createTasks', units: waiting });
      g = next.message?.kind === 'E' ? consolidate(g) : next;
    }

    for (const t of g.tasks.filter((x) => x.open && x.process === '1010')) {
      while (fieldNote(g, t).bin === '') {
        g = consolidate(g);
      }

      g = play(g, { type: 'confirm', scanned: false, rows: [truth(g, t)] });
    }
  }

  return g;
}

function arrive(start: Game, tu: string, door: string): Game {
  let g = start;

  while (g.minute < (g.trailers.find((t) => t.id === tu)?.eta ?? 0)) {
    g = play(g, { type: 'wait' });
  }

  g = play(g, { type: 'checkIn', tu });

  return play(g, { type: 'dock', tu, door });
}

function receiveTrailer(start: Game, tu: string): Game {
  let g = arrive(start, tu, 'DI01');
  const d = g.deliveries.find((x) => x.tu === tu);
  assert.ok(d);
  g = play(g, { type: 'unload', units: g.units.filter((u) => u.delivery === d.id).map((u) => u.hu) });
  g = play(g, { type: 'receive', delivery: d.id });
  g = play(g, { type: 'undock', tu });
  g = play(g, { type: 'checkOut', tu });

  for (const pallet of new Set(g.units.flatMap((u) => (u.delivery === d.id && u.pallet ? [u.pallet] : [])))) {
    g = play(g, { type: 'deconsolidate', pallet });
  }

  return putAway(g, d.id);
}

/** Pick, pack, load and send one truck */
function shipTruck(start: Game, tu: string): Game {
  let g = start;
  const orders = g.orders.filter((o) => o.tu === tu).toSorted((a, b) => b.stop - a.stop);
  const low = shelfNeeds(g).filter((r) => r.held + r.coming < r.demand && r.from && r.qty > 0 && orders.some((o) => o.items.some((i) => i.product === r.id)));

  if (low.length > 0) {
    g = play(g, { type: 'replenish', products: low.map((r) => r.id) });

    for (const t of g.tasks.filter((x) => x.open && x.process === '3010')) {
      g = play(g, { type: 'confirm', scanned: true, rows: [truth(g, t)] });
    }
  }

  g = play(g, { type: 'createWave', orders: orders.map((o) => o.id) });
  g = play(g, { type: 'releaseWave', wave: g.waves.at(-1)?.id ?? '' });

  for (let t = g.tasks.find((x) => x.open && orderOf(g, x.request)); t; t = g.tasks.find((x) => x.open && orderOf(g, x.request))) {
    g = play(g, { type: 'confirm', scanned: t.process === '2010', rows: [truth(g, t)] });
  }

  for (const o of orders) {
    const loose = picksOf(g, o.id).filter((p) => p.hu === '');
    g = loose.length > 0 ? play(g, { type: 'pack', picks: loose.map((p) => p.id) }) : g;
    assert.equal(unpicked(g, o), 0, `order ${o.id} is complete`);
  }

  g = arrive(g, tu, 'DO05');

  for (const o of orders) {
    g = play(g, { type: 'load', units: [...new Set(picksOf(g, o.id).map((p) => p.hu))] });
    g = play(g, { type: 'issue', order: o.id });
  }

  g = play(g, { type: 'undock', tu });

  return play(g, { type: 'checkOut', tu });
}

/** Thursday: count what is due and the bin that was blocked, then explain every gap */
function countBins(start: Game): Game {
  let g = play(start, { type: 'createCounts', bins: dueBins(start).map((d) => d.bin), procedure: 'Cycle Counting' });
  const extra = [...g.blocked, g.misplaced?.to ?? ''].filter((bin) => bin && !g.counts.some((c) => c.bin === bin));
  g = extra.length > 0 ? play(g, { type: 'createCounts', bins: extra, procedure: 'Ad Hoc' }) : g;

  for (let round = 0; round < 2; round++) {
    const rows = g.counts.filter((c) => c.status === 'Active' || c.status === 'Recount').map((c) => ({ count: c.id, ...look(g, c.bin) }));
    g = rows.length > 0 ? play(g, { type: 'count', rows }) : g;
  }

  return play(g, { type: 'postCounts', counts: g.counts.filter((c) => c.status === 'Counted').map((c) => c.id) });
}

function explainGaps(start: Game): Game {
  let g = start;

  for (const id of new Set(g.differences.filter((d) => !d.posted).map((d) => d.product))) {
    const causes = Object.fromEntries(g.differences.filter((d) => !d.posted && d.product === id).map((d) => [d.id, g.planted.find((p) => p.bins.includes(d.bin))?.cause ?? 'entry' as const]));
    g = play(g, { type: 'postDifferences', product: id, causes, reason: Math.abs(netValue(g, id)) > 500 ? 'Checked the postings for this bin' : '' });
  }

  return g;
}

export function workShift(start: Game): Game {
  let g = play(start, { type: 'start' });

  if (g.shift === 'THU') {
    g = explainGaps(countBins(g));
  }

  const jobs = g.trailers.toSorted((a, b) => (a.cutoff ?? a.eta) - (b.cutoff ?? b.eta));

  for (const t of jobs) {
    g = t.cutoff === null ? receiveTrailer(g, t.id) : shipTruck(g, t.id);
  }

  g = explainGaps(g);
  assert.deepEqual(openWork(g), []);

  return play(g, { type: 'endShift' });
}
