import { useState } from 'react';
import { AREAS, areaOf, BINS, product, PRODUCTS } from '../data/warehouse.ts';
import { dollars, inBin, sum } from '../engine/core.ts';
import { CAUSES, dueBins, netValue, POSTING_LIMIT } from '../engine/counting.ts';
import type { Cause, Count, Difference, Game } from '../engine/types.ts';
import { PalletPicture } from '../floor.tsx';
import { Button, cx, Grid, Input, Panel, Select, StatusBadge, Transaction, usDate } from '../ui.tsx';
import type { Column } from '../ui.tsx';
import { useGame } from '../useGame.ts';

const typeOf = (bin: string) => {
  const area = areaOf(bin);

  return area ? `${area} ${AREAS[area].name}` : '';
};

const blockOf = (g: Game, bin: string) => [g.blocked.includes(bin) && 'Putaway', g.noPick.includes(bin) && 'Stock removal'].filter(Boolean).join(', ');

/** /SCWM/PI_CC_CREATE for the bins that are due, /SCWM/PI_CREATE for any bin */
export function CreateCountsScreen({ due }: { due: boolean }) {
  const { g, send } = useGame();
  const [chosen, setChosen] = useState<Array<string>>([]);
  const [text, setText] = useState('');
  const [blocked, setBlocked] = useState(false);
  const procedure = due ? 'Cycle Counting' : 'Ad Hoc';
  const open = new Set(g.counts.flatMap((c) => (c.status === 'Posted' ? [] : [c.bin])));
  const bins = BINS.filter((b) => !open.has(b.id) && b.id.includes(text.trim().toUpperCase()) && (!blocked || blockOf(g, b.id) !== ''));

  return (
    <Transaction
      title={due ? 'Create Cycle Counting Documents' : 'Create Physical Inventory Document'}
      code={due ? '/SCWM/PI_CC_CREATE' : '/SCWM/PI_CREATE'}
      tools={
        <>
          <Button
            primary
            onClick={() => {
              if (send({ type: 'createCounts', bins: chosen, procedure })?.kind === 'S') {
                setChosen([]);
              }
            }}
          >
            Create + Save
          </Button>
          <span className="text-[13px] text-muted">Procedure: {procedure}</span>
        </>
      }
    >
      {due ? (
        <Panel title="Bins Due for a Count">
          <Grid
            label="Bins due"
            rows={dueBins(g)}
            id={(r) => r.bin}
            selected={chosen}
            onSelect={setChosen}
            many
            empty="No bin is due for a count"
            columns={[
              { head: 'Storage Bin', cell: (r) => <strong>{r.bin}</strong> },
              { head: 'Storage Type', cell: (r) => typeOf(r.bin) },
              { head: 'Product', cell: (r) => r.product },
              { head: 'Class', cell: (r) => product(r.product).abc },
              { head: 'Last Count', cell: (r) => usDate(r.last) },
              { head: 'Reason', cell: (r) => (r.denied ? 'Bin denial during picking' : 'Interval is over') },
            ]}
          />
        </Panel>
      ) : (
        <Panel
          title="Storage Bins"
          right={
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1.5 text-[13px]"><input type="checkbox" checked={blocked} onChange={(e) => setBlocked(e.target.checked)} className="h-4 w-4 accent-brand" />Only blocked bins</label>
              <Input aria-label="Filter bins" placeholder="Filter" value={text} onChange={(e) => setText(e.target.value)} className="w-32" />
            </div>
          }
        >
          <Grid
            label="Storage bins"
            rows={bins}
            id={(b) => b.id}
            selected={chosen}
            onSelect={setChosen}
            many
            empty="No bins found"
            columns={[
              { head: 'Storage Bin', cell: (b) => <strong>{b.id}</strong> },
              { head: 'Storage Type', cell: (b) => typeOf(b.id) },
              { head: 'Product in the System', cell: (b) => inBin(g, b.id).at(0)?.product ?? 'Empty' },
              { head: 'Block', cell: (b) => blockOf(g, b.id) },
              { head: 'Last Count', cell: (b) => usDate(g.counted[b.id] ?? '') },
            ]}
          />
        </Panel>
      )}
    </Transaction>
  );
}

