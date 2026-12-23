import { useState } from 'react';
import { AREAS, BINS, fixedBin, product, PRODUCTS } from '../data/warehouse.ts';
import { clock } from '../engine/core.ts';
import { deliveryStatus } from '../engine/report.ts';
import type { Game, Task } from '../engine/types.ts';
import { cx, Grid, Input, Panel, StatusBadge, Transaction } from '../ui.tsx';
import type { Column } from '../ui.tsx';
import { useGame } from '../useGame.ts';
import { orderColumns } from './Orders.tsx';
import { STOCK_COLUMNS } from './Stock.tsx';

const TREE = [
  { branch: 'Outbound / Documents', nodes: ['Outbound Delivery Order', 'Wave'] },
  { branch: 'Inbound / Documents', nodes: ['Inbound Delivery', 'Transportation Unit'] },
  { branch: 'Physical Inventory', nodes: ['Count Overview'] },
  { branch: 'Documents', nodes: ['Warehouse Order', 'Warehouse Task'] },
  { branch: 'Stock and Bin', nodes: ['Physical Stock', 'Storage Bin'] },
  { branch: 'Product Master Data', nodes: ['Warehouse Attributes'] },
];

const TASKS: Array<Column<Task>> = [
  { head: 'Warehouse Task', cell: (t) => <span className="tabular">{t.id}</span> },
  { head: 'Warehouse Order', cell: (t) => <span className="tabular">{t.order}</span> },
  { head: 'WPT', cell: (t) => t.process },
  { head: 'Product', cell: (t) => t.product },
  { head: 'Target Qty', right: true, cell: (t) => `${t.qty} CS` },
  { head: 'Actual Qty', right: true, cell: (t) => (t.open ? '' : `${t.actual} CS`) },
  { head: 'Source Bin', cell: (t) => t.from },
  { head: 'Dest. Bin', cell: (t) => t.to },
  { head: 'Exception', cell: (t) => t.exception },
  { head: 'Status', cell: (t) => <StatusBadge value={t.open ? 'Not Started' : 'Completed'} /> },
];

interface NodeProps {
  g: Game;
  find: (text: string) => boolean;
  chosen: string;
  choose: (ids: Array<string>) => void;
}

function Orders({ g, find, chosen, choose }: NodeProps) {
  const rows = [...new Set(g.tasks.map((t) => t.order))].filter((o) => find(o)).toReversed();
  const order = rows.includes(chosen) ? chosen : (rows.at(0) ?? '');

  return (
    <>
      <Grid label="Warehouse orders" rows={rows} id={(o) => o} selected={[order]} onSelect={choose} empty="No warehouse orders" columns={[
        { head: 'Warehouse Order', cell: (o) => <span className="tabular">{o}</span> },
        { head: 'Tasks', right: true, cell: (o) => g.tasks.filter((t) => t.order === o).length },
        { head: 'Open', right: true, cell: (o) => g.tasks.filter((t) => t.order === o && t.open).length },
      ]} />
      <h3 className="mb-2 mt-4 text-[14px] font-semibold">Warehouse Tasks of {order || 'the order'}</h3>
      <Grid label="Warehouse tasks of the order" rows={g.tasks.filter((t) => t.order === order)} id={(t) => t.id} columns={TASKS} empty="No tasks" />
    </>
  );
}

function Bins({ g, find, chosen, choose }: NodeProps) {
  const rows = BINS.filter((b) => find(`${b.id} ${AREAS[b.area].name}`));
  const bin = rows.some((b) => b.id === chosen) ? chosen : (rows.at(0)?.id ?? '');
  const used = (id: string) => g.stock.filter((q) => q.bin === id).length;

  return (
    <>
      <Grid label="Storage bins" rows={rows} id={(b) => b.id} selected={[bin]} onSelect={choose} empty="No bins found" columns={[
        { head: 'Storage Bin', cell: (b) => <strong>{b.id}</strong> },
        { head: 'Storage Type', cell: (b) => `${b.area} ${AREAS[b.area].name}` },
        { head: 'Quants', right: true, cell: (b) => used(b.id) },
        { head: 'Empty', cell: (b) => (used(b.id) === 0 ? 'X' : '') },
      ]} />
      <h3 className="mb-2 mt-4 text-[14px] font-semibold">Stock in {bin}</h3>
      <Grid label="Stock in the bin" rows={g.stock.filter((q) => q.bin === bin)} id={(q) => String(q.id)} columns={STOCK_COLUMNS} empty="The system shows no stock in this bin" />
    </>
  );
}

