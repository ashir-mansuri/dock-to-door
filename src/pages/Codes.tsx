// The code lookup: a dialog over the start page or a running shift.
import { useEffect, useRef, useState } from 'react';
import { findCodes } from '../data/codes.ts';
import type { CodeEntry } from '../data/codes.ts';
import { Button, Input } from '../ui.tsx';

export function CodeLookup({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  const hits = findCodes(text);
  const kinds = [...new Set(hits.map((c) => c.kind))];

  return (
    <dialog ref={dialog} aria-labelledby="codes" onClose={onClose} className="m-auto h-[90dvh] w-[min(56rem,94vw)] overscroll-contain rounded-card bg-canvas p-4 text-ink shadow-lift backdrop:bg-black/40 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h1 id="codes" className="text-[24px] font-semibold">Code lookup</h1>
        <Button onClick={() => dialog.current?.close()}>Close</Button>
      </div>
      <p className="mt-1 text-[15px] text-ink-2">Every code in the game and what it means. The transaction, exception and stock type codes are the ones SAP EWM uses.</p>
      <Input aria-label="Search codes and meanings" placeholder="Search a code or a word, e.g. DIFD or supplier" value={text} onChange={(e) => setText(e.target.value)} className="mt-4 h-11 w-full" />
      <p role="status" className="mt-2 text-[13px] text-muted">{hits.length === 0 ? 'Nothing matches. Try a shorter word.' : `${hits.length} ${hits.length === 1 ? 'entry' : 'entries'}`}</p>
      {kinds.map((kind) => (
        <Group key={kind} title={kind} rows={hits.filter((c) => c.kind === kind)} />
      ))}
    </dialog>
  );
}

function Group({ title, rows }: { title: string; rows: Array<CodeEntry> }) {
  return (
    <section aria-label={title} className="mt-5">
      <h2 className="mb-2 text-[16px] font-semibold">{title}</h2>
      <dl className="divide-y divide-line rounded-card bg-surface px-5 py-2 shadow-card">
        {rows.map((c) => (
          <div key={c.code} className="grid gap-x-4 gap-y-0.5 py-2.5 text-[14px] sm:grid-cols-[12rem_1fr]">
            <dt className="font-mono text-[13px] font-semibold leading-5">{c.code}</dt>
            <dd>
              <strong className="font-semibold">{c.name}</strong>
              <span className="block text-[13px] text-ink-2">{c.text}</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
