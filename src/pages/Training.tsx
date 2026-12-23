// Six lessons and a quiz. The first week starts after the quiz is passed.
import { useState } from 'react';
import { LESSONS, PASS_MARK, QUESTIONS } from '../data/training.ts';
import { Button, cx, Icon, Legal } from '../ui.tsx';

function Quiz({ onPass, onBack }: { onPass: () => void; onBack: () => void }) {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [checked, setChecked] = useState(false);
  const right = QUESTIONS.filter((q) => answers[q.ask] === q.right).length;
  const open = QUESTIONS.length - Object.keys(answers).length;

  return (
    <>
      <h1 className="text-[28px] font-semibold">Quiz</h1>
      <p className="mt-1 text-[15px] text-ink-2">Answer {PASS_MARK} of {QUESTIONS.length} questions correctly to start the week.</p>
      <ol className="mt-5 space-y-3">
        {QUESTIONS.map((q, i) => (
          <li key={q.ask} className="rounded-card bg-surface p-5 shadow-card">
            <fieldset disabled={checked}>
              <legend className="text-[15px] font-semibold">{i + 1}. {q.ask}</legend>
              <div className="mt-2 space-y-1">
                {q.answers.map((a, n) => (
                  <label key={a} className={cx('flex cursor-pointer items-start gap-2.5 rounded-lg px-2 py-1.5 text-[14px]', checked && n === q.right ? 'bg-good-soft' : checked && n === answers[q.ask] ? 'bg-bad-soft' : 'hover:bg-subtle')}>
                    <input type="radio" name={q.ask} checked={answers[q.ask] === n} onChange={() => setAnswers({ ...answers, [q.ask]: n })} className="mt-0.5 h-4 w-4 accent-brand" />
                    {a}
                  </label>
                ))}
              </div>
            </fieldset>
            {checked && (
              <p className={cx('mt-2 flex gap-2 text-[14px]', answers[q.ask] === q.right ? 'text-good' : 'text-bad')}>
                <Icon name={answers[q.ask] === q.right ? 'check' : 'alert'} size={17} className="mt-0.5 shrink-0" />
                <span><strong>{answers[q.ask] === q.right ? 'Right.' : 'Not right.'}</strong> <span className="text-ink-2">{q.why}</span></span>
              </p>
            )}
          </li>
        ))}
      </ol>
      <div role="status" className="mt-5 text-[15px] font-semibold">{checked && `${right} of ${QUESTIONS.length} correct. ${right >= PASS_MARK ? 'You passed.' : `You need ${PASS_MARK}. Read the explanations, then try again.`}`}</div>
      <div className="mt-3 flex flex-wrap gap-2">
        {!checked && <Button primary className="h-11 px-6" disabled={open > 0} onClick={() => setChecked(true)}>{open > 0 ? `${open} open` : 'Check my answers'}</Button>}
        {checked && right >= PASS_MARK && <Button primary className="h-11 px-6" onClick={onPass}>Continue</Button>}
        {checked && right < PASS_MARK && <Button primary className="h-11 px-6" onClick={() => { setAnswers({}); setChecked(false); window.scrollTo({ top: 0 }); }}>Try again</Button>}
        <Button className="h-11" onClick={onBack}>Back to the lessons</Button>
      </div>
    </>
  );
}

export function Training({ onPass, onClose }: { onPass: () => void; onClose: () => void }) {
  const [page, setPage] = useState(0);
  const lesson = LESSONS.at(page);

  const turn = (to: number) => {
    setPage(to);
    window.scrollTo({ top: 0 });
  };

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <button type="button" onClick={onClose} className="mb-4 text-[14px] font-semibold text-brand-ink hover:underline">Back to the start page</button>
      {lesson ? (
        <>
          <p className="text-[14px] text-muted">Lesson {page + 1} of {LESSONS.length}</p>
          <h1 className="text-[28px] font-semibold">{lesson.title}</h1>
          <section className="mt-5 rounded-card bg-surface p-5 shadow-card">
            {lesson.text.map((t) => (
              <p key={t} className="mb-3 text-[15px] leading-relaxed text-ink-2 last:mb-0">{t}</p>
            ))}
          </section>
          <dl className="mt-3 divide-y divide-line rounded-card bg-surface px-5 py-2 shadow-card">
            {lesson.terms.map(([term, meaning]) => (
              <div key={term} className="grid gap-x-4 py-2.5 text-[14px] sm:grid-cols-[11rem_1fr]">
                <dt className="font-semibold">{term}</dt>
                <dd className="text-ink-2">{meaning}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-5 flex gap-2">
            {page > 0 && <Button className="h-11" onClick={() => turn(page - 1)}>Back</Button>}
            <Button primary className="h-11 px-6" onClick={() => turn(page + 1)}>{page + 1 < LESSONS.length ? 'Next lesson' : 'Go to the quiz'}</Button>
          </div>
        </>
      ) : (
        <Quiz onPass={onPass} onBack={() => turn(0)} />
      )}
      <Legal />
    </main>
  );
}
