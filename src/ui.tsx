// Shared controls in a Horizon style, adapted from Brass to Balance Sheet.
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';
import license from '../LICENSE?raw';
import { WAREHOUSE } from './data/warehouse.ts';

const PATHS = {
  check: 'M5 12.5 10 17 19 7',
  swap: 'M4 8h14m-4-4 4 4-4 4M20 16H6m4-4-4 4 4 4',
  box: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5',
  chart: 'M4 20V4M4 20h16M8 16l4-5 3 3 5-7',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  home: 'M4 11 12 4l8 7M6 9.5V20h12V9.5',
  alert: 'M12 4 2.8 19.5h18.4zM12 10v4.5M12 17.2v.3',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.5v.3',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  arrowRight: 'M5 12h14m-5-5 5 5-5 5',
  dock: 'M4 20V6l8-3 8 3v14M8 20v-9h8v9M8 14h8M8 17h8',
  refill: 'M5 20h14M5 14h14M8 14v-3h8v3M12 3v5m-3-2.5L12 8l3-2.5',
  print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z',
};

export function Icon({ name, size = 18, className }: { name: keyof typeof PATHS; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d={PATHS[name]} />
    </svg>
  );
}

export const cx = (...names: Array<string | false | undefined>) => names.filter(Boolean).join(' ');

