// The warehouse engine. It keeps two truths apart: `stock` is what the system believes,
// `floor` is what is really on the shelves. A wrong confirmation makes them differ.
import { DOORS } from '../data/warehouse.ts';
import { clock, count, error, ok } from './core.ts';
import { createCounts, enterCounts, postCounts, postDifferences } from './counting.ts';
import { confirmPutaway, createTasks, deconsolidate, deliveryOf, move, receive, unload } from './inbound.ts';
import { confirmPick, createWave, holdTruck, issue, load, otif, pack, releaseWave, replenish } from './outbound.ts';
import { detention, openWork, overtime } from './report.ts';
import { addRushOrders, nextMorning, RUSH_AT } from './setup.ts';
import type { Action, Confirmation, Game, Message, TransportUnit } from './types.ts';

export { newGame } from './setup.ts';

function confirm(g: Game, row: Confirmation, scanned: boolean): Message {
  const task = g.tasks.find((t) => t.id === row.task && t.open);

  if (!task) {
    return error('Select an open warehouse task');
  }

  if (!Number.isInteger(row.qty) || row.qty < 0 || row.qty > task.qty) {
    return error(`Enter a whole number from 0 to ${task.qty} for warehouse task ${task.id}`);
  }

  return task.process === '1010' ? confirmPutaway(g, task, row, scanned) : confirmPick(g, task, row, scanned);
}

function dock(g: Game, t: TransportUnit | undefined, door: string): Message {
  if (!t || t.status !== 'Active' || t.docked !== null) {
    return error('Post the arrival at checkpoint first');
  }

  if (!DOORS[t.cutoff === null ? 'inbound' : 'outbound'].includes(door)) {
    return error(door ? `Door ${door} can't be used in this direction` : 'Assign a door');
  }

  if (g.trailers.some((x) => x.door === door && x.docked !== null && x.left === null)) {
    return error(`Door ${door} is occupied`);
  }

  g.minute += 10;
  t.door = door;
  t.docked = g.minute;

  return ok(`Arrival at door ${door} posted for ${t.id}`);
}

function undock(g: Game, t: TransportUnit | undefined, leave: boolean): Message {
  if (!t || t.docked === null || t.left !== null) {
    return error('This transportation unit is not at a door');
  }

  const loaded = g.units.filter((u) => u.state === 'trailer' && deliveryOf(g, u.delivery)?.tu === t.id).length;

  if (loaded > 0) {
    return error(`${count(loaded, 'handling unit')} ${loaded === 1 ? 'is' : 'are'} still on ${t.id}`);
  }

  const reason = t.cutoff === null ? '' : holdTruck(g, t.id, leave);

  if (reason) {
    return error(reason);
  }

  t.left = g.minute;

  for (const o of g.orders) {
    if (o.tu === t.id && o.shift === g.shift && o.issued) {
      o.left = g.minute;
    }
  }

  g.minute += 5;
  const late = t.cutoff !== null && t.left > t.cutoff;

  return { kind: late ? 'W' : 'S', text: `Departure from door ${t.door} posted for ${t.id}${late ? `, ${t.left - (t.cutoff ?? 0)} minutes late` : ''}` };
}

function wait(g: Game): Message {
  const next = g.trailers.filter((t) => t.status === 'Planned' && t.eta > g.minute).toSorted((a, b) => a.eta - b.eta).at(0);

  if (!next) {
    return error('No more trailers are expected this shift');
  }

  g.minute = next.eta;

  return { kind: 'I', text: `${next.id} is at the gate` };
}

function run(g: Game, a: Action): Message | null {
  switch (a.type) {
    case 'start': {
      g.phase = 'work';

      return null;
    }

    case 'wait': {
      return wait(g);
    }

    case 'checkIn': {
      const t = g.trailers.find((x) => x.id === a.tu);

      if (!t || t.status !== 'Planned') {
        return error('Select a planned transportation unit');
      }

      if (g.minute < t.eta) {
        return error(`Transportation unit ${t.id} has not reached the checkpoint yet. It is due at ${clock(t.eta)}`);
      }

      t.status = 'Active';
      g.minute += 5;

      return ok(`Arrival at checkpoint posted for ${t.id}`);
    }

    case 'dock': {
      return dock(g, g.trailers.find((x) => x.id === a.tu), a.door);
    }

    case 'undock': {
      return undock(g, g.trailers.find((x) => x.id === a.tu), a.leave ?? false);
    }

    case 'checkOut': {
      const t = g.trailers.find((x) => x.id === a.tu);

      if (!t || t.left === null || t.status !== 'Active') {
        return error('Post the departure from door first');
      }

      t.status = 'Completed';
      g.minute += 2;

      return ok(`Departure from checkpoint posted for ${t.id}`);
    }

    case 'unload': {
      return unload(g, a.units);
    }

    case 'receive': {
      return receive(g, a.delivery);
    }

    case 'deconsolidate': {
      return deconsolidate(g, a.pallet);
    }

    case 'createTasks': {
      return createTasks(g, a.units);
    }

    case 'confirm': {
      let last = error('Select an open warehouse task');

      for (const row of a.rows) {
        last = confirm(g, row, a.scanned);

        if (last.kind === 'E') {
          return last;
        }
      }

      return a.rows.length > 1 ? { kind: last.kind, text: `${a.rows.length} warehouse tasks confirmed. Last one: ${last.text}` } : last;
    }

    case 'move': {
      return move(g, a);
    }

    case 'createWave': {
      return createWave(g, a.orders);
    }

    case 'releaseWave': {
      return releaseWave(g, a.wave);
    }

    case 'replenish': {
      return replenish(g, a.products);
    }

    case 'pack': {
      return pack(g, a.picks);
    }

    case 'load': {
      return load(g, a.units);
    }

    case 'issue': {
      return issue(g, a.order, a.split ?? false);
    }

    case 'createCounts': {
      return createCounts(g, a.bins, a.procedure);
    }

    case 'count': {
      return enterCounts(g, a.rows);
    }

    case 'postCounts': {
      return postCounts(g, a.counts);
    }

    case 'postDifferences': {
      return postDifferences(g, a.product, a.causes, a.reason);
    }

    case 'endShift': {
      const left = openWork(g, a.leave);

      if (left.length > 0) {
        return error(`The shift can't end yet: ${left.join(', ')}`);
      }

      g.phase = 'report';
      g.costs.detention += detention(g);
      g.costs.overtime += overtime(g);
      g.costs.hollis += otif(g, g.shift).charge;

      return null;
    }

    case 'nextShift': {
      nextMorning(g);

      return null;
    }

    case 'finish': {
      g.phase = 'score';

      return null;
    }
  }
}

/** Apply one action. An error changes nothing except the message. */
export function act(prev: Game, a: Action): Game {
  const g = structuredClone(prev);
  const message = run(g, a);

  if (message?.kind === 'E') {
    return { ...prev, message };
  }

  if (a.type !== 'wait' && g.shift === prev.shift) {
    g.worked += g.minute - prev.minute;
  }

  if (g.shift === 'FRI' && g.phase === 'work' && g.minute >= RUSH_AT && !g.orders.some((o) => o.rush)) {
    addRushOrders(g);
  }

  return { ...g, message };
}


