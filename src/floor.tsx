// What the student sees on the warehouse floor, as opposed to what the system says.
import { BINS } from './data/warehouse.ts';
import type { Area } from './data/warehouse.ts';
import { count, hasRoom } from './engine/core.ts';
import type { Game } from './engine/types.ts';
import { cx } from './ui.tsx';

/** A pallet drawn case by case, so the student has to count it */
export function PalletPicture({ qty, layer }: { qty: number; layer: number }) {
  const full = Math.floor(qty / layer);
  const rest = qty % layer;
  const words = full === 0 ? count(rest, 'case') : `${count(full, 'layer')} of ${layer}${rest ? ` and ${rest} on top` : ''}`;
  const rows = [...(rest ? [rest] : []), ...Array.from({ length: full }, () => layer)];

  return (
    <figure className="w-fit">
      <div aria-hidden="true" className="flex w-fit flex-col gap-0.5">
        {rows.map((n, i) => (
          <div key={`${rows.length - i}-${n}`} className="flex gap-0.5">
            {Array.from({ length: n }, (_, c) => (
              <span key={c} className="h-3 w-2.5 rounded-[1px] border border-[#a8763e] bg-[#e3bd8a]" />
            ))}
          </div>
        ))}
        <span className="mt-0.5 h-1.5 rounded-sm bg-[#8b6a43]" />
      </div>
      <figcaption className="mt-1 text-[12px] text-muted">{words}</figcaption>
    </figure>
  );
}

/** The bins of one storage type as they really look. A click scans the bin label. */
export function BinMap({ g, area, productId, target, value, onScan }: { g: Game; area: Area; productId: string; target: string; value: string; onScan: (bin: string) => void }) {
  const bins = BINS.filter((b) => b.area === area).map((b) => b.id);
  const aisles = [...new Set(bins.map((b) => b.split('-')[0]))];

  return (
    <div className="flex flex-wrap gap-x-5 gap-y-3">
      {aisles.map((aisle) => (
        <div key={aisle}>
          <div className="mb-1 text-[12px] font-semibold text-ink-2">{aisle === 'B' ? 'Bulk rows' : `Aisle ${aisle}`}</div>
          <div className={cx('grid gap-1', aisle === 'B' ? 'grid-cols-4' : 'grid-flow-col')}>
            {bins
              .filter((b) => b.startsWith(`${aisle}-`))
              .map((bin) => {
                const free = hasRoom(g, productId, bin);

                return (
                  <button
                    key={bin}
                    type="button"
                    aria-label={`Scan bin ${bin}, ${free ? 'has room' : 'taken'}`}
                    aria-pressed={bin === value}
                    onClick={() => onScan(bin)}
                    // Level 1 is on the ground, so it is drawn in the bottom row
                    style={aisle === 'B' ? undefined : { gridColumn: Number(bin.slice(3, 5)), gridRow: 4 - Number(bin.slice(-1)) }}
                    className={cx(
                      'tabular h-7 w-12 rounded border text-[12px] transition-colors',
                      bin === value ? 'border-brand bg-brand font-semibold text-white' : free ? 'border-line-strong bg-surface text-ink hover:bg-brand-soft' : 'border-line-strong bg-[#e3bd8a] text-[#4a3212] hover:brightness-95',
                      bin === target && 'ring-2 ring-dock ring-offset-1',
                    )}
                  >
                    {aisle === 'B' ? bin : bin.slice(3)}
                  </button>
                );
              })}
          </div>
        </div>
      ))}
    </div>
  );
}
