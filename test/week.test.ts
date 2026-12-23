import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, newGame } from '../src/engine/index.ts';
import { fieldNote, hasRoom, mismatches } from '../src/engine/core.ts';
import { otif, picksOf, shelfNeeds, unpicked } from '../src/engine/outbound.ts';
import { review, score } from '../src/engine/report.ts';
import type { Action, Game } from '../src/engine/types.ts';
import { SHIFTS } from '../src/data/trailers.ts';
import type { Shift } from '../src/data/trailers.ts';
import { areaOf, BINS, PRODUCTS } from '../src/data/warehouse.ts';
import { play, workShift } from './student.ts';

const refused = (g: Game, a: Action, text: RegExp) => {
  const next = act(g, a);
  assert.equal(next.message?.kind, 'E');
  assert.match(next.message?.text ?? '', text);
  assert.deepEqual({ ...next, message: null }, { ...g, message: null });
};

/** The morning of a shift, after careful work on the days before */
function morning(seed: number, shift: Shift): Game {
  let g = newGame(seed);

  for (let i = 0; i < SHIFTS.indexOf(shift); i++) {
    g = play(workShift(g), { type: 'nextShift' });
  }

  return g;
}

await test('a careful student scores 100, whatever the seed', () => {
  for (let seed = 1; seed <= 100; seed++) {
    let g = newGame(seed);

    for (const shift of SHIFTS) {
      g = workShift(shift === 'MON' ? g : play(g, { type: 'nextShift' }));
      const bad = review(g).flatMap((c) => (c.good ? [] : [c.title]));
      assert.deepEqual(bad, [], `seed ${seed}, ${shift}`);
    }

    assert.equal(g.planted.length, 5, `seed ${seed}: five hidden errors`);
    assert.deepEqual(mismatches(g), [], `seed ${seed}`);
    assert.equal(score(g).total, 100, `seed ${seed}`);
  }
});

await test('random clicks never break the stock records', () => {
  for (let seed = 1; seed <= 5; seed++) {
    let state = seed * 7919;

    const roll = (n: number) => {
      state = (state * 48_271) % 2_147_483_647;

      return state % n;
    };

    const some = <T>(rows: Array<T>) => rows.filter(() => roll(2) === 0);
    const one = <T>(rows: Array<T>, fallback: T) => rows.at(roll(rows.length || 1)) ?? fallback;
    let g = play(morning(seed, one(['TUE', 'WED', 'THU', 'FRI'], 'FRI')), { type: 'start' });

    for (let i = 0; i < 400; i++) {
      const tu = one(g.trailers.map((t) => t.id), '');
      const order = one(g.orders.map((o) => o.id), '');
      const task = g.tasks.filter((t) => t.open).at(roll(9));

      const actions: Array<Action> = [
        { type: 'wait' },
        { type: 'checkIn', tu },
        { type: 'dock', tu, door: one(['DI01', 'DO05', 'DO06'], '') },
        { type: 'undock', tu, leave: roll(2) === 0 },
        { type: 'checkOut', tu },
        { type: 'unload', units: some(g.units.map((u) => u.hu)) },
        { type: 'deconsolidate', pallet: one(g.units.map((u) => u.pallet), '') },
        { type: 'createTasks', units: some(g.units.map((u) => u.hu)) },
        { type: 'createWave', orders: [order] },
        { type: 'releaseWave', wave: one(g.waves.map((w) => w.id), '') },
        { type: 'replenish', products: some(PRODUCTS.map((p) => p.id)) },
        { type: 'pack', picks: picksOf(g, order).map((p) => p.id) },
        { type: 'load', units: picksOf(g, order).map((p) => p.hu) },
        { type: 'issue', order, split: roll(2) === 0 },
        { type: 'move', quant: one(g.stock.map((q) => q.id), 0), qty: roll(30), bin: one(BINS.map((b) => b.id), '') },
        { type: 'createCounts', bins: [one(BINS.map((b) => b.id), '')], procedure: 'Ad Hoc' },
        { type: 'count', rows: some(g.counts).map((c) => ({ count: c.id, product: 'LF-1010', qty: roll(30) })) },
        { type: 'postCounts', counts: some(g.counts.map((c) => c.id)) },
        ...(task ? [0, 1, 2].map((): Action => ({ type: 'confirm', scanned: roll(2) === 0, rows: [{ task: task.id, bin: roll(4) > 0 ? fieldNote(g, task).bin : task.to, qty: roll(4) > 0 ? fieldNote(g, task).qty : roll(20), exception: one(['', 'CHBD', 'DIFD', 'DIFW', 'BIDP', 'BIDF', 'CHBA'], '') }] })) : []),
      ];

      g = act(g, one(actions, { type: 'wait' }));
      assert.ok([...g.stock, ...g.floor].every((q) => Number.isInteger(q.qty) && q.qty > 0), `seed ${seed}: whole cases above zero`);
      assert.ok(g.orders.every((o) => unpicked(g, o) >= 0), `seed ${seed}: nothing is picked twice`);
    }
  }
});

