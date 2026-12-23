import { useState } from 'react';
import { DOORS } from '../data/warehouse.ts';
import { clock } from '../engine/core.ts';
import { picksOf } from '../engine/outbound.ts';
import { FREE_MINUTES } from '../engine/report.ts';
import { Button, Grid, Panel, Select, StatusBadge, Transaction } from '../ui.tsx';
import { useGame } from '../useGame.ts';

/** /SCWM/TU */
export function TrailerScreen() {
  const { g, send } = useGame();
  const [chosen, setChosen] = useState('');
  const [typed, setDoor] = useState('');
  const [leave, setLeave] = useState(false);
  const t = g.trailers.find((x) => x.id === chosen) ?? g.trailers.find((x) => x.status !== 'Completed') ?? g.trailers.at(0);
  const tu = t?.id ?? '';
  const outbound = (t?.cutoff ?? null) !== null;
  const doors = DOORS[outbound ? 'outbound' : 'inbound'];
  const door = doors.includes(typed) ? typed : '';
  const orders = g.orders.filter((o) => o.tu === tu);
  const deliveries = g.deliveries.filter((d) => d.tu === tu);
  const units = g.units.filter((u) => deliveries.some((d) => d.id === u.delivery));

  return (
    <Transaction
      title="Process Transportation Unit"
      code="/SCWM/TU"
      tools={
        <>
          <Button onClick={() => send({ type: 'checkIn', tu })}>Arrival at Checkpoint</Button>
          <Select aria-label="Door" value={door} onChange={(e) => setDoor(e.target.value)}>
            <option value="">Assign door</option>
            {doors.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </Select>
          <Button onClick={() => send({ type: 'dock', tu, door })}>Arrival at Door</Button>
          {outbound && (
            <label className="flex items-center gap-1.5 text-[13px]"><input type="checkbox" checked={leave} onChange={(e) => setLeave(e.target.checked)} className="h-4 w-4 accent-brand" />Leave open orders behind</label>
          )}
          <Button onClick={() => send({ type: 'undock', tu, leave: outbound && leave })}>Departure from Door</Button>
          <Button onClick={() => send({ type: 'checkOut', tu })}>Departure from Checkpoint</Button>
        </>
      }
    >
      <Panel title="Transportation Units">
        <Grid
          label="Transportation units"
          rows={g.trailers}
          id={(x) => x.id}
          selected={[tu]}
          onSelect={([id]) => {
            setChosen(id);
            setLeave(false);
          }}
          empty="No transportation units today"
          columns={[
            { head: 'Transportation Unit', cell: (x) => <span className="whitespace-nowrap">{x.id}</span> },
            { head: 'Carrier', cell: (x) => x.carrier },
            { head: 'Direction', cell: (x) => (x.cutoff === null ? 'Inbound' : 'Outbound') },
            { head: 'Status', cell: (x) => <StatusBadge value={x.status} /> },
            { head: 'Planned Arrival', cell: (x) => clock(x.eta) },
            { head: 'Door', cell: (x) => x.door },
            { head: 'At Door', cell: (x) => (x.docked === null ? '' : clock(x.docked)) },
            { head: 'Free Until', cell: (x) => (x.docked === null || x.cutoff !== null ? '' : clock(x.docked + FREE_MINUTES)) },
            { head: 'Must Leave By', cell: (x) => (x.cutoff === null ? '' : <strong>{clock(x.cutoff)}</strong>) },
            { head: 'Left Door', cell: (x) => (x.left === null ? '' : clock(x.left)) },
          ]}
        />
      </Panel>
      <Panel title="Assigned Deliveries">
        {outbound ? (
          <Grid
            label="Assigned orders"
            rows={orders}
            id={(o) => o.id}
            empty="No orders assigned"
            columns={[
              { head: 'Outbound Delivery Order', cell: (o) => <span className="tabular">{o.id}</span> },
              { head: 'Ship-To Party', cell: (o) => `${o.customer}, ${o.city}` },
              { head: 'Stop', right: true, cell: (o) => o.stop },
              { head: 'Loaded', right: true, cell: (o) => new Set(picksOf(g, o.id).flatMap((p) => (p.loaded ? [p.hu] : []))).size },
              { head: 'Goods Issue', cell: (o) => <StatusBadge value={o.issued ? 'Completed' : 'Not Started'} /> },
            ]}
          />
        ) : (
        <Grid
          label="Assigned deliveries"
          rows={deliveries}
          id={(d) => d.id}
          empty="No deliveries assigned"
          columns={[
            { head: 'Inbound Delivery', cell: (d) => <span className="tabular">{d.id}</span> },
            { head: 'Ship-From Party', cell: (d) => `${d.vendor}, ${d.city}` },
            { head: 'Handling Units', right: true, cell: () => units.length },
            { head: 'Still on Trailer', right: true, cell: () => units.filter((u) => u.state === 'trailer').length },
          ]}
        />
        )}
      </Panel>
    </Transaction>
  );
}
