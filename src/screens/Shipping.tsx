import { useState } from 'react';
import { product, SHELF_MIN } from '../data/warehouse.ts';
import { sum } from '../engine/core.ts';
import { canShip, orderOf, picksOf, shelfNeeds, unpicked } from '../engine/outbound.ts';
import type { Game, Pick } from '../engine/types.ts';
import { Button, Grid, Panel, StatusBadge, Transaction } from '../ui.tsx';
import { useGame } from '../useGame.ts';
import { orderColumns } from './Orders.tsx';

/** /SCWM/WAVE */
export function WaveScreen() {
  const { g, send } = useGame();
  const [orders, setOrders] = useState<Array<string>>([]);
  const [chosen, setChosen] = useState('');
  const waves = g.waves.filter((w) => g.orders.some((o) => o.wave === w.id && o.shift === g.shift)).toReversed();
  const wave = waves.find((w) => w.id === chosen) ?? waves.at(0);
  const inWave = (id: string) => g.orders.filter((o) => o.wave === id);

  return (
    <Transaction
      title="Wave Management"
      code="/SCWM/WAVE"
      tools={
        <>
          <Button
            onClick={() => {
              if (send({ type: 'createWave', orders })?.kind === 'S') {
                setOrders([]);
                setChosen('');
              }
            }}
          >
            Create Wave
          </Button>
          <Button primary onClick={() => send({ type: 'releaseWave', wave: wave?.id ?? '' })}>Release Wave</Button>
        </>
      }
    >
      <Panel title="Orders without a Wave">
        <Grid label="Orders without a wave" rows={g.orders.filter((o) => o.wave === '' && canShip(g, o)).toSorted((a, b) => a.cutoff - b.cutoff || a.stop - b.stop)} id={(o) => o.id} selected={orders} onSelect={setOrders} many empty="Every order is in a wave" columns={orderColumns(g).slice(0, 5)} />
      </Panel>
      <Panel title="Waves">
        <Grid
          label="Waves"
          rows={waves}
          id={(w) => w.id}
          selected={wave ? [wave.id] : []}
          onSelect={([id]) => setChosen(id)}
          empty="No waves yet. Select orders above and create one"
          columns={[
            { head: 'Wave', cell: (w) => <span className="tabular">{w.id}</span> },
            { head: 'Transportation Units', cell: (w) => [...new Set(inWave(w.id).map((o) => o.tu))].join(', ') },
            { head: 'Orders', right: true, cell: (w) => w.orders.length },
            { head: 'Status', cell: (w) => <StatusBadge value={w.released ? 'Released' : 'Planned'} /> },
            { head: 'Open Tasks', right: true, cell: (w) => g.tasks.filter((t) => t.open && w.orders.includes(t.request)).length },
            { head: 'Not Picked', right: true, cell: (w) => `${sum(inWave(w.id), (o) => unpicked(g, o))} CS` },
          ]}
        />
      </Panel>
    </Transaction>
  );
}

/** /SCWM/REPL */
export function ReplenishScreen() {
  const { g, send } = useGame();
  const [chosen, setChosen] = useState<Array<string>>([]);
  const rows = shelfNeeds(g).toSorted((a, b) => Number(b.low) - Number(a.low));

  return (
    <Transaction
      title="Schedule Replenishment"
      code="/SCWM/REPL"
      tools={
        <>
          <Button
            primary
            onClick={() => {
              if (send({ type: 'replenish', products: chosen })?.kind === 'S') {
                setChosen([]);
              }
            }}
          >
            Create + Save
          </Button>
          <Button onClick={() => setChosen(rows.flatMap((r) => (r.low && r.from && r.qty > 0 ? [r.id] : [])))}>Select Low Bins</Button>
        </>
      }
    >
      <Panel title="Pick Shelves">
        <p className="mb-2 text-[13px] text-muted">A bin is low when it holds fewer than {SHELF_MIN} cases, or fewer than the open orders need.</p>
        <Grid
          label="Pick shelves"
          rows={rows}
          id={(r) => r.id}
          selected={chosen}
          onSelect={setChosen}
          many
          empty="No pick shelf can be refilled"
          columns={[
            { head: 'Product', cell: (r) => r.id },
            { head: 'Description', cell: (r) => product(r.id).name },
            { head: 'Fixed Bin', cell: (r) => r.bin },
            { head: 'Free Stock', right: true, cell: (r) => `${r.held} CS` },
            { head: 'On the Way', right: true, cell: (r) => `${r.coming} CS` },
            { head: 'Orders Need', right: true, cell: (r) => `${r.demand} CS` },
            { head: 'Level', cell: (r) => (r.low ? <strong className="text-warn">Low</strong> : 'Enough') },
            { head: 'Source Bin', cell: (r) => r.from?.bin ?? 'No rack stock' },
            { head: 'Repl. Qty', right: true, cell: (r) => (r.from ? `${Math.max(0, r.qty)} CS` : '') },
          ]}
        />
      </Panel>
    </Transaction>
  );
}

