// The page before the game: continue, or start a new week.
import { useState } from 'react';
import { EXERCISES } from '../data/exercises.ts';
import { STORY } from '../data/story.ts';
import { clock } from '../engine/core.ts';
import type { Game } from '../engine/types.ts';
import { Button, Icon, Input, Legal, Mark } from '../ui.tsx';

export interface NewWeek {
  seed: number;
  student: string;
}

interface Props {
  saved: Game | null;
  trained: boolean;
  exercised: number;
  onContinue: () => void;
  onNew: (week: NewWeek) => void;
  onTraining: () => void;
  onExercises: () => void;
  onCodes: () => void;
}

const GUIDES = [
  { file: 'Dock-to-Door-Quick-Start.pdf', name: 'Quick start guide (PDF)' },
  { file: 'Dock-to-Door-SOPs.pdf', name: 'Standard operating procedures (PDF)' },
];

export function StartPage({ saved, trained, exercised, onContinue, onNew, onTraining, onExercises, onCodes }: Props) {
  const [sure, setSure] = useState(false);
  const [student, setStudent] = useState('');
  const [number, setNumber] = useState('');

  const start = () => {
    const typed = Math.floor(Math.abs(Number(number)));
    onNew({ seed: number.trim() && typed > 0 ? typed : 1 + Math.floor(Math.random() * 99_999), student: student.trim() });
  };

  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:py-16">
      <div className="flex items-center gap-3">
        <Mark size={44} />
        <div>
          <div className="text-[19px] font-semibold">Dock to Door</div>
          <div className="text-[13px] text-muted">A warehouse simulation · Larkfield Supply Co.</div>
        </div>
      </div>
      <div className="mt-8 grid gap-4 md:grid-cols-[3fr_2fr]">
        <section className="flex flex-col rounded-card bg-surface p-6 shadow-card sm:p-8">
          <h1 className="text-[28px] font-semibold leading-tight sm:text-[34px]">Run a distribution center for one week</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-2">
            Larkfield Supply sells hardware and storm supplies to stores across the United States. You are its new warehouse operations lead in Kansas City. You receive trailers, ship trucks and keep the system equal to the shelf.
          </p>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-2">You work with the same steps, documents and transaction codes as SAP Extended Warehouse Management, and you post every document yourself. The week takes about 75 minutes.</p>
          <div className="mt-auto pt-6">
            <h2 className="text-[16px] font-semibold">Learn before you start</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button onClick={onTraining}>{trained ? 'Read the training again' : 'Training and quiz'}</Button>
              <Button onClick={onExercises}>Exercises: {exercised} of {EXERCISES.length} done</Button>
              <Button onClick={onCodes}>Code lookup</Button>
            </div>
            <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[14px]">
              {GUIDES.map((x) => (
                <li key={x.file}><a href={x.file} target="_blank" rel="noreferrer" className="font-semibold text-brand-ink underline-offset-2 hover:underline">{x.name}</a></li>
              ))}
            </ul>
          </div>
        </section>
        <section className="flex flex-col gap-3 rounded-card bg-surface p-6 shadow-card">
          {saved && (
            <>
              <h2 className="text-[16px] font-semibold">Your saved week</h2>
              <p className="text-[14px] text-ink-2">{saved.phase === 'score' ? 'The week is finished.' : `${STORY[saved.shift].day}, ${clock(saved.minute)}: ${STORY[saved.shift].title}`}</p>
              <Button primary className="h-11" onClick={onContinue}>{saved.phase === 'score' ? 'Open the scorecard' : 'Continue'} <Icon name="arrowRight" size={16} /></Button>
              <hr className="my-1 border-line" />
            </>
          )}
          <h2 className="text-[16px] font-semibold">Start a new week</h2>
          <label className="text-[13px] text-ink-2">
            Your name, for the scorecard
            <Input value={student} maxLength={60} autoComplete="name" onChange={(e) => setStudent(e.target.value)} className="mt-1 w-full" />
          </label>
          <label className="text-[13px] text-ink-2">
            Class number (optional)
            <Input value={number} inputMode="numeric" type="number" min={1} max={999_999} onChange={(e) => setNumber(e.target.value)} className="mt-1 w-full" />
            <span className="mt-1 block text-[12px] text-muted">Everyone with the same number gets the same week.</span>
          </label>
          {sure ? (
            <div role="alert" className="rounded-lg bg-warn-soft p-3 text-[14px] text-warn">
              This replaces your saved week.
              <div className="mt-2 flex gap-2">
                <Button onClick={start}>Replace it</Button>
                <Button onClick={() => setSure(false)}>Cancel</Button>
              </div>
            </div>
          ) : (
            <Button primary={!saved} className="h-11" onClick={() => (saved ? setSure(true) : start())}>{trained ? 'Start on Monday' : 'Start with the training'}</Button>
          )}
          <p className="mt-auto text-[12px] text-muted">Your progress is saved in this browser. The game is easiest on a laptop.</p>
        </section>
      </div>
      <Legal />
    </main>
  );
}