await test('a pallet can be followed from its purchase order to its bin', () => {
  const g = workShift(newGame(7));
  const u = g.units[0];
  const d = g.deliveries.find((x) => x.id === u.delivery);
  assert.equal(d?.po, '4500017733');
  assert.ok(d.receipt);
  assert.equal(g.stock.find((q) => q.hu === u.hu)?.bin, g.tasks.find((t) => t.hu === u.hu)?.to);
});

await test('receiving: SAP refusals change nothing, and a blind confirmation leaves a wrong record', () => {
  let g = play(newGame(5), { type: 'start' });
  const tu = g.trailers[0].id;
  refused(g, { type: 'checkIn', tu }, /due at 06:10/);
  g = play(g, { type: 'wait' });
  refused(g, { type: 'receive', delivery: g.deliveries[0].id }, /not at a door/);
  g = play(g, { type: 'checkIn', tu });
  g = play(g, { type: 'dock', tu, door: 'DI02' });
  refused(g, { type: 'undock', tu }, /still on/);
  const units = g.units.map((u) => u.hu);
  g = play(g, { type: 'unload', units });
  g = play(g, { type: 'createTasks', units });
  const [task, other] = g.tasks;
  const row = { task: task.id, bin: task.to, qty: task.qty, exception: '' as const };
  refused(g, { type: 'confirm', scanned: true, rows: [{ ...row, qty: 10 }] }, /exception code/);
  refused(g, { type: 'confirm', scanned: true, rows: [{ ...row, bin: other.to }] }, /CHBD/);
  refused(g, { type: 'confirm', scanned: true, rows: [{ ...row, bin: other.to, exception: 'CHBD' }] }, /reserved/);
  refused(g, { type: 'confirm', scanned: true, rows: [{ ...row, bin: '99-99-9', exception: 'CHBD' }] }, /does not exist/);
  refused(g, { type: 'endShift' }, /can't end yet/);
  refused(g, { type: 'move', quant: g.stock[0].id, qty: 999, bin: '01-01-1' }, /whole number/);

  g = play(g, { type: 'confirm', scanned: false, rows: g.tasks.map((x) => ({ task: x.id, bin: x.to, qty: x.qty, exception: '' })) });
  assert.ok(g.deliveries[0].receipt, 'the first confirmation posts the goods receipt');
  assert.equal(mismatches(g).length, 1);
  assert.equal(g.slips, 1);
});

await test('moving stock keeps pallets, dates and records in step', () => {
  let g = morning(11, 'TUE');
  const lost = g.stock.find((q) => q.bin === g.misplaced?.from);
  assert.ok(lost && g.misplaced);
  refused(g, { type: 'move', quant: lost.id, qty: lost.qty, bin: g.misplaced.to }, /is empty/);
  assert.equal(hasRoom(g, 'LF-2010', g.misplaced.to), false, 'the scanner sees the pallet that the system does not know');

  const loose = g.stock.find((q) => q.bin.startsWith('05') && areaOf(q.bin) === '0050' && q.product.startsWith('LF-1'));
  const free = BINS.find((b) => b.area === '0010' && !g.stock.some((q) => q.bin === b.id) && !g.floor.some((f) => f.bin === b.id));
  assert.ok(loose && free);
  g = play(g, { type: 'move', quant: loose.id, qty: loose.qty, bin: free.id });
  const moved = g.stock.find((q) => q.bin === free.id);
  assert.match(moved?.hu ?? '', /^\d{10}$/, 'stock in the rack always stands on a handling unit');
  assert.equal(moved?.received, loose.received);
  assert.equal(mismatches(g).length, 2);
});

await test('shipping: a short pick needs a denial code, and the wave finds the rest elsewhere', () => {
  let g = play(morning(4, 'WED'), { type: 'start' });
  const stuck = g.stock.find((q) => q.bin === g.unreachable);
  assert.ok(stuck, 'one rack bin is taped off');
  refused(g, { type: 'move', quant: stuck.id, qty: stuck.qty, bin: '01-01-1' }, /taped off/);
  const o = g.orders[0];
  g = play(g, { type: 'createWave', orders: [o.id] });
  refused(g, { type: 'createWave', orders: [o.id] }, /no wave yet/);
  g = play(g, { type: 'releaseWave', wave: g.waves[0].id });
  const short = g.tasks.find((t) => t.open && t.request === o.id && fieldNote(g, t).qty < t.qty);
  assert.ok(short, 'the shelf holds less than the system says');
  const { qty } = fieldNote(g, short);
  const row = { task: short.id, bin: short.from, qty, exception: '' as const };
  refused(g, { type: 'confirm', scanned: true, rows: [row] }, /BIDP or BIDF/);
  refused(g, { type: 'confirm', scanned: true, rows: [{ ...row, exception: 'BIDF' }] }, /Full bin denial/);
  g = play(g, { type: 'confirm', scanned: true, rows: [{ ...row, exception: 'BIDP' }] });
  assert.ok(g.noPick.includes(short.from), 'the bin waits for a count');
  assert.ok(g.tasks.some((t) => t.open && t.product === short.product && t.from !== short.from), 'the rest comes from another bin');
  refused(g, { type: 'issue', order: o.id }, /not fully loaded/);
  refused(g, { type: 'load', units: ['1'] }, /staged/);
});

await test("late and missing cases cost 3% of the goods' value, only below the goals", () => {
  let g = play(morning(4, 'WED'), { type: 'start' });

  for (const t of g.trailers) {
    g = g.minute < t.eta ? play(g, { type: 'wait' }) : g;
    g = play(g, { type: 'checkIn', tu: t.id });
    g = play(g, { type: 'dock', tu: t.id, door: 'DO05' });
    refused(g, { type: 'undock', tu: t.id }, /Leave open orders behind/);
    g = play(g, { type: 'undock', tu: t.id, leave: true });
    g = play(g, { type: 'checkOut', tu: t.id });
  }

  const none = otif(g, 'WED');
  assert.equal(none.inFull, 0);
  assert.equal(none.charge, Math.round(none.rows.reduce((total, r) => total + r.missing, 0) * 0.03));
  assert.ok(g.trailers.every((t) => t.status === 'Completed'));
  refused(g, { type: 'createWave', orders: [g.orders[0].id] }, /no wave yet/);
  assert.equal(shelfNeeds(g).every((r) => r.demand === 0), true, 'orders whose truck has gone need nothing');
  assert.equal(otif(morning(4, 'THU'), 'WED').charge, 0);
});

await test('the night survives a student who emptied the shelves or the rack', () => {
  for (const area of ['0010', '0050']) {
    for (const shift of ['MON', 'TUE', 'WED'] as const) {
      const g = workShift(morning(6, shift));
      const kept = (row: { bin: string }) => areaOf(row.bin) !== area;
      const next = play({ ...g, stock: g.stock.filter((q) => kept(q)), floor: g.floor.filter((f) => kept(f)) }, { type: 'nextShift' });
      assert.ok(next.orders.every((o) => o.items.every((i) => i.qty > 0)), `${area} after ${shift}`);
      assert.ok(play(next, { type: 'start' }).phase === 'work');
    }
  }
});

await test('a full rack never traps a student: pallets can stay on the dock, at a price', () => {
  let g = play(newGame(2), { type: 'start' });
  const tu = g.trailers[0].id;
  g = play(g, { type: 'wait' });
  g = play(g, { type: 'checkIn', tu });
  g = play(g, { type: 'dock', tu, door: 'DI01' });
  g = play(g, { type: 'unload', units: g.units.map((u) => u.hu) });
  g = play(g, { type: 'undock', tu });
  g = play(g, { type: 'checkOut', tu });
  refused(g, { type: 'endShift' }, /8 pallets are not put away/);
  refused(g, { type: 'endShift', leave: true }, /goods receipt is missing/);
  g = play(g, { type: 'receive', delivery: g.deliveries[0].id });
  g = play(g, { type: 'endShift', leave: true });
  assert.ok(review(g).some((c) => !c.good && c.title === '8 pallets left on the dock'));
  assert.equal(score(g).parts[0].points, 5);
  g = play(play(g, { type: 'nextShift' }), { type: 'start' });
  g = play(g, { type: 'createTasks', units: g.units.filter((u) => u.state === 'dock').map((u) => u.hu) });
  assert.equal(g.tasks.filter((t) => t.open).length, 8, 'they can still be put away the next day');
});

await test('counting is blind, and a big gap needs a recount and a reason', () => {
  let g = play(morning(9, 'THU'), { type: 'start' });
  const twice = g.planted.find((p) => p.cause === 'units');
  assert.ok(twice);
  const [bin] = twice.bins;
  g = play(g, { type: 'createCounts', bins: [bin], procedure: 'Cycle Counting' });
  const [c] = g.counts;
  const real = g.floor.find((f) => f.bin === bin);
  assert.ok(real);
  const row = { count: c.id, product: real.product, qty: real.qty };
  refused(g, { type: 'count', rows: [{ ...row, qty: -1 }] }, /whole number/);
  g = play(g, { type: 'count', rows: [row] });
  assert.equal(g.counts[0].status, 'Recount');
  refused(g, { type: 'postCounts', counts: [c.id] }, /are counted/);
  g = play(g, { type: 'count', rows: [row] });
  g = play(g, { type: 'postCounts', counts: [c.id] });
  assert.equal(mismatches(g).includes(bin), false);
  const [d] = g.differences.filter((x) => !x.posted && x.bin === bin);
  refused(g, { type: 'postDifferences', product: d.product, causes: {}, reason: '' }, /Choose a cause/);
  refused(g, { type: 'postDifferences', product: d.product, causes: { [d.id]: 'units' }, reason: 'ok' }, /above your limit/);
  g = play(g, { type: 'postDifferences', product: d.product, causes: { [d.id]: 'units' }, reason: 'Units were typed as cases' });
  assert.match(g.message?.text ?? '', /approved by Dana/);
});