/** /SCWM/PI_COUNT: the bin as it looks, without the system quantity */
export function CountScreen() {
  const { g, send } = useGame();
  const [typed, setTyped] = useState<Record<string, { product?: string; qty?: string }>>({});
  const open = g.counts.filter((c) => c.status === 'Active' || c.status === 'Recount');
  const change = (id: string, patch: { product?: string; qty?: string }) => setTyped({ ...typed, [id]: { ...typed[id], ...patch } });

  const save = () => {
    const rows = open.flatMap((c) => {
      const { product: id = c.product, qty = '' } = typed[c.id] ?? {};

      return qty === '' ? [] : [{ count: c.id, product: id, qty: Number(qty) }];
    });

    const done = send({ type: 'count', rows });

    if (done && done.kind !== 'E') {
      setTyped({});
    }
  };

  return (
    <Transaction title="Count Physical Inventory" code="/SCWM/PI_COUNT" tools={<><Button primary onClick={save}>Save Counts</Button><span className="text-[13px] text-muted">Saves every bin with a quantity. The system quantity stays hidden.</span></>}>
      <Panel title="Bins to Count">
        {open.length === 0 && <p className="rounded-lg border border-line px-4 py-6 text-center text-[14px] text-muted">No open documents. Create them with /SCWM/PI_CC_CREATE</p>}
        <ul className="grid gap-3 xl:grid-cols-2">
          {open.map((c) => {
            const there = g.floor.filter((f) => f.bin === c.bin);

            return (
              <li key={c.id} className="rounded-lg border border-line p-3">
                <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-[15px] font-semibold">{c.bin} <span className="text-[13px] font-normal text-muted">{typeOf(c.bin)}</span></h3>
                  <span className="tabular text-[12px] text-muted">Document {c.id}</span>
                </div>
                {c.status === 'Recount' && <p className="mb-2 rounded bg-warn-soft px-2 py-1 text-[13px] font-semibold text-warn">Outside the tolerance: count again</p>}
                {there.length === 0 ? (
                  <p className="text-[14px] text-ink-2">The bin is empty.</p>
                ) : (
                  <>
                    <p className="mb-2 text-[13px] text-ink-2">Printed on the cases: <strong className="text-ink">{there[0].product} {product(there[0].product).name}</strong>, {product(there[0].product).units} per case</p>
                    <div className="flex flex-wrap items-end gap-4">
                      {there.map((f) => <PalletPicture key={`${f.hu}-${f.product}`} qty={f.qty} layer={product(f.product).layer} />)}
                    </div>
                  </>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <Select aria-label={`Product in ${c.bin}`} value={typed[c.id]?.product ?? c.product} onChange={(e) => change(c.id, { product: e.target.value })} className="flex-1 basis-40">
                    <option value="">No product</option>
                    {PRODUCTS.map((p) => (
                      <option key={p.id} value={p.id}>{p.id} {p.name}</option>
                    ))}
                  </Select>
                  <Input aria-label={`Counted cases in ${c.bin}`} type="number" min={0} placeholder="Cases" value={typed[c.id]?.qty ?? ''} onChange={(e) => change(c.id, { qty: e.target.value })} className="w-24" />
                </div>
              </li>
            );
          })}
        </ul>
      </Panel>
    </Transaction>
  );
}

const foundText = (c: Count) => (c.found && c.found.qty > 0 && c.found.product !== c.product ? `${c.found.qty} CS ${c.found.product}` : `${c.found?.qty ?? 0} CS`);

const RESULT: Array<Column<Count>> = [
  { head: 'Document', cell: (c) => <span className="tabular">{c.id}</span> },
  { head: 'Storage Bin', cell: (c) => <strong>{c.bin}</strong> },
  { head: 'Product', cell: (c) => c.product || 'Empty' },
  { head: 'Book Quantity', right: true, cell: (c) => `${c.book} CS` },
  { head: 'First Count', right: true, cell: (c) => (c.first === null ? '' : `${c.first} CS`) },
  { head: 'Counted Quantity', right: true, cell: (c) => foundText(c) },
  { head: 'Difference', right: true, cell: (c) => <span className={cx(c.found?.qty !== c.book && 'font-semibold text-bad')}>{(c.found?.qty ?? 0) - c.book} CS</span> },
  { head: 'Status', cell: (c) => <StatusBadge value={c.status} /> },
];

/** /SCWM/PI_PROCESS */
export function PostCountsScreen() {
  const { g, send } = useGame();
  const [chosen, setChosen] = useState<Array<string>>([]);
  const waiting = g.counts.filter((c) => c.status === 'Active' || c.status === 'Recount').length;

  return (
    <Transaction
      title="Process Physical Inventory"
      code="/SCWM/PI_PROCESS"
      tools={
        <Button
          primary
          onClick={() => {
            if (send({ type: 'postCounts', counts: chosen })?.kind === 'S') {
              setChosen([]);
            }
          }}
        >
          Post
        </Button>
      }
    >
      <Panel title="Counted Documents">
        {waiting > 0 && <p className="mb-2 text-[13px] text-muted">{waiting} more {waiting === 1 ? 'document waits' : 'documents wait'} for a count in /SCWM/PI_COUNT.</p>}
        <Grid label="Counted documents" rows={g.counts.filter((c) => c.status === 'Counted')} id={(c) => c.id} selected={chosen} onSelect={setChosen} many empty="No counted documents" columns={RESULT} />
      </Panel>
      <Panel title="Posted Documents">
        <Grid label="Posted documents" rows={g.counts.filter((c) => c.status === 'Posted').toReversed()} id={(c) => c.id} empty="No posted documents" columns={RESULT} />
      </Panel>
    </Transaction>
  );
}

/** What was posted for a bin: the other shift's notes, then this week's tasks */
function postings(g: Game, bin: string): Array<string> {
  const tasks = g.tasks.filter((t) => !t.open && (t.from === bin || t.to === bin)).slice(-5);

  return [...(g.trail[bin] ?? []), ...tasks.map((t) => `Warehouse task ${t.id}, process type ${t.process}: ${t.actual} of ${t.qty} CS ${t.product} from ${t.from} to ${t.to}${t.exception ? `, ${t.exception}` : ''}`)];
}

function Gap({ d, value, onChange }: { d: Difference; value: Cause | ''; onChange: (cause: Cause) => void }) {
  const { g } = useGame();
  const c = g.counts.findLast((x) => x.bin === d.bin && x.status === 'Posted');
  const lines = postings(g, d.bin);

  return (
    <li className="p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[14px]">
          <strong>{d.bin}</strong>: <strong className="text-bad">{d.qty > 0 ? '+' : ''}{d.qty} CS</strong>
          {c && !d.cause && <span className="text-ink-2">. The system had {c.book} CS{c.product ? ` ${c.product}` : ''}, you counted {foundText(c)}</span>}
        </p>
        <Select aria-label={`Cause for ${d.bin}`} value={d.cause || value} disabled={d.cause !== ''} onChange={(e) => {
          const cause = CAUSES.find((x) => x.id === e.target.value);

          if (cause) {
            onChange(cause.id);
          }
        }} className="w-64">
          <option value="">Choose a cause</option>
          {CAUSES.map((x) => (
            <option key={x.id} value={x.id}>{x.text}</option>
          ))}
        </Select>
      </div>
      <ul className="mt-1.5 space-y-0.5 text-[13px] text-ink-2">
        {lines.length === 0 && <li>No postings this week.</li>}
        {lines.map((line, i) => <li key={`${i}-${line}`} className="tabular">{line}</li>)}
      </ul>
    </li>
  );
}

/** /SCWM/DIFF_ANALYZER */
export function AnalyzerScreen() {
  const { g, send } = useGame();
  const [chosen, setChosen] = useState('');
  const [causes, setCauses] = useState<Record<string, Cause>>({});
  const [reason, setReason] = useState('');
  const open = g.differences.filter((d) => !d.posted);
  const ids = [...new Set(open.map((d) => d.product))];
  const id = ids.includes(chosen) ? chosen : ids.at(0);
  const above = id !== undefined && Math.abs(netValue(g, id)) > POSTING_LIMIT;

  return (
    <Transaction
      title="Difference Analyzer"
      code="/SCWM/DIFF_ANALYZER"
      tools={
        <Button
          primary
          disabled={!id}
          onClick={() => {
            if (id && send({ type: 'postDifferences', product: id, causes, reason })?.kind === 'S') {
              setReason('');
            }
          }}
        >
          Post Differences
        </Button>
      }
    >
      <Panel title="Open Differences by Product">
        <Grid
          label="Open differences"
          rows={ids}
          id={(x) => x}
          selected={id ? [id] : []}
          onSelect={([x]) => {
            setChosen(x);
            setReason('');
          }}
          empty="No open differences"
          columns={[
            { head: 'Product', cell: (x) => x },
            { head: 'Description', cell: (x) => product(x).name },
            { head: 'Bins', cell: (x) => open.filter((d) => d.product === x).map((d) => d.bin).join(', ') },
            { head: 'Net Difference', right: true, cell: (x) => `${sum(open.filter((d) => d.product === x), (d) => d.qty)} CS` },
            { head: 'Units per Case', right: true, cell: (x) => product(x).units },
            { head: 'Price per Case', right: true, cell: (x) => dollars(product(x).price) },
            { head: 'Net Value', right: true, cell: (x) => dollars(netValue(g, x)) },
          ]}
        />
      </Panel>
      {id && (
        <Panel title={`Why is ${id} different?`}>
          <ul className="divide-y divide-line rounded-lg border border-line">
            {open.filter((d) => d.product === id).map((d) => (
              <Gap key={d.id} d={d} value={causes[d.id] ?? ''} onChange={(cause) => setCauses({ ...causes, [d.id]: cause })} />
            ))}
          </ul>
          {above && (
            <label className="mt-3 block text-[13px] text-ink-2">
              {dollars(netValue(g, id))} is above your limit of {dollars(POSTING_LIMIT)}. Write Dana one sentence:
              <Input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} className="mt-1 w-full" />
            </label>
          )}
        </Panel>
      )}
      <Panel title="Posted Differences">
        <Grid
          label="Posted differences"
          rows={g.differences.filter((d) => d.posted).toReversed()}
          id={(d) => String(d.id)}
          empty="Nothing is posted yet"
          columns={[
            { head: 'Product', cell: (d) => d.product },
            { head: 'Storage Bin', cell: (d) => d.bin },
            { head: 'Difference', right: true, cell: (d) => `${d.qty} CS` },
            { head: 'Cause', cell: (d) => CAUSES.find((x) => x.id === d.cause)?.text ?? '' },
          ]}
        />
      </Panel>
    </Transaction>
  );
}
