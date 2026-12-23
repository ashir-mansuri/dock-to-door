import { useState } from 'react';
import { deliveryStatus } from '../engine/report.ts';
import type { Delivery } from '../engine/types.ts';
import { product } from '../data/warehouse.ts';
import { Button, Grid, Input, Panel, Select, StatusBadge, Tabs, Transaction, usDate } from '../ui.tsx';
import { useGame } from '../useGame.ts';

const FIND = {
  'ERP Document': (d: Delivery) => d.id,
  'Purchase Order': (d: Delivery) => d.po,
  'Transportation Unit': (d: Delivery) => d.tu,
  'Ship-From Party': (d: Delivery) => d.vendor,
};

const TABS = ['Items', 'Handling Units', 'Status', 'Document Flow'];

/** /SCWM/PRDI */
export function DeliveryScreen({ open }: { open: (code: string) => void }) {
  const { g, send } = useGame();
  const [field, setField] = useState<keyof typeof FIND>('ERP Document');
  const [text, setText] = useState('');
  const [chosen, setChosen] = useState('');
  const [tab, setTab] = useState('Items');
  // Deliveries still waiting for their goods receipt come first
  const found = g.deliveries.filter((d) => FIND[field](d).toLowerCase().includes(text.trim().toLowerCase())).toSorted((a, b) => Number(a.receipt !== '') - Number(b.receipt !== ''));
  const d = found.find((x) => x.id === chosen) ?? found.at(0);
  const units = g.units.filter((u) => u.delivery === d?.id);
  const taskOf = (hu: string) => g.tasks.find((t) => t.hu === hu && t.process === '1010');

  return (
    <Transaction
      title="Maintain Inbound Delivery"
      code="/SCWM/PRDI"
      tools={
        <>
          <Button primary disabled={!d} onClick={() => d && send({ type: 'receive', delivery: d.id })}>Goods Receipt</Button>
          <Button onClick={() => open('/SCWM/UNLOAD')}>Unload</Button>
          <Button onClick={() => open('/SCWM/TODLV_I')}>Follow-On Function: Warehouse Task</Button>
        </>
      }
    >
      <Panel
        title="Inbound Delivery"
        right={
          <div className="flex flex-wrap gap-2">
            <Select aria-label="Find by" value={field} onChange={(e) => setField(Object.keys(FIND).find((k): k is keyof typeof FIND => k === e.target.value) ?? 'ERP Document')}>
              {Object.keys(FIND).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </Select>
            <Input aria-label="Find" placeholder="Find" value={text} onChange={(e) => setText(e.target.value)} className="w-40" />
          </div>
        }
      >
        <Grid
          label="Inbound deliveries"
          rows={found}
          id={(x) => x.id}
          selected={d ? [d.id] : []}
          onSelect={([id]) => setChosen(id)}
          empty="No inbound delivery found"
          columns={[
            { head: 'Document', cell: (x) => <span className="tabular">{x.id}</span> },
            { head: 'Purchase Order', cell: (x) => <span className="tabular">{x.po}</span> },
            { head: 'Ship-From Party', cell: (x) => `${x.vendor}, ${x.city}` },
            { head: 'Transportation Unit', cell: (x) => <span className="whitespace-nowrap">{x.tu}</span> },
            { head: 'Goods Receipt', cell: (x) => <StatusBadge value={deliveryStatus(g, x).receipt} /> },
            { head: 'Putaway', cell: (x) => <StatusBadge value={deliveryStatus(g, x).putaway} /> },
          ]}
        />
      </Panel>
      {d && (
        <>
          <Tabs tabs={TABS} value={tab} onChange={setTab} />
          <div className="p-4">
            {tab === 'Items' && (
              <Grid
                label="Items"
                rows={d.items}
                id={(i) => String(i.no)}
                empty="No items"
                columns={[
                  { head: 'Item', cell: (i) => i.no },
                  { head: 'Product', cell: (i) => i.product },
                  { head: 'Description', cell: (i) => product(i.product).name },
                  { head: 'Quantity', right: true, cell: (i) => i.qty },
                  { head: 'UoM', cell: () => 'CS' },
                  { head: 'Ordered', right: true, cell: (i) => i.ordered },
                  { head: 'Batch', cell: (i) => i.batch },
                  { head: 'SLED/BBD', cell: (i) => usDate(i.expires) },
                  { head: 'Gross Weight (LB)', right: true, cell: (i) => (i.qty * product(i.product).weight).toLocaleString('en-US') },
                ]}
              />
            )}
            {tab === 'Handling Units' && (
              <Grid
                label="Handling units"
                rows={units}
                id={(u) => u.hu}
                empty="No handling units"
                columns={[
                  { head: 'Handling Unit', cell: (u) => <span className="tabular">{u.hu}</span> },
                  { head: 'Item', cell: (u) => u.item },
                  { head: 'Product', cell: (u) => `${u.product} ${product(u.product).name}` },
                  { head: 'Quantity', right: true, cell: (u) => `${u.qty} CS` },
                  { head: 'Location', cell: (u) => (u.state === 'trailer' ? `Trailer ${d.tu}` : u.state === 'dock' ? 'GR-ZONE' : (taskOf(u.hu)?.to ?? '')) },
                ]}
              />
            )}
            {tab === 'Status' && (
              <dl className="grid max-w-md grid-cols-2 gap-y-2 text-[14px]">
                {Object.entries({ Unloading: 'unloading', 'Goods Receipt': 'receipt', 'Putaway Planned': 'planned', Putaway: 'putaway', Completion: 'completion' } as const).map(([name, key]) => (
                  <div key={key} className="contents">
                    <dt className="text-muted">{name}</dt>
                    <dd><StatusBadge value={deliveryStatus(g, d)[key]} /></dd>
                  </div>
                ))}
              </dl>
            )}
            {tab === 'Document Flow' && (
              <ol className="space-y-2 border-l-2 border-line pl-4 text-[14px]">
                <li>Purchase order <strong className="tabular">{d.po}</strong> to {d.vendor}</li>
                <li>Inbound delivery <strong className="tabular">{d.id}</strong> on transportation unit {d.tu}</li>
                {d.receipt && <li>Goods receipt, material document <strong className="tabular">{d.receipt}</strong></li>}
                {units.map((u) => {
                  const t = taskOf(u.hu);

                  return t ? (
                    <li key={u.hu} className="tabular">
                      Warehouse order {t.order}, task <strong>{t.id}</strong>: pallet {u.hu} to bin {t.to}, {t.open ? 'open' : `${t.actual} of ${t.qty} CS confirmed${t.exception ? ` with ${t.exception}` : ''}`}
                    </li>
                  ) : null;
                })}
                {!d.receipt && <li className="text-muted">Goods receipt not posted yet</li>}
              </ol>
            )}
          </div>
        </>
      )}
    </Transaction>
  );
}
