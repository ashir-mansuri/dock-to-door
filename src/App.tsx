import { useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { APPS, findApps, openGroups } from './data/apps.ts';
import { mistake } from './data/exercises.ts';
import type { Exercise } from './data/exercises.ts';
import { STORY } from './data/story.ts';
import { clock } from './engine/core.ts';
import { onDock, openWork } from './engine/report.ts';
import type { Game } from './engine/types.ts';
import { CodeLookup } from './pages/Codes.tsx';
import { ExercisesPage } from './pages/Exercises.tsx';
import { Briefing, Report, Scorecard } from './pages/Report.tsx';
import { StartPage } from './pages/Start.tsx';
import type { NewWeek } from './pages/Start.tsx';
import { Training } from './pages/Training.tsx';
import { Button, cx, Icon, Input, Legal, Mark, TCode } from './ui.tsx';
import { PlayContext, useGame, usePractice, useSavedGame, useTrained } from './useGame.ts';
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

interface StepListProps {
  steps: Array<{ text: string; why: string; code: string }>;
  now: number;
  isDone: (step: number) => boolean;
  /** Shown under the current step */
  action: (code: string) => ReactNode;
}

function StepList({ steps, now, isDone, action }: StepListProps) {
  return (
    <ol className="space-y-2">
      {steps.map((s, i) => (
        <li key={s.text} className={cx('flex gap-2.5 text-[14px]', i !== now && 'max-lg:hidden')} aria-current={i === now ? 'step' : undefined}>
          <span className={cx('tabular mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-semibold', isDone(i) ? 'bg-good-soft text-good' : i === now ? 'bg-brand text-white' : 'bg-line-soft text-ink-2')}>
            {isDone(i) ? <Icon name="check" size={12} /> : i + 1}
          </span>
          <span>
            <span className={i === now ? 'font-semibold' : 'text-ink-2'}>{s.text}</span>
            {i === now && (
              <>
                <span className="mt-0.5 block text-[13px] leading-snug text-ink-2">{s.why}</span>
                {action(s.code)}
              </>
            )}
          </span>
        </li>
      ))}
    </ol>
  );
}

const openLink = (code: string) => <button type="button" onClick={() => goTo(code)} className="mt-1.5 text-[13px] font-semibold text-brand-ink underline-offset-2 hover:underline">Open {code}</button>;

/** The steps of an exercise, and what went wrong */
function PracticePanel({ run, code, onAgain, onLeave }: { run: ReturnType<typeof usePractice>; code: string; onAgain: (x: Exercise) => void; onLeave: () => void }) {
  if (!run.practice) {
    return null;
  }

  const { exercise, game, at } = run.practice;
  const step = exercise.steps.at(at);
  const wrong = mistake(exercise, game);

  return (
    <aside aria-label="Your exercise" className="h-fit space-y-4 rounded-card bg-surface p-4 shadow-card">
      <div>
        <p className="text-[13px] text-muted">Exercise · Step {Math.min(at + 1, exercise.steps.length)} of {exercise.steps.length}</p>
        <h2 className="text-[15px] font-semibold">{exercise.title}</h2>
      </div>
      <div role="status">
        {wrong && (
          <div className="rounded-lg bg-warn-soft p-3 text-[13px] text-warn">
            <p className="flex gap-2 font-semibold"><Icon name="alert" size={16} className="mt-0.5 shrink-0" />{wrong}</p>
            <Button className="mt-2 w-full" onClick={() => onAgain(exercise)}>Start this exercise again</Button>
          </div>
        )}
        {!step && !wrong && (
          <div className="rounded-lg bg-good-soft p-3 text-[14px]">
            <p className="flex gap-2 font-semibold text-good"><Icon name="check" size={16} className="mt-0.5 shrink-0" />Finished. Every step is posted.</p>
            <Button primary className="mt-2 w-full" onClick={onLeave}>Choose the next exercise</Button>
          </div>
        )}
      </div>
      <TruckBoard g={game} />
      <StepList
        steps={exercise.steps}
        now={at}
        isDone={(i) => i < at}
        action={(target) => (step?.done || code !== target ? openLink(target) : <Button className="mt-2 h-8 px-3 text-[13px]" onClick={run.next}>Next</Button>)}
      />
      <div className="flex flex-wrap gap-2 border-t border-line pt-3">
        {!wrong && <Button className="h-8 px-3 text-[13px]" onClick={() => onAgain(exercise)}>Start again</Button>}
        <Button className="h-8 px-3 text-[13px]" onClick={onLeave}>All exercises</Button>
      </div>
    </aside>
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
        <StepList steps={story.steps} now={now} isDone={(i) => story.steps[i].done(g)} action={openLink} />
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

function Header({ onHome, onCodes, tag }: { onHome: () => void; onCodes: () => void; tag?: string }) {
  const { g } = useGame();

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface print:hidden">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-3 px-3 sm:px-4">
        <button type="button" aria-label={tag ? 'All exercises' : 'Start page'} title={tag ? 'All exercises' : 'Start page'} onClick={onHome}><Mark /></button>
        <span className="hidden whitespace-nowrap text-[15px] font-semibold sm:block">Dock to Door</span>
        {tag && <span className="hidden rounded-[0.25rem] bg-brand-soft px-2 py-0.5 text-[13px] font-semibold text-brand-ink sm:block">{tag}</span>}
        {g.phase === 'work' && (
          <>
            <Button className="ml-1 h-8 shrink-0 px-2.5" aria-label="Launchpad" title="Launchpad" onClick={() => goTo('')}><Icon name="home" size={16} /></Button>
            <div className="ml-auto flex w-full max-w-sm justify-end"><Search /></div>
            <Button className="h-8 shrink-0 px-2.5" aria-label="Code lookup" title="Code lookup" onClick={onCodes}><Icon name="info" size={16} /></Button>
          </>
        )}
      </div>
    </header>
  );
}

function Shift({ code, panel }: { code: string; panel: ReactNode }) {
  return (
    <>
      <div className="mx-auto grid max-w-[1440px] gap-4 px-3 pb-20 pt-4 sm:px-4 lg:grid-cols-[1fr_300px]">
        <main key={code} className="max-lg:order-2">
          {(SCREENS[code] ?? (() => <Launchpad />))()}
          <Legal />
        </main>
        {panel}
      </div>
      <MessageBar />
    </>
  );
}

/** The code lookup lies over the page, so a half finished scan is still there afterwards */
export default function App() {
  const [codes, setCodes] = useState(false);

  return (
    <>
      <Pages onCodes={() => setCodes(true)} />
      {codes && <CodeLookup onClose={() => setCodes(false)} />}
    </>
  );
}

function Pages({ onCodes }: { onCodes: () => void }) {
  const { game, send, restart } = useSavedGame();
  const [trained, pass] = useTrained();
  const run = usePractice();
  const [page, setPage] = useState<'start' | 'training' | 'exercises' | 'game'>('start');
  /** The week that starts as soon as the quiz is passed */
  const [planned, setPlanned] = useState<NewWeek | null>(null);
  const code = useSyncExternalStore(subscribe, () => window.location.hash.slice(1));

  const begin = (week: NewWeek) => {
    restart(week.seed, week.student);
    setPlanned(null);
    setPage('game');
    goTo('');
  };

  const practise = (x: Exercise) => {
    run.start(x);
    goTo(x.steps[0].code);
  };

  if (run.practice) {
    const leave = () => {
      run.stop();
      goTo('');
    };

    return (
      <PlayContext value={{ g: run.practice.game, send: run.send }}>
        <Header onHome={leave} onCodes={onCodes} tag="Exercise" />
        <Shift key={run.practice.attempt} code={code} panel={<PracticePanel run={run} code={code} onAgain={practise} onLeave={leave} />} />
      </PlayContext>
    );
  }

  if (page === 'exercises') {
    return <ExercisesPage done={run.done} onStart={practise} onClose={() => setPage('start')} />;
  }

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
        exercised={run.done.length}
        onExercises={() => setPage('exercises')}
        onCodes={onCodes}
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
      <Header onHome={() => setPage('start')} onCodes={onCodes} />
      {game.phase === 'briefing' && <Briefing />}
      {game.phase === 'work' && <Shift code={code} panel={<ShiftPanel />} />}
      {game.phase === 'report' && <Report />}
      {game.phase === 'score' && <Scorecard onLeave={() => setPage('start')} />}
    </PlayContext>
  );
}
