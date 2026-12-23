import { useState } from 'react';
import type { ReactNode } from 'react';
import { AREAS, product, WAREHOUSE } from '../data/warehouse.ts';
import { fieldNote } from '../engine/core.ts';
import type { ExceptionCode, Game, Task } from '../engine/types.ts';
import { BinMap, PalletPicture } from '../floor.tsx';
import { cx, Transaction, usDate } from '../ui.tsx';
import { useGame } from '../useGame.ts';
import { codeOf, codesFor } from './Confirm.tsx';

type Menu = 'main' | 'inbound' | 'putaway' | 'outbound' | 'picking';

type Work = 'hu' | 'wo';

type Step = Menu | Work | 'logon';

// The numbers follow SAP's standard RF menu. Only the branches this week needs lead anywhere.
const MENUS: Record<Menu, { title: string; items: Array<{ no: string; text: string; to?: Step }>; back: Step }> = {
  main: {
    title: 'Main Menu',
    back: 'logon',
    items: [
      { no: '01', text: 'System-Guided' },
      { no: '02', text: 'Manual Selection' },
      { no: '03', text: 'Inbound Processes', to: 'inbound' },
      { no: '04', text: 'Outbound Processes', to: 'outbound' },
      { no: '05', text: 'Internal Processes' },
    ],
  },
  inbound: { title: 'Inbound Processes', back: 'main', items: [{ no: '03', text: 'Putaway', to: 'putaway' }] },
  putaway: { title: 'Putaway', back: 'inbound', items: [{ no: '01', text: 'Putaway by HU', to: 'hu' }] },
  outbound: { title: 'Outbound Processes', back: 'main', items: [{ no: '01', text: 'Picking', to: 'picking' }] },
  picking: { title: 'Picking', back: 'outbound', items: [{ no: '04', text: 'Picking by WO', to: 'wo' }] },
};

const WORK: Record<Work, { title: string; field: string; back: Menu; path: string }> = {
  hu: { title: 'Putaway by HU', field: 'HU', back: 'putaway', path: '03, 03, 01' },
  wo: { title: 'Picking by WO', field: 'WO', back: 'picking', path: '04, 01, 04' },
};

const FIELD = 'h-8 w-full rounded border border-[#6a7f94] bg-white px-2 text-[14px] text-ink focus:outline-none focus:ring-2 focus:ring-brand';
const KEY = 'h-9 flex-1 rounded border border-[#6a7f94] bg-[#354a5f] text-[13px] font-semibold text-white hover:bg-[#47617a]';

const isPutaway = (t: Task) => t.process === '1010';

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[4.75rem_1fr] items-center gap-2 text-[13px]">
      <span className="text-ink-2">{label}</span>
      <span className="tabular font-semibold">{children}</span>
    </div>
  );
}

interface FloorProps {
  g: Game;
  task: Task;
  bin: string;
  onScan: (bin: string) => void;
}

/** The pallet on the forks and the bins it can go to */
function PutawayFloor({ g, task, bin, onScan }: FloorProps) {
  const { area, layer, name } = product(task.product);
  const { qty, broken } = fieldNote(g, task);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <PalletPicture qty={qty} layer={layer} />
        <div className="max-w-xs text-[13px] text-ink-2">
          <strong className="text-ink">{name}</strong>
          <br />
          Label: {task.qty} CS
          {broken > 0 && <span className="mt-1 block font-semibold text-warn">{broken} cases just slid off the forks and broke. This is what is left.</span>}
        </div>
      </div>
      <div>
        <p className="mb-2 text-[13px] text-muted">
          {AREAS[area].name}: {AREAS[area].hint}. Click a bin to scan its label. Brown bins are taken. The orange ring is the bin in the task.
        </p>
        <BinMap g={g} area={area} productId={task.product} target={task.to} value={bin} onScan={onScan} />
      </div>
    </div>
  );
}

