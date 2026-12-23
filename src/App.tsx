import { useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { APPS, findApps, openGroups } from './data/apps.ts';
import { STORY } from './data/story.ts';
import { clock } from './engine/core.ts';
import { onDock, openWork } from './engine/report.ts';
import type { Game } from './engine/types.ts';
import { Briefing, Report, Scorecard } from './pages/Report.tsx';
import { StartPage } from './pages/Start.tsx';
import type { NewWeek } from './pages/Start.tsx';
import { Training } from './pages/Training.tsx';
import { Button, cx, Icon, Input, Legal, Mark, TCode } from './ui.tsx';
import { PlayContext, useGame, useSavedGame, useTrained } from './useGame.ts';
import { ConfirmScreen } from './screens/Confirm.tsx';
import { AnalyzerScreen, CountScreen, CreateCountsScreen, PostCountsScreen } from './screens/Counting.tsx';
import { CreateTasksScreen } from './screens/CreateTasks.tsx';
import { DeliveryScreen } from './screens/Delivery.tsx';
import { MonitorScreen } from './screens/Monitor.tsx';
import { OrderScreen } from './screens/Orders.tsx';
import { ScannerScreen } from './screens/Scanner.tsx';
import { LoadScreen, PackScreen, ReplenishScreen, WaveScreen } from './screens/Shipping.tsx';
import { BinScreen, MoveScreen } from './screens/Stock.tsx';
import { TrailerScreen } from './screens/Trailer.tsx';
import { DeconsolidateScreen, UnloadScreen } from './screens/Unload.tsx';

function subscribe(changed: () => void) {
  window.addEventListener('hashchange', changed);

  return () => window.removeEventListener('hashchange', changed);
}

const goTo = (code: string) => {
  window.location.hash = code;
  window.scrollTo({ top: 0 });
};

function Launchpad() {
  const { g } = useGame();

  return (
    <div className="space-y-6">
      {openGroups(g.shift).map(({ name: group }) => (
        <section key={group} aria-label={group}>
          <h2 className="mb-2 text-[16px] font-semibold">{group}</h2>
          <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(210px,1fr))]">
            {APPS.filter((a) => a.group === group).map((a) => {
              const count = a.count?.(g);

              return (
                <button key={a.code} type="button" onClick={() => goTo(a.code)} className="flex h-40 flex-col rounded-card bg-surface p-4 text-left shadow-card transition-shadow hover:shadow-lift">
                  <span className="text-[15px] font-semibold leading-snug">{a.title}</span>
                  <span className="mt-0.5 text-[13px] leading-snug text-muted">{a.subtitle}</span>
                  <span className="mt-auto flex items-end justify-between gap-2">
                    {count ? (
                      <span className="tabular text-[26px] font-light leading-none">
                        {count.value}
                        <span className="mt-1 block text-[11px] font-normal leading-tight text-muted">{count.label}</span>
                      </span>
                    ) : (
                      a.icon && <Icon name={a.icon} size={26} className="text-brand-ink" />
                    )}
                    <span className="font-mono text-[11px] text-muted">{a.code}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

const kindOf = (t: Game['trailers'][number]) => (t.cutoff === null ? 'trailer' : 'truck');

/** Outbound trucks and the time that is left */
function TruckBoard({ g }: { g: Game }) {
  const trucks = g.trailers.filter((t) => t.cutoff !== null);

  if (trucks.length === 0) {
    return null;
  }

  return (
    <div>
      <h3 className="mb-1 text-[13px] font-semibold text-muted">Trucks to leave</h3>
      <ul className="divide-y divide-line rounded-lg border border-line text-[13px]">
        {trucks.map((t) => {
          const left = (t.cutoff ?? 0) - (t.left ?? g.minute);

          return (
            <li key={t.id} className="flex items-center justify-between gap-2 px-3 py-2">
              <span><strong className="block">{t.id}</strong><span className="text-muted">{t.route}</span></span>
              <span className={cx('tabular text-right', left < 0 ? 'text-bad' : left < 30 && t.left === null ? 'text-warn' : 'text-ink-2')}>
                <strong className="block">{clock(t.cutoff ?? 0)}</strong>
                {t.left === null ? (left < 0 ? `${-left} min late` : `${left} min left`) : left < 0 ? `left ${-left} min late` : 'left on time'}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Clock, next trailer, help for the shift, and the way out */
function ShiftPanel() {
  const { g, send } = useGame();
  const story = STORY[g.shift];
  const planned = g.trailers.filter((t) => t.status === 'Planned').toSorted((a, b) => a.eta - b.eta);
  const atGate = planned.filter((t) => t.eta <= g.minute);
  const next = planned.find((t) => t.eta > g.minute);
  const now = story.steps.findIndex((s) => !s.done(g));
  const left = openWork(g);
  const [asked, setAsked] = useState(false);

  return (
    <aside aria-label="Your shift" className="h-fit space-y-4 rounded-card bg-surface p-4 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold">{story.day}: {story.title}</h2>
          <p className="text-[13px] text-muted">Shift 06:00 to 14:00</p>
        </div>
        <span className="tabular flex items-center gap-1.5 text-[20px] font-light"><Icon name="clock" size={16} className="text-muted" />{clock(g.minute)}</span>
      </div>
      {g.notice && <p role="alert" className="flex gap-2 rounded-lg bg-warn-soft p-3 text-[13px] font-semibold text-warn"><Icon name="alert" size={16} className="mt-0.5 shrink-0" />{g.notice}</p>}
      <TruckBoard g={g} />
      {(atGate.length > 0 || next) && (
        <div className="space-y-1.5 rounded-lg bg-subtle p-3 text-[13px]">
          {atGate.map((t) => <p key={t.id} className="font-semibold">{t.cutoff === null ? 'Trailer' : 'Truck'} {t.id} is waiting at the gate</p>)}
          {next && (
            <>
              <p>Next {kindOf(next)}: {next.id} at {clock(next.eta)}</p>
              <Button className="h-8 w-full text-[13px]" onClick={() => send({ type: 'wait' })}>Wait for the {kindOf(next)}</Button>
            </>
          )}
        </div>
      )}
      {story.steps.length > 0 && (
        <ol className="space-y-2">
          {story.steps.map((s, i) => (
            <li key={s.text} className={cx('flex gap-2.5 text-[14px]', i !== now && 'max-lg:hidden')} aria-current={i === now ? 'step' : undefined}>
              <span className={cx('tabular mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-semibold', s.done(g) ? 'bg-good-soft text-good' : i === now ? 'bg-brand text-white' : 'bg-line-soft text-ink-2')}>
                {s.done(g) ? <Icon name="check" size={12} /> : i + 1}
              </span>
              <span>
                <span className={i === now ? 'font-semibold' : 'text-ink-2'}>{s.text}</span>
                {i === now && (
                  <>
                    <span className="mt-0.5 block text-[13px] leading-snug text-ink-2">{s.why}</span>
                    <button type="button" onClick={() => goTo(s.code)} className="mt-1.5 text-[13px] font-semibold text-brand-ink underline-offset-2 hover:underline">Open {s.code}</button>
                  </>
                )}
              </span>
            </li>
          ))}
        </ol>
      )}
      {story.hints.length > 0 && (
        <div>
          <h3 className="mb-1 text-[13px] font-semibold text-muted">Stuck?</h3>
          {g.shift === 'THU' && !asked && <Button className="mt-1 w-full" onClick={() => setAsked(true)}>Ask Walt for help</Button>}
          {(g.shift !== 'THU' || asked) && story.hints.map((h) => (
            <details key={h.ask} className="border-b border-line py-2 text-[14px] last:border-b-0">
              <summary className="cursor-pointer font-semibold text-ink-2">{h.ask}</summary>
              <p className="mt-1 text-[13px] leading-snug text-ink-2">{h.answer}</p>
            </details>
          ))}
        </div>
      )}
      <Button
        primary={left.length === 0}
        className="w-full"
        onClick={() => {
          if (send({ type: 'endShift' })?.kind !== 'E') {
            window.scrollTo({ top: 0 });
          }
        }}
      >
        End the shift
      </Button>
      {onDock(g) > 0 && openWork(g, true).length === 0 && (
        <button type="button" onClick={() => { send({ type: 'endShift', leave: true }); window.scrollTo({ top: 0 }); }} className="w-full text-[13px] font-semibold text-brand-ink underline-offset-2 hover:underline">
          End the shift and leave {onDock(g)} on the dock
        </button>
      )}
    </aside>
  );
}

const TONE = { S: 'text-good', E: 'text-bad', W: 'text-warn', I: 'text-brand-ink' };
const KIND = { S: 'Success', E: 'Error', W: 'Warning', I: 'Information' };

/** SAP's message bar at the bottom of the window */
function MessageBar() {
  const { g } = useGame();
  const m = g.message;

  return (
    <div role="status" aria-live="polite" className="fixed inset-x-0 bottom-0 z-20 border-t border-line-strong bg-surface">
      <p className={cx('mx-auto flex min-h-11 max-w-[1440px] items-center gap-2 px-4 py-2 text-[14px] font-semibold', m ? TONE[m.kind] : 'text-muted')}>
        {m && (
          <>
            <Icon name={m.kind === 'S' ? 'check' : m.kind === 'I' ? 'info' : 'alert'} size={17} className="shrink-0" />
            <span><span className="sr-only">{KIND[m.kind]}: </span>{m.text}</span>
          </>
        )}
      </p>
    </div>
  );
}

function Search() {
  const [text, setText] = useState('');
  const { g } = useGame();
  const hits = findApps(text, g.shift);

  const open = (code: string) => {
    setText('');
    goTo(code);
  };

  return (
    <form
      role="search"
      className="relative w-full max-w-sm"
      onSubmit={(e) => {
        e.preventDefault();

        if (hits.length > 0) {
          open(hits[0].code);
        }
      }}
    >
      <Icon name="search" size={16} className="pointer-events-none absolute left-2.5 top-2.5 text-muted" />
      <Input aria-label="Search apps or enter a transaction code" placeholder="Search or enter a code, e.g. /SCWM/MON" value={text} onChange={(e) => setText(e.target.value)} className="w-full rounded-lg pl-8" />
      {text && (
        <ul className="pop-in absolute inset-x-0 top-11 z-40 overflow-hidden rounded-lg bg-surface py-1 shadow-lift ring-1 ring-line">
          {hits.length === 0 && <li className="px-3 py-2 text-[13px] text-muted">No app found</li>}
          {hits.map((a) => (
            <li key={a.code}>
              <button type="button" onClick={() => open(a.code)} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-[14px] hover:bg-subtle">
                {a.title} <TCode>{a.code}</TCode>
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

const SCREENS: Record<string, () => ReactNode> = {
  '/SCWM/PRDI': () => <DeliveryScreen open={goTo} />,
  '/SCWM/TU': () => <TrailerScreen />,
  '/SCWM/UNLOAD': () => <UnloadScreen />,
  '/SCWM/DCONS': () => <DeconsolidateScreen />,
  '/SCWM/TODLV_I': () => <CreateTasksScreen open={goTo} />,
  '/SCWM/PRDO': () => <OrderScreen open={goTo} />,
  '/SCWM/WAVE': () => <WaveScreen />,
  '/SCWM/REPL': () => <ReplenishScreen />,
  '/SCWM/PACK': () => <PackScreen />,
  '/SCWM/LOAD': () => <LoadScreen />,
  '/SCWM/PI_CC_CREATE': () => <CreateCountsScreen due />,
  '/SCWM/PI_CREATE': () => <CreateCountsScreen due={false} />,
  '/SCWM/PI_COUNT': () => <CountScreen />,
  '/SCWM/PI_PROCESS': () => <PostCountsScreen />,
  '/SCWM/DIFF_ANALYZER': () => <AnalyzerScreen />,
  '/SCWM/TO_CONF': () => <ConfirmScreen />,
  '/SCWM/RFUI': () => <ScannerScreen />,
  '/SCWM/ADPROD': () => <MoveScreen />,
  '/SCWM/LS03': () => <BinScreen />,
  '/SCWM/MON': () => <MonitorScreen />,
};

function Shift({ code }: { code: string }) {
  return (
    <>
      <div className="mx-auto grid max-w-[1440px] gap-4 px-3 pb-20 pt-4 sm:px-4 lg:grid-cols-[1fr_300px]">
        <main key={code} className="max-lg:order-2">
          {(SCREENS[code] ?? (() => <Launchpad />))()}
          <Legal />
        </main>
        <ShiftPanel />
      </div>
      <MessageBar />
    </>
  );
}

export default function App() {
  const { game, send, restart } = useSavedGame();
  const [trained, pass] = useTrained();
  const [page, setPage] = useState<'start' | 'training' | 'game'>('start');
  /** The week that starts as soon as the quiz is passed */
  const [planned, setPlanned] = useState<NewWeek | null>(null);
  const code = useSyncExternalStore(subscribe, () => window.location.hash.slice(1));

  const begin = (week: NewWeek) => {
    restart(week.seed, week.student);
    setPlanned(null);
    setPage('game');
    goTo('');
  };

  if (page === 'training') {
    return (
      <Training
        onClose={() => setPage('start')}
        onPass={() => {
          pass();

          if (planned) {
            begin(planned);
          } else {
            setPage('start');
          }
        }}
      />
    );
  }

  if (!game || page === 'start') {
    return (
      <StartPage
        saved={game}
        trained={trained}
        onContinue={() => setPage('game')}
        onTraining={() => {
          setPlanned(null);
          setPage('training');
        }}
        onNew={(week) => {
          if (trained) {
            begin(week);
          } else {
            setPlanned(week);
            setPage('training');
          }
        }}
      />
    );
  }

  return (
    <PlayContext value={{ g: game, send }}>
      <header className="sticky top-0 z-30 border-b border-line bg-surface print:hidden">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-3 px-3 sm:px-4">
          <button type="button" aria-label="Start page" title="Start page" onClick={() => setPage('start')}><Mark /></button>
          <span className="hidden whitespace-nowrap text-[15px] font-semibold sm:block">Dock to Door</span>
          {game.phase === 'work' && (
            <>
              <Button className="ml-1 h-8 px-2.5" aria-label="Launchpad" title="Launchpad" onClick={() => goTo('')}><Icon name="home" size={16} /></Button>
              <div className="ml-auto flex w-full max-w-sm justify-end"><Search /></div>
            </>
          )}
        </div>
      </header>
      {game.phase === 'briefing' && <Briefing />}
      {game.phase === 'work' && <Shift code={code} />}
      {game.phase === 'report' && <Report />}
      {game.phase === 'score' && <Scorecard onLeave={() => setPage('start')} />}
    </PlayContext>
  );
}
