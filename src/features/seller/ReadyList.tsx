'use client';
import Link from 'next/link';
import { useOptimistic, useState, useTransition } from 'react';
import { sellerAct } from './actions';
import type { Target } from './forms';
import type { ReadyStep } from './next-step';

// The get-ready steps with ticks. A tick is saved with the sale, so it is still there after the phone it was made on is erased.
export function ReadyList({ steps, target, readOnly }: { steps: ReadyStep[]; target: Target; readOnly?: boolean }) {
  const [shown, tick] = useOptimistic(steps, (now, x: { key: string; on: boolean }) => now.map((s) => (s.key === x.key ? { ...s, done: x.on } : s)));
  const [, start] = useTransition();
  const [bad, setBad] = useState('');
  const send = (key: string, on: boolean) => start(async () => {
    tick({ key, on });
    const f = new FormData();
    f.set('_action', 'ready'); f.set('key', key); f.set('on', String(on));
    if (target.token) f.set('_token', target.token); if (target.id) f.set('_id', target.id);
    const r = await sellerAct({ ok: false, message: '' }, f).catch(() => ({ ok: false, message: 'That tick was not saved. Check your connection and try again.' }));
    setBad(r.ok ? '' : r.message);
  });
  const done = shown.filter((s) => s.done).length;
  return (
    <div className="mt-6 border-t border-border pt-5" data-testid="ready-list">
      <h3 className="font-semibold text-navy">Get it ready to send</h3>
      <p className="text-sm text-grey-text mb-3" aria-live="polite">{done === shown.length ? 'All done. Thank you.' : `${done} of ${shown.length} done. Your ticks are kept with the sale, so you can carry on from another phone or computer.`}</p>
      <ul className="space-y-1">{shown.map((s) => <li key={s.key} className="flex gap-3 py-2">
        <input id={`rs-${s.key}`} type="checkbox" className="mt-0.5 h-6 w-6 shrink-0 accent-navy" checked={s.done} disabled={readOnly} onChange={(e) => send(s.key, e.target.checked)} />
        <div className="min-w-0 text-sm"><label htmlFor={`rs-${s.key}`} className="block font-semibold text-navy text-base leading-7">{s.title}</label>
          {s.lines.map((l) => <p key={l.text} className="text-grey-text mt-1">{l.text}{l.link ? <> <Link className="underline text-navy" href={l.link.to}>{l.link.label}</Link></> : null}</p>)}</div></li>)}</ul>
      {bad ? <p role="alert" className="text-sm text-destructive mt-2">{bad}</p> : null}
    </div>
  );
}