/** The bin to pick from. Goods with a date also show the other lots, because the student may need another one. */
function PickFloor({ g, task, bin, onScan }: FloorProps) {
  const { layer, name } = product(task.product);
  const others = task.batch ? g.stock.filter((q) => q.product === task.product && q.type === 'F2' && q.bin !== task.from).map((q) => q.bin) : [];

  return (
    <div>
      <p className="mb-2 text-[13px] text-muted">{name}. Click the bin to scan its label, and count what is there.</p>
      <ul className="flex flex-wrap gap-3">
        {[task.from, ...new Set(others)].map((id) => {
          const there = g.floor.filter((f) => f.bin === id && f.product === task.product);
          const lot = g.stock.find((q) => q.bin === id && q.product === task.product);
          const reach = id !== g.unreachable;

          return (
            <li key={id}>
              <button type="button" disabled={!reach} aria-pressed={id === bin} aria-label={`Scan bin ${id}`} onClick={() => onScan(id)} className={cx('rounded-lg border p-3 text-left', id === bin ? 'border-brand bg-brand-soft' : 'border-line-strong bg-surface enabled:hover:bg-subtle', id === task.from && 'ring-2 ring-dock ring-offset-1')}>
                <strong className="block text-[15px]">{id}</strong>
                {lot?.batch && <span className="tabular mb-2 block text-[12px] text-ink-2">Lot {lot.batch}, use by {usDate(lot.expires)}</span>}
                {!reach && <span className="block max-w-56 text-[13px] font-semibold text-warn">The aisle is taped off. Tasha can&apos;t reach this bin.</span>}
                {reach && there.length === 0 && <span className="block text-[13px] text-ink-2">The bin is empty.</span>}
                {reach && there.map((f) => <PalletPicture key={f.hu || f.bin} qty={f.qty} layer={layer} />)}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** /SCWM/RFUI: the handheld on the left, what the operator sees on the right */
export function ScannerScreen() {
  const { g, send } = useGame();
  const [step, setStep] = useState<Step>('logon');
  const [typed, setTyped] = useState('');
  /** The scanned handling unit or warehouse order */
  const [scanned, setScanned] = useState('');
  const [bin, setBin] = useState('');
  const [qty, setQty] = useState('');
  const [exception, setException] = useState<ExceptionCode>('');
  const [note, setNote] = useState('');
  const open = g.tasks.filter((t) => t.open);
  const work = step === 'hu' || step === 'wo' ? step : null;
  const menu = step === 'logon' || step === 'hu' || step === 'wo' ? null : MENUS[step];

  const find = (which: Work, code: string) => open.find((t) => (which === 'hu' ? isPutaway(t) && t.hu === code : !isPutaway(t) && t.order === code));
  const task = work && scanned ? find(work, scanned) : undefined;
  const waiting = open.filter((t) => isPutaway(t) === (work === 'hu'));

  const clear = () => {
    setTyped('');
    setBin('');
    setQty('');
    setException('');
  };

  const go = (next: Step) => {
    setStep(next);
    setScanned('');
    setNote('');
    clear();
  };

  const scan = (which: Work, code: string) => {
    const found = find(which, code.trim());
    clear();
    setScanned(found ? code.trim() : '');
    setNote(found ? '' : `No open warehouse task for ${WORK[which].field} ${code || '(blank)'}`);
  };

  const enter = () => {
    if (step === 'logon') {
      go('main');
    } else if (menu) {
      const item = menu.items.find((i) => Number(i.no) === Number(typed));

      if (item?.to) {
        go(item.to);
      } else {
        setNote(item ? `${item.text} is not needed this week` : 'Choose a menu number');
        setTyped('');
      }
    } else if (work && !task) {
      scan(work, typed);
    } else if (task && (!bin || qty === '') && exception !== 'BIDF') {
      setNote(bin ? 'Enter the quantity you counted' : 'Scan the bin');
    } else if (task) {
      const answer = send({ type: 'confirm', scanned: true, rows: [{ task: task.id, bin: (bin || task.from).trim().toUpperCase(), qty: Number(qty), exception }] });
      setNote(answer?.text ?? '');

      if (answer && answer.kind !== 'E') {
        clear();
      }
    }
  };

  const Floor = task && isPutaway(task) ? PutawayFloor : PickFloor;

  return (
    <Transaction title="Log On to RF Environment" code="/SCWM/RFUI">
      <div className="grid gap-6 p-4 md:grid-cols-[300px_1fr]">
        <form
          aria-label="Handheld scanner"
          onSubmit={(e) => {
            e.preventDefault();
            enter();
          }}
          className="h-fit rounded-[1.5rem] bg-[#223548] p-3 pb-4 shadow-lift"
        >
          <div className="mb-2 text-center text-[11px] font-semibold tracking-wide text-[#a9b4be]">FL01 · Tasha</div>
          <div className="flex min-h-[21rem] flex-col gap-2 rounded-lg bg-[#eef3f8] p-3 text-ink">
            <strong className="text-[14px]">{work ? WORK[work].title : (menu?.title ?? 'Logon')}</strong>
            {step === 'logon' && (
              <>
                <Row label="Whse No.">{WAREHOUSE}</Row>
                <Row label="Resource">FL01</Row>
                <Row label="Device">HH01</Row>
                <p className="mt-2 text-[13px] text-ink-2">Press Enter to log on.</p>
              </>
            )}
            {menu && (
              <>
                {menu.items.map((i) => (
                  <button key={i.no} type="button" onClick={() => (i.to ? go(i.to) : setNote(`${i.text} is not needed this week`))} className={cx('rounded px-1.5 py-1 text-left text-[14px] hover:bg-white', !i.to && 'text-muted')}>
                    {i.no} {i.text}
                  </button>
                ))}
                <input aria-label="Menu number" inputMode="numeric" value={typed} onChange={(e) => setTyped(e.target.value)} className={cx(FIELD, 'mt-1 w-16')} />
              </>
            )}
            {work && !task && (
              <>
                <label className="text-[13px] text-ink-2">
                  {WORK[work].field}
                  <input aria-label={work === 'hu' ? 'Handling unit' : 'Warehouse order'} inputMode="numeric" value={typed} onChange={(e) => setTyped(e.target.value)} className={FIELD} />
                </label>
                <p className="text-[13px] text-ink-2">{waiting.length} open tasks</p>
              </>
            )}
            {task && (
              <>
                <Row label="WT">{task.id}</Row>
                {task.hu && <Row label="HU">{task.hu}</Row>}
                <Row label="Product">{task.product}</Row>
                <Row label="Target">{task.qty} CS</Row>
                {task.batch && !isPutaway(task) && <Row label="Batch">{task.batch}</Row>}
                <Row label={isPutaway(task) ? 'Dest. bin' : 'Src. bin'}>{isPutaway(task) ? task.to : task.from}</Row>
                <Row label="Scan bin"><input aria-label="Scan bin" value={bin} onChange={(e) => setBin(e.target.value)} className={FIELD} /></Row>
                <Row label="Act. qty"><input aria-label="Actual quantity" type="number" min={0} value={qty} onChange={(e) => setQty(e.target.value)} className={FIELD} /></Row>
                <Row label="Exception">
                  <select aria-label="Exception code" value={exception} onChange={(e) => setException(codeOf(e.target.value))} className={FIELD}>
                    {codesFor(task.process).map((x) => (
                      <option key={x.code} value={x.code}>{x.code || 'None'}</option>
                    ))}
                  </select>
                </Row>
              </>
            )}
            {note && <p role="status" className="mt-auto rounded bg-white px-2 py-1.5 text-[12px] font-semibold text-ink">{note}</p>}
          </div>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => go(work ? (task ? work : WORK[work].back) : (menu?.back ?? 'logon'))} className={KEY}>Back</button>
            <button type="submit" className={cx(KEY, 'bg-brand hover:bg-brand-dark')}>Enter</button>
          </div>
        </form>

        <div>
          <h2 className="mb-2 text-[14px] font-semibold text-ink">On the floor</h2>
          {task ? <Floor g={g} task={task} bin={bin} onScan={setBin} /> : <Waiting tasks={open} work={work} onScan={(which, code) => (step === which ? scan(which, code) : setNote(`Open ${WORK[which].title} first: ${WORK[which].path}`))} />}
        </div>
      </div>
    </Transaction>
  );
}

const TAG = 'rounded-lg border border-line-strong bg-surface px-3 py-2 text-left text-[13px] hover:border-brand-ink hover:bg-subtle';

/** Labels to scan: pallets on the dock, and warehouse orders printed for picking */
function Waiting({ tasks, work, onScan }: { tasks: Array<Task>; work: Work | null; onScan: (which: Work, code: string) => void }) {
  const pallets = work === 'wo' ? [] : tasks.filter((t) => isPutaway(t));
  const orders = work === 'hu' ? [] : [...new Set(tasks.flatMap((t) => (isPutaway(t) ? [] : [t.order])))];

  if (pallets.length + orders.length === 0) {
    return <p className="text-[13px] text-muted">No open warehouse tasks.</p>;
  }

  return (
    <div className="space-y-4">
      {pallets.length > 0 && (
        <div>
          <p className="mb-2 text-[13px] text-muted">Pallets on the dock. Open {WORK.hu.title} on the scanner ({WORK.hu.path}), then scan a pallet.</p>
          <ul className="flex flex-wrap gap-2">
            {pallets.map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => onScan('hu', t.hu)} className={TAG}>
                  <span className="tabular block font-semibold">{t.hu}</span>
                  <span className="text-muted">{product(t.product).name}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {orders.length > 0 && (
        <div>
          <p className="mb-2 text-[13px] text-muted">Warehouse orders for picking and replenishment. Open {WORK.wo.title} on the scanner ({WORK.wo.path}), then scan an order.</p>
          <ul className="flex flex-wrap gap-2">
            {orders.map((order) => {
              const rows = tasks.filter((t) => t.order === order);

              return (
                <li key={order}>
                  <button type="button" onClick={() => onScan('wo', order)} className={TAG}>
                    <span className="tabular block font-semibold">{order}</span>
                    <span className="text-muted">{rows[0].process === '3010' ? 'Replenishment' : 'Picking'}, {rows.length} open</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
