import { useState } from 'react';
import { AREAS, areaOf, BINS, fixedBin, isBin, product, PRODUCTS } from '../data/warehouse.ts';
import type { Quant } from '../engine/types.ts';
import { Button, Grid, Input, Panel, Select, Transaction, usDate } from '../ui.tsx';
import type { Column } from '../ui.tsx';
import { useGame } from '../useGame.ts';

export const STOCK_COLUMNS: Array<Column<Quant>> = [
  { head: 'Storage Bin', cell: (q) => <strong className="whitespace-nowrap">{q.bin}</strong> },
  { head: 'Handling Unit', cell: (q) => <span className="tabular">{q.hu}</span> },
  { head: 'Product', cell: (q) => q.product },
  { head: 'Description', cell: (q) => product(q.product).name },
  { head: 'Quantity', right: true, cell: (q) => `${q.qty} CS` },
  { head: 'Stock Type', cell: (q) => (q.type === 'F1' ? 'F1 In Putaway' : 'F2 Warehouse') },
  { head: 'Batch', cell: (q) => q.batch },
  { head: 'SLED/BBD', cell: (q) => usDate(q.expires) },
  { head: 'GR Date', cell: (q) => usDate(q.received) },
];

/** /SCWM/LS03 */
export function BinScreen() {
  const { g } = useGame();
  const [bin, setBin] = useState('01-01-1');
  const area = areaOf(bin);
  const task = g.tasks.find((t) => t.open && t.to === bin);
  const owner = PRODUCTS.find((p) => fixedBin(p.id) === bin);

  return (
    <Transaction title="Display Storage Bin" code="/SCWM/LS03">
      <Panel
        title="Storage Bin"
        right={
          <>
            <Input aria-label="Storage bin" list="bins" value={bin} onChange={(e) => setBin(e.target.value.trim().toUpperCase())} className="w-32" />
            <datalist id="bins">
              {BINS.map((b) => (
                <option key={b.id} value={b.id} />
              ))}
            </datalist>
          </>
        }
      >
        {isBin(bin) && area ? (
          <dl className="grid max-w-xl grid-cols-[10rem_1fr] gap-y-1.5 text-[14px]">
            <dt className="text-muted">Storage Type</dt>
            <dd>{area} {AREAS[area].name}</dd>
            <dt className="text-muted">Putaway Rule</dt>
            <dd>{AREAS[area].rule}. {AREAS[area].hint}</dd>
            {owner && (
              <>
                <dt className="text-muted">Fixed Bin For</dt>
                <dd>{owner.id} {owner.name}</dd>
              </>
            )}
            <dt className="text-muted">Putaway Block</dt>
            <dd>{g.blocked.includes(bin) ? 'Blocked: an operator found it taken' : 'Not blocked'}</dd>
            <dt className="text-muted">Stock Removal Block</dt>
            <dd>{g.noPick.includes(bin) ? 'Blocked by a bin denial, waiting for a count' : 'Not blocked'}</dd>
            <dt className="text-muted">Reserved By</dt>
            <dd className="tabular">{task ? `Warehouse task ${task.id}` : 'No open task'}</dd>
          </dl>
        ) : (
          <p className="text-[14px] text-muted">Enter a bin such as 01-03-2, 05-01-1, 07-02-1 or B-01.</p>
        )}
      </Panel>
      <Panel title="Stock in the System">
        <Grid label="Stock in bin" rows={g.stock.filter((q) => q.bin === bin)} id={(q) => String(q.id)} columns={STOCK_COLUMNS} empty="The system shows no stock in this bin" />
      </Panel>
    </Transaction>
  );
}

/** /SCWM/ADPROD */
export function MoveScreen() {
  const { g, send } = useGame();
  const [find, setFind] = useState('');
  const [chosen, setChosen] = useState('');
  const [qty, setQty] = useState('');
  const [bin, setBin] = useState('');
  const stock = g.stock.filter((q) => q.type === 'F2' && (!find || q.product === find)).toSorted((a, b) => a.product.localeCompare(b.product) || a.bin.localeCompare(b.bin));

  return (
    <Transaction
      title="Move Product"
      code="/SCWM/ADPROD"
      tools={
        <>
          <Input aria-label="Quantity to move" type="number" min={1} placeholder="Quantity" value={qty} onChange={(e) => setQty(e.target.value)} className="w-28" />
          <Input aria-label="Destination bin" placeholder="Dest. bin" value={bin} onChange={(e) => setBin(e.target.value.trim().toUpperCase())} className="w-28" />
          <Button
            primary
            onClick={() => {
              if (send({ type: 'move', quant: Number(chosen), qty: Number(qty), bin })?.kind === 'S') {
                setChosen('');
                setQty('');
                setBin('');
              }
            }}
          >
            Create + Save
          </Button>
          <span className="text-[13px] text-muted">Process type 9999: confirmed at once</span>
        </>
      }
    >
      <Panel
        title="Stock"
        right={
          <Select aria-label="Product" value={find} onChange={(e) => setFind(e.target.value)}>
            <option value="">All products</option>
            {PRODUCTS.map((p) => (
              <option key={p.id} value={p.id}>{p.id} {p.name}</option>
            ))}
          </Select>
        }
      >
        <Grid
          label="Stock to move"
          rows={stock}
          id={(q) => String(q.id)}
          selected={[chosen]}
          onSelect={([id]) => {
            setChosen(id);
            setQty(String(stock.find((q) => String(q.id) === id)?.qty ?? ''));
          }}
          empty="No stock found"
          columns={[...STOCK_COLUMNS.slice(0, 5), { head: 'Full Pallet', right: true, cell: (q) => `${product(q.product).pallet} CS` }, ...STOCK_COLUMNS.slice(6)]}
        />
      </Panel>
    </Transaction>
  );
}