const shipTo = (g: Game, id: string) => {
  const o = orderOf(g, id);

  return o ? `${o.customer}, ${o.city}` : '';
};

const contents = (picks: Array<Pick>) => picks.map((p) => `${p.qty} CS ${p.product}`).join(', ');

/** /SCWM/PACK */
export function PackScreen() {
  const { g, send } = useGame();
  const [chosen, setChosen] = useState<Array<string>>([]);
  const loose = g.picks.filter((p) => p.hu === '');

  return (
    <Transaction
      title="Work Center: Packing"
      code="/SCWM/PACK"
      tools={
        <Button
          primary
          onClick={() => {
            if (send({ type: 'pack', picks: loose.flatMap((p) => (chosen.includes(String(p.id)) ? [p.id] : [])) })?.kind === 'S') {
              setChosen([]);
            }
          }}
        >
          Create HU + Pack
        </Button>
      }
    >
      <Panel title="Picked Cases at the Work Center">
        <p className="mb-2 text-[13px] text-muted">One pallet per store. Wait until all loose cases of an order are here, then pack them together.</p>
        <Grid
          label="Picked cases"
          rows={loose}
          id={(p) => String(p.id)}
          selected={chosen}
          onSelect={setChosen}
          many
          empty="No loose cases are waiting"
          columns={[
            { head: 'Outbound Delivery Order', cell: (p) => <span className="tabular">{p.order}</span> },
            { head: 'Ship-To Party', cell: (p) => shipTo(g, p.order) },
            { head: 'Product', cell: (p) => p.product },
            { head: 'Description', cell: (p) => product(p.product).name },
            { head: 'Quantity', right: true, cell: (p) => `${p.qty} CS` },
            { head: 'Batch', cell: (p) => p.batch },
          ]}
        />
      </Panel>
    </Transaction>
  );
}

/** /SCWM/LOAD */
export function LoadScreen() {
  const { g, send } = useGame();
  const [chosen, setChosen] = useState<Array<string>>([]);
  const orders = g.orders.filter((o) => o.shift === g.shift).toSorted((a, b) => a.cutoff - b.cutoff || b.stop - a.stop);
  const units = orders.flatMap((o) => [...new Set(picksOf(g, o.id).flatMap((p) => (p.hu ? [p.hu] : [])))].map((hu) => ({ hu, order: o, picks: g.picks.filter((p) => p.hu === hu) })));
  const staged = units.filter((u) => u.picks.some((p) => !p.loaded));
  const truck = (id: string) => g.trailers.find((t) => t.id === id);

  return (
    <Transaction
      title="Load"
      code="/SCWM/LOAD"
      tools={
        <Button
          primary
          onClick={() => {
            const done = send({ type: 'load', units: chosen });

            if (done && done.kind !== 'E') {
              setChosen([]);
            }
          }}
        >
          Load
        </Button>
      }
    >
      <Panel title="Handling Units in GI-ZONE">
        <p className="mb-2 text-[13px] text-muted">The driver unloads from the back, so load the last stop first.</p>
        <Grid
          label="Staged handling units"
          rows={staged}
          id={(u) => u.hu}
          selected={chosen}
          onSelect={setChosen}
          many
          empty="No handling units are staged"
          columns={[
            { head: 'Handling Unit', cell: (u) => <span className="tabular">{u.hu}</span> },
            { head: 'Transportation Unit', cell: (u) => u.order.tu },
            { head: 'Door', cell: (u) => (truck(u.order.tu)?.docked === null ? 'Not at a door' : truck(u.order.tu)?.door) },
            { head: 'Stop', right: true, cell: (u) => u.order.stop },
            { head: 'Ship-To Party', cell: (u) => `${u.order.customer}, ${u.order.city}` },
            { head: 'Contents', cell: (u) => contents(u.picks) },
          ]}
        />
      </Panel>
      <Panel title="Loaded Today">
        <Grid
          label="Loaded handling units"
          rows={units.filter((u) => u.picks.every((p) => p.loaded))}
          id={(u) => u.hu}
          empty="Nothing is loaded yet"
          columns={[
            { head: 'Handling Unit', cell: (u) => <span className="tabular">{u.hu}</span> },
            { head: 'Transportation Unit', cell: (u) => u.order.tu },
            { head: 'Ship-To Party', cell: (u) => `${u.order.customer}, ${u.order.city}` },
            { head: 'Contents', cell: (u) => contents(u.picks) },
          ]}
        />
      </Panel>
    </Transaction>
  );
}