function Node({ name, ...props }: NodeProps & { name: string }) {
  const { g, find } = props;

  switch (name) {
    case 'Inbound Delivery': {
      return (
        <Grid label={name} rows={g.deliveries.filter((d) => find(`${d.id} ${d.po} ${d.vendor} ${d.tu}`))} id={(d) => d.id} empty="No inbound deliveries" columns={[
          { head: 'Inbound Delivery', cell: (d) => <span className="tabular">{d.id}</span> },
          { head: 'Purchase Order', cell: (d) => <span className="tabular">{d.po}</span> },
          { head: 'Ship-From Party', cell: (d) => d.vendor },
          { head: 'Unloading', cell: (d) => <StatusBadge value={deliveryStatus(g, d).unloading} /> },
          { head: 'Goods Receipt', cell: (d) => <StatusBadge value={deliveryStatus(g, d).receipt} /> },
          { head: 'Putaway', cell: (d) => <StatusBadge value={deliveryStatus(g, d).putaway} /> },
          { head: 'Completion', cell: (d) => <StatusBadge value={deliveryStatus(g, d).completion} /> },
        ]} />
      );
    }

    case 'Outbound Delivery Order': {
      return <Grid label={name} rows={g.orders.filter((o) => find(`${o.id} ${o.customer} ${o.city} ${o.tu}`)).toReversed()} id={(o) => o.id} empty="No orders yet" columns={orderColumns(g)} />;
    }

    case 'Wave': {
      return (
        <Grid label={name} rows={g.waves.filter((w) => find(w.id)).toReversed()} id={(w) => w.id} empty="No waves yet" columns={[
          { head: 'Wave', cell: (w) => <span className="tabular">{w.id}</span> },
          { head: 'Orders', cell: (w) => w.orders.join(', ') },
          { head: 'Status', cell: (w) => <StatusBadge value={w.released ? 'Released' : 'Planned'} /> },
        ]} />
      );
    }

    case 'Count Overview': {
      return (
        <Grid label={name} rows={g.counts.filter((c) => find(`${c.id} ${c.bin} ${c.product}`)).toReversed()} id={(c) => c.id} empty="No physical inventory documents yet" columns={[
          { head: 'Document', cell: (c) => <span className="tabular">{c.id}</span> },
          { head: 'Procedure', cell: (c) => c.procedure },
          { head: 'Storage Bin', cell: (c) => c.bin },
          { head: 'Status', cell: (c) => <StatusBadge value={c.status} /> },
        ]} />
      );
    }

    case 'Transportation Unit': {
      return (
        <Grid label={name} rows={g.trailers.filter((t) => find(`${t.id} ${t.carrier}`))} id={(t) => t.id} empty="No transportation units" columns={[
          { head: 'Transportation Unit', cell: (t) => t.id },
          { head: 'Carrier', cell: (t) => t.carrier },
          { head: 'Status', cell: (t) => <StatusBadge value={t.status} /> },
          { head: 'Planned Arrival', cell: (t) => clock(t.eta) },
          { head: 'Must Leave By', cell: (t) => (t.cutoff === null ? '' : clock(t.cutoff)) },
          { head: 'Door', cell: (t) => t.door },
        ]} />
      );
    }

    case 'Warehouse Order': {
      return <Orders {...props} />;
    }

    case 'Warehouse Task': {
      return <Grid label={name} rows={g.tasks.filter((t) => find(`${t.id} ${t.order} ${t.hu} ${t.product} ${t.to}`)).toReversed()} id={(t) => t.id} columns={TASKS} empty="No warehouse tasks" />;
    }

    case 'Storage Bin': {
      return <Bins {...props} />;
    }

    case 'Warehouse Attributes': {
      return (
        <Grid label={name} rows={PRODUCTS.filter((p) => find(`${p.id} ${p.name}`))} id={(p) => p.id} empty="No products" columns={[
          { head: 'Product', cell: (p) => p.id },
          { head: 'Description', cell: (p) => p.name },
          { head: 'Storage Type', cell: (p) => `${p.area} ${AREAS[p.area].name}` },
          { head: 'Fixed Bin', cell: (p) => fixedBin(p.id) ?? '' },
          { head: 'Full Pallet', right: true, cell: (p) => `${p.pallet} CS` },
          { head: 'Layer', right: true, cell: (p) => `${p.layer} CS` },
          { head: 'Price per Case', right: true, cell: (p) => `$${p.price}.00` },
        ]} />
      );
    }

    default: {
      const rows = g.stock.filter((q) => find(`${q.bin} ${q.hu} ${q.product} ${product(q.product).name} ${q.batch}`)).toSorted((a, b) => a.bin.localeCompare(b.bin));

      return <Grid label={name} rows={rows} id={(q) => String(q.id)} columns={STOCK_COLUMNS} empty="No stock found" />;
    }
  }
}

/** /SCWM/MON */
export function MonitorScreen() {
  const { g } = useGame();
  const [name, setName] = useState('Physical Stock');
  const [text, setText] = useState('');
  const [chosen, setChosen] = useState('');

  return (
    <Transaction title="Warehouse Management Monitor" code="/SCWM/MON">
      <div className="grid md:grid-cols-[220px_1fr]">
        <nav aria-label="Monitor nodes" className="border-b border-line p-3 md:border-b-0 md:border-r">
          {TREE.map((t) => (
            <div key={t.branch} className="mb-3">
              <div className="mb-1 px-2 text-[12px] font-semibold text-muted">{t.branch}</div>
              {t.nodes.map((node) => (
                <button key={node} type="button" aria-current={node === name} onClick={() => setName(node)} className={cx('block w-full rounded px-2 py-1.5 text-left text-[14px]', node === name ? 'bg-brand-soft font-semibold text-brand-ink' : 'text-ink-2 hover:bg-subtle')}>
                  {node}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <Panel title={name} right={<Input aria-label="Filter" placeholder="Filter" value={text} onChange={(e) => setText(e.target.value)} className="w-44" />}>
          <Node name={name} g={g} find={(row) => row.toLowerCase().includes(text.trim().toLowerCase())} chosen={chosen} choose={([id]) => setChosen(id)} />
        </Panel>
      </div>
    </Transaction>
  );
}