export function Button({ primary, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean }) {
  return (
    <button
      type="button"
      className={cx(
        'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-4 text-[14px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40',
        primary ? 'border-brand bg-brand text-white hover:border-brand-dark hover:bg-brand-dark' : 'border-line-strong bg-surface text-brand-ink hover:border-brand-ink hover:bg-subtle',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

type Status = 'Not Started' | 'Partially Completed' | 'Completed' | 'Planned' | 'Active' | 'Recount' | 'Counted' | 'Posted' | 'Released';

/** A document status, coloured by how far it is */
export function StatusBadge({ value }: { value: Status }) {
  const tone = value === 'Completed' || value === 'Posted' ? 'bg-good-soft text-good' : value === 'Recount' ? 'bg-warn-soft text-warn' : value === 'Not Started' || value === 'Planned' ? 'bg-line-soft text-ink-2' : 'bg-brand-soft text-brand-ink';

  return <span className={cx('whitespace-nowrap rounded-[0.25rem] px-1.5 py-px text-[12px] font-semibold', tone)}>{value}</span>;
}

const INPUT = 'h-9 rounded-[0.25rem] border border-line-strong border-b-muted bg-surface px-2.5 text-[14px] text-ink hover:border-brand-ink focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand';

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(INPUT, props.className)} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cx(INPUT, 'pr-7', props.className)} />;
}

/** SAP transaction code chip */
export function TCode({ children }: { children: ReactNode }) {
  return <span className="whitespace-nowrap rounded-[0.25rem] border border-line-strong px-1.5 py-px font-mono text-[12px] font-semibold text-muted">{children}</span>;
}

/** The frame of every transaction: title, toolbar, then list and details */
export function Transaction({ title, code, tools, children }: { title: string; code: string; tools?: ReactNode; children: ReactNode }) {
  return (
    <section className="pop-in overflow-hidden rounded-card bg-surface shadow-card" aria-label={title}>
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-4 py-3">
        <h1 className="text-[17px] font-semibold text-ink">{title}</h1>
        <TCode>{code}</TCode>
        <span className="text-[13px] text-muted">Warehouse No. {WAREHOUSE} (Time Zone CST)</span>
      </header>
      {tools && (
        <div role="toolbar" aria-label="Actions" className="flex flex-wrap items-center gap-2 border-b border-line bg-subtle px-4 py-2.5">
          {tools}
        </div>
      )}
      {children}
    </section>
  );
}

export function Panel({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <div className="border-b border-line px-4 py-3 last:border-b-0">
      <div className="mb-2 flex min-h-7 flex-wrap items-center justify-between gap-2">
        <h2 className="text-[14px] font-semibold text-ink">{title}</h2>
        {right}
      </div>
      {children}
    </div>
  );
}

export interface Column<T> {
  head: string;
  cell: (row: T) => ReactNode;
  right?: boolean;
}

/** SAP-style list with a selection column. `many` lets the user select several rows. */
export function Grid<T>({ label, rows, columns, id, selected, onSelect, many, empty }: {
  label: string;
  rows: Array<T>;
  columns: Array<Column<T>>;
  id: (row: T) => string;
  selected?: Array<string>;
  onSelect?: (ids: Array<string>) => void;
  many?: boolean;
  empty: string;
}) {
  const cell = 'whitespace-nowrap border-b border-line px-3 py-2 align-middle text-[13px]';

  if (rows.length === 0) {
    return <p className="rounded-lg border border-line px-4 py-6 text-center text-[14px] text-muted">{empty}</p>;
  }

  const chosen = selected ?? [];
  const all = rows.every((row) => chosen.includes(id(row)));

  const toggle = (key: string) => {
    if (many) {
      onSelect?.(chosen.includes(key) ? chosen.filter((x) => x !== key) : [...chosen, key]);
    } else {
      onSelect?.([key]);
    }
  };

  return (
    <div className="scroll-x max-h-[26rem] overflow-y-auto rounded-lg border border-line">
      <table className="w-full border-collapse" aria-label={label}>
        <thead className="sticky top-0 z-10 bg-surface">
          <tr>
            {onSelect && (
              <th scope="col" className={cx(cell, 'w-9 border-line-strong')}>
                {many && <input type="checkbox" aria-label={`Select all: ${label}`} checked={all} onChange={() => onSelect(all ? [] : rows.map((row) => id(row)))} className="h-4 w-4 accent-brand" />}
              </th>
            )}
            {columns.map((c) => (
              <th key={c.head} scope="col" className={cx(cell, 'border-line-strong font-semibold', c.right ? 'text-right' : 'text-left')}>
                {c.head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const key = id(row);

            return (
              <tr key={key} className={cx('transition-colors', chosen.includes(key) ? 'bg-brand-soft' : 'hover:bg-subtle')}>
                {onSelect && (
                  <td className={cell}>
                    <input type={many ? 'checkbox' : 'radio'} name={label} aria-label={`Select ${key}`} checked={chosen.includes(key)} onChange={() => toggle(key)} className="h-4 w-4 accent-brand" />
                  </td>
                )}
                {columns.map((c) => (
                  <td key={c.head} className={cx(cell, c.right && 'tabular text-right')}>
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function Tabs({ tabs, value, onChange }: { tabs: Array<string>; value: string; onChange: (tab: string) => void }) {
  return (
    <div role="tablist" className="scroll-x flex gap-1 border-b border-line px-2">
      {tabs.map((tab) => (
        <button
          key={tab}
          type="button"
          role="tab"
          aria-selected={tab === value}
          onClick={() => onChange(tab)}
          className={cx('relative h-10 whitespace-nowrap px-3 text-[14px] transition-colors', tab === value ? 'font-semibold text-brand-ink' : 'text-ink-2 hover:text-brand-ink')}
        >
          {tab}
          {tab === value && <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-t-sm bg-brand-ink" aria-hidden="true" />}
        </button>
      ))}
    </div>
  );
}

export function usDate(iso: string): string {
  const [year, month, day] = iso.split('-');

  return iso ? `${month}/${day}/${year}` : '';
}

export function Mark({ size = 34 }: { size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-lg bg-dock text-white" style={{ width: size, height: size }}>
      <Icon name="dock" size={size * 0.62} />
    </span>
  );
}

/** What the published game contains besides its own code, with the notices those licenses ask for */
const CREDITS = [
  { name: 'React', text: 'Copyright (c) Meta Platforms, Inc. and affiliates. MIT License, same terms as below.' },
  { name: 'Tailwind CSS', text: 'Copyright (c) Tailwind Labs, Inc. MIT License, same terms as below.' },
  { name: 'Inter typeface', text: 'Copyright The Inter Project Authors. SIL Open Font License 1.1. Loaded from Google Fonts.' },
];

export function Legal() {
  return (
    <footer className="mt-8 text-[12px] leading-relaxed text-muted">
      <p>Educational simulation with fictional companies and data. The processes are modelled on SAP EWM. The game is not affiliated with or endorsed by SAP SE.</p>
      <p className="mt-1">Created by Ashir Mansuri · MIT License</p>
      <details className="mt-1 print:hidden">
        <summary className="w-fit cursor-pointer font-semibold text-brand-ink">License and credits</summary>
        <dl className="mt-3 space-y-2 rounded-card bg-surface p-4 text-[13px] text-ink-2 shadow-card">
          <div><dt className="font-semibold text-ink">Idea, story and game</dt><dd>Ashir Mansuri</dd></div>
          {CREDITS.map((c) => (
            <div key={c.name}><dt className="font-semibold text-ink">{c.name}</dt><dd>{c.text}</dd></div>
          ))}
          <div><dt className="font-semibold text-ink">Trademarks</dt><dd>SAP and SAP Fiori are trademarks of SAP SE. They are named here only to describe the processes that the game teaches.</dd></div>
          <div>
            <dt className="font-semibold text-ink">License of this game</dt>
            {license.trim().split('\n\n').map((part) => (
              <dd key={part} className="mt-1.5">{part}</dd>
            ))}
          </div>
        </dl>
      </details>
    </footer>
  );
}
