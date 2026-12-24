import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CODES } from '../src/data/codes.ts';
import { EXERCISES, mistake } from '../src/data/exercises.ts';
import { APPS } from '../src/data/apps.ts';
import { fieldNote, mismatches } from '../src/engine/core.ts';
import { dueBins, look } from '../src/engine/counting.ts';
import { act } from '../src/engine/index.ts';
import type { Action, Confirmation, ExceptionCode, Game, Task } from '../src/engine/types.ts';
import { product } from '../src/data/warehouse.ts';

const units = (g: Game) => g.units.map((u) => u.hu);
const waiting = (g: Game) => g.tasks.filter((t) => t.open).toSorted((a, b) => a.order.localeCompare(b.order));

/** What a careful student enters for a task, from what is really on the floor */
function honest(g: Game, t: Task): Confirmation {
  const note = fieldNote(g, t);
  const lot = g.stock.find((q) => q.product === t.product && q.type === 'F2' && q.expires > '2027-07-13');

  if (t.expires && t.expires < '2027-07-13' && lot) {
    return { task: t.id, bin: lot.bin, qty: t.qty, exception: 'CHBA' };
  }

  const short: ExceptionCode = t.process !== '1010' ? (t.from === g.unreachable ? 'BIDF' : 'BIDP') : note.broken > 0 ? 'DIFW' : 'DIFD';

  return { task: t.id, bin: note.bin, qty: note.qty, exception: note.qty < t.qty ? short : t.process === '1010' && note.bin !== t.to ? 'CHBD' : '' };
}

const DO: Record<string, (g: Game) => Action> = {
  '/SCWM/PRDI': (g) => ({ type: 'receive', delivery: g.deliveries[0].id }),
  '/SCWM/UNLOAD': (g) => ({ type: 'unload', units: units(g) }),
  '/SCWM/DCONS': (g) => ({ type: 'deconsolidate', pallet: g.units[0].pallet }),
  '/SCWM/TODLV_I': (g) => ({ type: 'createTasks', units: units(g) }),
  '/SCWM/RFUI': (g) => ({ type: 'confirm', scanned: true, rows: [honest(g, waiting(g)[0])] }),
  '/SCWM/TO_CONF': (g) => ({ type: 'confirm', scanned: false, rows: waiting(g).map((t) => honest(g, t)) }),
  '/SCWM/TU': (g) => {
    const [t] = g.trailers;

    return t.status === 'Planned' ? { type: 'checkIn', tu: t.id } : t.docked === null ? { type: 'dock', tu: t.id, door: t.cutoff === null ? 'DI03' : 'DO07' } : t.left === null ? { type: 'undock', tu: t.id } : { type: 'checkOut', tu: t.id };
  },
  '/SCWM/ADPROD': (g) => {
    const part = (id: string) => g.stock.filter((q) => q.product === id && q.type === 'F2' && q.hu !== '' && q.qty < product(id).pallet);
    const [from, to] = part(g.stock.find((q) => part(q.product).length === 2)?.product ?? '');

    return { type: 'move', quant: from.id, qty: from.qty, bin: to.bin };
  },
  '/SCWM/WAVE': (g) => (g.waves.length === 0 ? { type: 'createWave', orders: g.orders.map((o) => o.id) } : { type: 'releaseWave', wave: g.waves[0].id }),
  '/SCWM/REPL': () => ({ type: 'replenish', products: ['LF-1040'] }),
  '/SCWM/PACK': (g) => ({ type: 'pack', picks: g.picks.filter((p) => p.hu === '').map((p) => p.id) }),
  '/SCWM/LOAD': (g) => {
    const stop = Math.max(...g.orders.filter((o) => g.picks.some((p) => p.order === o.id && !p.loaded)).map((o) => o.stop));

    return { type: 'load', units: g.picks.filter((p) => g.orders.some((o) => o.id === p.order && o.stop === stop)).map((p) => p.hu) };
  },
  '/SCWM/PRDO': (g) => ({ type: 'issue', order: g.orders.find((o) => o.issued === '')?.id ?? '' }),
  '/SCWM/PI_CREATE': (g) => ({ type: 'createCounts', bins: g.blocked, procedure: 'Ad Hoc' }),
  '/SCWM/PI_CC_CREATE': (g) => ({ type: 'createCounts', bins: dueBins(g).map((b) => b.bin), procedure: 'Cycle Counting' }),
  '/SCWM/PI_COUNT': (g) => ({ type: 'count', rows: g.counts.filter((c) => c.status === 'Active' || c.status === 'Recount').map((c) => ({ count: c.id, ...look(g, c.bin) })) }),
  '/SCWM/PI_PROCESS': (g) => ({ type: 'postCounts', counts: g.counts.map((c) => c.id) }),
  '/SCWM/DIFF_ANALYZER': (g) => {
    const row = g.differences.find((d) => !d.posted);

    return { type: 'postDifferences', product: row?.product ?? '', causes: Object.fromEntries(g.differences.map((d) => [d.id, 'broken'])), reason: 'Crushed by a forklift on the night shift' };
  },
};

for (const x of EXERCISES) {
  await test(`exercise ${x.id}: each step ticks when it is posted, not before`, () => {
    let g = x.prepare();
    assert.deepEqual(g, x.prepare(), 'every student gets the same warehouse');
    assert.equal(mistake(x, g), '');

    for (const [i, step] of x.steps.entries()) {
      const { done } = step;

      if (!done) {
        continue;
      }

      assert.equal(done(g), false, `step ${i + 1} is open before its posting`);

      for (let tries = 0; !done(g); tries++) {
        assert.ok(tries < 6, `step ${i + 1} can be finished: ${g.message?.text ?? ''}`);
        g = act(g, DO[step.code](g));
      }

      assert.equal(mistake(x, g), '', `step ${i + 1} is no mistake`);
    }

    const known = x.id === 'taken' ? 1 : 0;
    assert.equal(mismatches(g).filter((bin) => !g.noPick.includes(bin)).length, known, 'the shelf matches the screen, apart from the pallet nobody booked');
  });
}

/** The mistake that an exercise reports after a student confirms the first task without looking */
function blind(id: string): string {
  const x = EXERCISES.find((e) => e.id === id);
  assert.ok(x);
  let g = x.prepare();

  while (waiting(g).length === 0) {
    g = act(g, DO['/SCWM/WAVE'](g));
  }

  const [t] = waiting(g);

  return mistake(x, act(g, { type: 'confirm', scanned: false, rows: [{ task: t.id, bin: t.process === '1010' ? t.to : t.from, qty: t.qty, exception: '' }] }));
}

await test('a careless entry is caught', () => {
  for (const id of ['missing', 'taken', 'denial', 'dates', 'refill']) {
    assert.notEqual(blind(id), '', id);
  }
});

await test('texts name the right bins, and every transaction is practised and explained', () => {
  const taken = EXERCISES.find((x) => x.id === 'taken');
  assert.ok(taken?.steps[1].why.includes(taken.prepare().tasks[0].to));
  const used = new Set(EXERCISES.flatMap((x) => x.steps.map((s) => s.code)));
  assert.deepEqual(APPS.filter((a) => !used.has(a.code)).map((a) => a.code), []);
  assert.deepEqual(CODES.filter((c) => c.kind === 'Transaction').length, APPS.length);
});
