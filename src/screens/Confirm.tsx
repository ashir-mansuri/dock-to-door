import { useState } from 'react';
import { AREAS, areaOf } from '../data/warehouse.ts';
import { fieldNote } from '../engine/core.ts';
import type { Confirmation, ExceptionCode, Game, Task } from '../engine/types.ts';
import { Button, Grid, Input, Panel, Select, Transaction, usDate } from '../ui.tsx';
import type { Column } from '../ui.tsx';
import { useGame } from '../useGame.ts';

const EXCEPTIONS: Array<{ code: ExceptionCode; text: string; processes: Array<Task['process']> }> = [
  { code: '', text: 'None', processes: ['1010', '2010', '3010'] },
  { code: 'CHBD', text: 'Change Destination Bin', processes: ['1010'] },
  { code: 'DIFD', text: 'Difference as Charges for Inbound Delivery', processes: ['1010'] },
  { code: 'DIFW', text: 'Difference as Charges for Warehouse', processes: ['1010'] },
  { code: 'BIDP', text: 'Bin Denial (Quantity Zero or Partial)', processes: ['2010', '3010'] },
  { code: 'BIDF', text: 'Bin Denial (Full)', processes: ['2010', '3010'] },
  { code: 'CHBA', text: 'Change Batch', processes: ['2010'] },
];

export const codesFor = (process: Task['process'] | undefined) => EXCEPTIONS.filter((x) => process && x.processes.includes(process));
export const codeOf = (text: string): ExceptionCode => EXCEPTIONS.find((x) => x.code === text)?.code ?? '';

function note(g: Game, t: Task): string {
  const real = fieldNote(g, t);
  const words: Array<string> = [];

  if (t.process !== '1010') {
    if (!real.reach) {
      return `The aisle at ${t.from} is taped off. I can't reach it. Took nothing.`;
    }

    words.push(real.qty < t.qty ? `Only ${real.qty} in ${t.from}. Took ${real.qty}.` : 'OK.');

    if (t.expires) {
      words.push(`Date on the box: ${usDate(t.expires)}.`);
    }

    return words.join(' ');
  }

  if (real.bin === '') {
    words.push(`${t.to} is taken and I can't find a free bin. Pallet is still on my forks.`);
  } else if (real.bin !== t.to) {
    words.push(`${t.to} already had a pallet in it. Used ${real.bin}.`);
  }

  if (real.broken > 0) {
    words.push(`${real.broken} cases slid off and broke. Put ${real.qty} away.`);
  } else if (real.qty < t.qty) {
    words.push(`Only ${real.qty} on the pallet when I picked it up.`);
  }

  return words.join(' ') || 'OK';
}

const BATCH: Array<Column<Task>> = [
  { head: 'Batch', cell: (t) => t.batch },
  { head: 'SLED/BBD', cell: (t) => usDate(t.expires) },
];

const ACTIVITY: Record<Task['process'], string> = { 1010: '1010 Putaway', 2010: '2010 Stock Removal', 3010: '3010 Replenishment', 9999: '9999 Supervisor' };

function activityArea(t: Task | undefined): string {
  const area = areaOf(t?.process === '1010' ? t.to : (t?.from ?? ''));

  return area ? `${area} ${AREAS[area].name}` : '';
}

/** /SCWM/TO_CONF */
export function ConfirmScreen() {
  const { g, send } = useGame();
  const open = g.tasks.filter((t) => t.open);
  const orders = [...new Set(open.map((t) => t.order))];
  const [chosen, setChosen] = useState('');
  const [marked, setMarked] = useState<Array<string>>([]);
  const [typed, setTyped] = useState<Record<string, Partial<Confirmation>>>({});
  const order = orders.includes(chosen) ? chosen : (orders.at(0) ?? '');
  const tasks = open.filter((t) => t.order === order);
  const first = (o: string) => open.find((t) => t.order === o);

  const putaway = tasks.at(0)?.process === '1010';
  const entry = (t: Task): Confirmation => ({ task: t.id, bin: putaway ? t.to : t.from, qty: t.qty, exception: '', ...typed[t.id] });
  const change = (id: string, patch: Partial<Confirmation>) => setTyped({ ...typed, [id]: { ...typed[id], ...patch } });

  return (
    <Transaction
      title="Confirm Warehouse Task"
      code="/SCWM/TO_CONF"
      tools={
        <Button
          primary
          onClick={() => {
            const done = send({ type: 'confirm', scanned: false, rows: tasks.filter((t) => marked.includes(t.id)).map((t) => entry(t)) });

            if (done && done.kind !== 'E') {
              setMarked([]);
            }
          }}
        >
          Confirm + Save
        </Button>
      }
    >
      <Panel title="Warehouse Orders">
        <Grid
          label="Warehouse orders"
          rows={orders}
          id={(o) => o}
          selected={[order]}
          onSelect={([id]) => {
            setChosen(id);
            setMarked([]);
          }}
          empty="No open warehouse orders"
          columns={[
            { head: 'Warehouse Order', cell: (o) => <span className="tabular">{o}</span> },
            { head: 'Open Tasks', right: true, cell: (o) => open.filter((t) => t.order === o).length },
            { head: 'Activity', cell: (o) => ACTIVITY[first(o)?.process ?? '9999'] },
            { head: 'Storage Type', cell: (o) => activityArea(first(o)) },
          ]}
        />
      </Panel>
      {tasks.length > 0 && (
        <>
          <Panel title="Warehouse Tasks">
            <Grid
              label="Tasks to confirm"
              rows={tasks}
              id={(t) => t.id}
              selected={marked}
              onSelect={setMarked}
              many
              empty=""
              columns={[
                { head: 'Warehouse Task', cell: (t) => <span className="tabular">{t.id}</span> },
                { head: 'Source HU', cell: (t) => <span className="tabular">{t.hu}</span> },
                { head: 'Product', cell: (t) => t.product },
                { head: 'Target Qty', right: true, cell: (t) => `${t.qty} CS` },
                { head: 'Actual Qty', cell: (t) => <Input type="number" min={0} max={t.qty} aria-label={`Actual quantity for ${t.id}`} value={entry(t).qty} onChange={(e) => change(t.id, { qty: Number(e.target.value) })} className="w-20" /> },
                ...(putaway ? [] : BATCH),
                { head: putaway ? 'Dest. Bin' : 'Source Bin', cell: (t) => <Input aria-label={`${putaway ? 'Destination' : 'Source'} bin for ${t.id}`} value={entry(t).bin} onChange={(e) => change(t.id, { bin: e.target.value.trim().toUpperCase() })} className="w-24" /> },
                {
                  head: 'Exception Code',
                  cell: (t) => (
                    <Select aria-label={`Exception code for ${t.id}`} value={entry(t).exception} onChange={(e) => change(t.id, { exception: codeOf(e.target.value) })} className="w-52">
                      {codesFor(t.process).map((x) => (
                        <option key={x.code} value={x.code}>{`${x.code} ${x.text}`.trim()}</option>
                      ))}
                    </Select>
                  ),
                },
              ]}
            />
          </Panel>
          <Panel title="Paper list returned by Tasha">
            <ul className="divide-y divide-line rounded-lg border border-line bg-[#fffdf2]">
              {tasks.map((t) => (
                <li key={t.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 px-3 py-2 text-[13px]">
                  <span className="tabular text-muted">{putaway ? `${t.hu}: ${t.qty} CS to ${t.to}` : `${t.id}: ${t.qty} CS ${t.product} from ${t.from}`}</span>
                  <span className="font-semibold text-ink">{note(g, t)}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </>
      )}
    </Transaction>
  );
}
