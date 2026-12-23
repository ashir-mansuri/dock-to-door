import { useState } from 'react';
import { product } from '../data/warehouse.ts';
import { clock, sum } from '../engine/core.ts';
import { openQty, picksOf, unpicked } from '../engine/outbound.ts';
import { progress } from '../engine/report.ts';
import type { Game, OutboundOrder } from '../engine/types.ts';
import { Button, Grid, Panel, StatusBadge, Tabs, Transaction, usDate } from '../ui.tsx';
import type { Column } from '../ui.tsx';
import { useGame } from '../useGame.ts';

/** The status block of an outbound delivery order */
function orderStatus(g: Game, o: OutboundOrder) {
  const cases = sum(o.items, (i) => i.qty);
  const picks = picksOf(g, o.id);
  const packed = sum(picks.filter((p) => p.hu !== ''), (p) => p.qty);
  const loaded = sum(picks.filter((p) => p.loaded), (p) => p.qty);

  return { picking: progress(cases - unpicked(g, o), cases), packing: progress(packed, cases), loading: progress(loaded, cases), issue: progress(o.issued ? 1 : 0, 1) };
}

export const orderColumns = (g: Game): Array<Column<OutboundOrder>> => [
  { head: 'Document', cell: (o) => <span className="tabular">{o.id}</span> },
  { head: 'Ship-To Party', cell: (o) => <>{o.customer}, {o.city} {o.rush && <strong className="text-warn">Rush</strong>}</> },
  { head: 'TU', cell: (o) => o.tu },
  { head: 'Stop', right: true, cell: (o) => o.stop },
  { head: 'Leaves', cell: (o) => clock(o.cutoff) },
  { head: 'Picking', cell: (o) => <StatusBadge value={orderStatus(g, o).picking} /> },
  { head: 'Loading', cell: (o) => <StatusBadge value={orderStatus(g, o).loading} /> },
  { head: 'Goods Issue', cell: (o) => <StatusBadge value={orderStatus(g, o).issue} /> },
];

const TABS = ['Items', 'Handling Units', 'Status', 'Document Flow'];

/** /SCWM/PRDO */
export function OrderScreen({ open }: { open: (code: string) => void }) {
  const { g, send } = useGame();
  const [chosen, setChosen] = useState('');
  const [tab, setTab] = useState('Items');
  const [split, setSplit] = useState(false);
  const orders = g.orders.filter((o) => o.shift === g.shift).toSorted((a, b) => Number(a.issued !== '') - Number(b.issued !== '') || a.cutoff - b.cutoff || a.stop - b.stop);
  const o = orders.find((x) => x.id === chosen) ?? orders.at(0);
  const picks = o ? picksOf(g, o.id) : [];
  const tasks = g.tasks.filter((t) => t.request === o?.id);

  return (
    <Transaction
      title="Maintain Outbound Delivery Order"
      code="/SCWM/PRDO"
      tools={
        <>
          <Button primary disabled={!o} onClick={() => o && send({ type: 'issue', order: o.id, split })}>Goods Issue</Button>
          <label className="flex items-center gap-1.5 text-[13px]"><input type="checkbox" checked={split} onChange={(e) => setSplit(e.target.checked)} className="h-4 w-4 accent-brand" />Allow delivery split</label>
          <Button onClick={() => open('/SCWM/WAVE')}>Wave</Button>
          <Button onClick={() => open('/SCWM/PACK')}>Pack</Button>
          <Button onClick={() => open('/SCWM/LOAD')}>Load</Button>
        </>
      }
    >
      <Panel title="Outbound Delivery Orders">
        <Grid
          label="Outbound delivery orders"
          rows={orders}
          id={(x) => x.id}
          selected={o ? [o.id] : []}
          onSelect={([id]) => {
            setChosen(id);
            setSplit(false);
          }}
          empty="No orders today"
          columns={orderColumns(g)}
        />
      </Panel>
      {o && (
        <>
          <Tabs tabs={TABS} value={tab} onChange={setTab} />
          <div className="p-4">
            {tab === 'Items' && (
              <Grid
                label="Items"
                rows={o.items}
                id={(i) => String(i.no)}
                empty="No items"
                columns={[
                  { head: 'Item', cell: (i) => i.no },
                  { head: 'Product', cell: (i) => i.product },
                  { head: 'Description', cell: (i) => product(i.product).name },
                  { head: 'Quantity', right: true, cell: (i) => `${i.qty} CS` },
                  { head: 'Picked', right: true, cell: (i) => `${sum(picks.filter((p) => p.product === i.product), (p) => p.qty)} CS` },
                  { head: 'Without a Task', right: true, cell: (i) => `${openQty(g, o, i.product)} CS` },
                  { head: 'Gross Weight (LB)', right: true, cell: (i) => (i.qty * product(i.product).weight).toLocaleString('en-US') },
                ]}
              />
            )}
            {tab === 'Handling Units' && (
              <Grid
                label="Picked goods"
                rows={picks}
                id={(p) => String(p.id)}
                empty="Nothing is picked yet"
                columns={[
                  { head: 'Handling Unit', cell: (p) => <span className="tabular">{p.hu || 'Not packed'}</span> },
                  { head: 'Product', cell: (p) => `${p.product} ${product(p.product).name}` },
                  { head: 'Quantity', right: true, cell: (p) => `${p.qty} CS` },
                  { head: 'Batch', cell: (p) => p.batch },
                  { head: 'SLED/BBD', cell: (p) => usDate(p.expires) },
                  { head: 'Location', cell: (p) => (p.loaded ? `Truck ${o.tu}` : p.hu ? 'GI-ZONE' : 'PACK') },
                ]}
              />
            )}
            {tab === 'Status' && (
              <dl className="grid max-w-md grid-cols-2 gap-y-2 text-[14px]">
                {Object.entries({ Picking: 'picking', Packing: 'packing', Loading: 'loading', 'Goods Issue': 'issue' } as const).map(([name, key]) => (
                  <div key={key} className="contents">
                    <dt className="text-muted">{name}</dt>
                    <dd><StatusBadge value={orderStatus(g, o)[key]} /></dd>
                  </div>
                ))}
              </dl>
            )}
            {tab === 'Document Flow' && (
              <ol className="space-y-2 border-l-2 border-line pl-4 text-[14px]">
                <li>Outbound delivery order <strong className="tabular">{o.id}</strong> for {o.customer}, {o.city}</li>
                {o.wave && <li>Wave <strong className="tabular">{o.wave}</strong></li>}
                {tasks.map((t) => (
                  <li key={t.id} className="tabular">
                    Warehouse order {t.order}, task <strong>{t.id}</strong>: {t.product} from bin {t.from}, {t.open ? `${t.qty} CS open` : `${t.actual} of ${t.qty} CS confirmed${t.exception ? ` with ${t.exception}` : ''}`}
                  </li>
                ))}
                {o.issued ? <li>Goods issue, outbound delivery <strong className="tabular">{o.issued}</strong></li> : <li className="text-muted">Goods issue not posted yet</li>}
              </ol>
            )}
          </div>
        </>
      )}
    </Transaction>
  );
}
