// The list of exercises. Each one opens its own practice warehouse.
import { EXERCISES } from '../data/exercises.ts';
import type { Exercise } from '../data/exercises.ts';
import { Button, Icon, Legal } from '../ui.tsx';

export function ExercisesPage({ done, onStart, onClose }: { done: Array<string>; onStart: (x: Exercise) => void; onClose: () => void }) {
  const next = EXERCISES.find((x) => !done.includes(x.id));

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <Button onClick={onClose}>Back to the start page</Button>
      <h1 className="mt-4 text-[28px] font-semibold">Exercises</h1>
      <p className="mt-1 text-[15px] text-ink-2">Each exercise is one process in a practice warehouse. A panel beside the screen gives you one step at a time and checks what you posted. Nothing here changes your scored week.</p>
      <p className="mt-3 text-[14px] font-semibold">{done.length} of {EXERCISES.length} finished</p>
      <ol className="mt-3 space-y-3">
        {EXERCISES.map((x, i) => (
          <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-card bg-surface p-4 shadow-card">
            <span className="tabular grid h-8 w-8 shrink-0 place-items-center rounded-full bg-line-soft text-[14px] font-semibold text-ink-2">{i + 1}</span>
            <div className="min-w-0 flex-1 basis-60">
              <h2 className="text-[16px] font-semibold">{x.title}</h2>
              <p className="text-[14px] text-ink-2">{x.goal}</p>
            </div>
            <div className="ml-auto flex items-center gap-3">
              {done.includes(x.id) && <span className="flex items-center gap-1 text-[13px] font-semibold text-good"><Icon name="check" size={15} />Done</span>}
              <Button primary={x === next} aria-label={`${done.includes(x.id) ? 'Do again' : 'Start'}: ${x.title}`} onClick={() => onStart(x)}>{done.includes(x.id) ? 'Again' : 'Start'}</Button>
            </div>
          </li>
        ))}
      </ol>
      <Legal />
    </main>
  );
}
