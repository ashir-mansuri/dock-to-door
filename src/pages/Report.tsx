// The memo before a shift, the report after it, and the scorecard after the week.
import { DATES, SHIFTS } from '../data/trailers.ts';
import { farewell, STORY } from '../data/story.ts';
import { dollars } from '../engine/core.ts';
import { review, score } from '../engine/report.ts';
import { Button, cx, Icon, Legal, usDate } from '../ui.tsx';
import { useGame } from '../useGame.ts';

export function Briefing() {
  const { g, send } = useGame();
  const story = STORY[g.shift];

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <p className="text-[14px] text-muted">{story.day}, {usDate(DATES[g.shift])}</p>
      <h1 className="text-[28px] font-semibold">{story.title}</h1>
      <div className="mt-5 space-y-3">
        {story.memos.map((m) => (
          <article key={m.from} className="rounded-card bg-surface p-5 shadow-card">
            <h2 className="text-[15px] font-semibold">{m.from} <span className="font-normal text-muted">· {m.role}</span></h2>
            {m.text.map((t) => (
              <p key={t} className="mt-2 text-[15px] leading-relaxed text-ink-2">{t}</p>
            ))}
          </article>
        ))}
        <section className="rounded-card bg-surface p-5 shadow-card">
          <h2 className="text-[15px] font-semibold">Your shift</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[15px] text-ink-2">
            {story.goals.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>
      </div>
      <Button primary className="mt-5 h-11 px-6" onClick={() => { send({ type: 'start' }); window.location.hash = ''; window.scrollTo({ top: 0 }); }}>Start the shift</Button>
    </main>
  );
}

export function Report() {
  const { g, send } = useGame();
  const checks = review(g);
  const good = checks.filter((c) => c.good).length;
  const next = SHIFTS.at(SHIFTS.indexOf(g.shift) + 1);

  const go = () => {
    send({ type: next ? 'nextShift' : 'finish' });
    window.scrollTo({ top: 0 });
  };

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <p className="text-[14px] text-muted">{STORY[g.shift].day} shift report</p>
      <h1 className="text-[28px] font-semibold">{good === checks.length ? 'A clean shift' : `${good} of ${checks.length} checks passed`}</h1>
      <ul className="mt-5 space-y-3">
        {checks.map((c) => (
          <li key={`${c.title} ${c.text}`} className="flex gap-3 rounded-card bg-surface p-4 shadow-card">
            <span className={cx('grid h-8 w-8 shrink-0 place-items-center rounded-full', c.good ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad')}>
              <Icon name={c.good ? 'check' : 'alert'} size={17} />
            </span>
            <div>
              <h2 className="text-[15px] font-semibold"><span className="sr-only">{c.good ? 'Passed: ' : 'Problem: '}</span>{c.title}</h2>
              <p className="mt-0.5 text-[14px] text-ink-2">{c.text}</p>
            </div>
          </li>
        ))}
      </ul>
      <Button primary className="mt-5 h-11 px-6" onClick={go}>{next ? `Go to ${STORY[next].day}` : 'See your score'}</Button>
    </main>
  );
}

const MONEY = [
  { name: 'Charges from Hollis', key: 'hollis' },
  { name: 'Trailer detention', key: 'detention' },
  { name: 'Overtime', key: 'overtime' },
  { name: 'Stock written off', key: 'writtenOff' },
] as const;

export function Scorecard({ onLeave }: { onLeave: () => void }) {
  const { g } = useGame();
  const { parts, total, week } = score(g);

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 print:py-0">
      <p className="text-[14px] text-muted">Dock to Door · Larkfield Supply Co., Kansas City · {week.split(' to ').map((d) => usDate(d)).join(' to ')}</p>
      <h1 className="text-[28px] font-semibold">{g.student ? `Scorecard of ${g.student}` : 'Your scorecard'}</h1>
      <section className="mt-5 rounded-card bg-surface p-5 shadow-card print:mt-2 print:p-0 print:shadow-none">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <p className="tabular text-[52px] font-light leading-none">{total}<span className="text-[20px] text-muted"> of 100 points</span></p>
          <p className="text-[14px] text-muted">Class number {g.seed}</p>
        </div>
        <p className="mt-3 text-[15px] leading-relaxed text-ink-2"><strong className="text-ink">Dana Whitlock:</strong> {farewell(total)}</p>
      </section>
      <section className="mt-3 rounded-card bg-surface p-5 shadow-card print:mt-4 print:p-0 print:shadow-none">
        <h2 className="text-[16px] font-semibold">Points</h2>
        <ul className="mt-2 divide-y divide-line">
          {parts.map((p) => (
            <li key={p.name} className="py-3 print:py-1.5">
              <div className="flex justify-between gap-3 text-[15px]"><strong>{p.name}</strong><span className="tabular">{p.points} of {p.max}</span></div>
              <div aria-hidden="true" className="mt-1.5 h-1.5 overflow-hidden rounded bg-line-soft"><div className="h-full rounded bg-brand" style={{ width: `${(100 * p.points) / p.max}%` }} /></div>
              <p className="mt-1.5 text-[14px] text-ink-2">{p.text}</p>
            </li>
          ))}
        </ul>
      </section>
      <section className="mt-3 rounded-card bg-surface p-5 shadow-card print:mt-4 print:p-0 print:shadow-none">
        <h2 className="text-[16px] font-semibold">What the week cost</h2>
        <dl className="mt-2 divide-y divide-line text-[15px]">
          {MONEY.map((m) => (
            <div key={m.key} className="flex justify-between gap-3 py-2"><dt>{m.name}</dt><dd className="tabular">{dollars(g.costs[m.key])}</dd></div>
          ))}
        </dl>
        <p className="mt-2 text-[13px] text-muted">The written-off stock includes errors that were there before you came, such as a receipt that was posted twice. A minus sign means that you found more stock than the system knew.</p>
      </section>
      <div className="mt-5 flex flex-wrap gap-2 print:hidden">
        <Button primary className="h-11 px-6" onClick={() => window.print()}><Icon name="print" size={17} />Print or save as PDF</Button>
        <Button className="h-11" onClick={onLeave}>Start page</Button>
      </div>
      <Legal />
    </main>
  );
}
