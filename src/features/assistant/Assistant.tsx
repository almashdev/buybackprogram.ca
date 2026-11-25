'use client';
import { useState } from 'react';
import Link from 'next/link';
import { askAssistant, type AssistantReply } from '@/server/assistant';

// The floating staff assistant: a button in the corner of every staff page; a question gets an answer from the guide
// for your role (worded by the model when it is switched on), with a link to the full section.
export function Assistant() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [a, setA] = useState<AssistantReply | null>(null);
  return (
    <div style={{ position: 'fixed', right: 16, bottom: 16, zIndex: 40, maxWidth: 'calc(100vw - 32px)' }}>
      {open ? (
        <section className="pc" aria-label="Assistant" style={{ width: 360, maxWidth: '100%', boxShadow: '0 8px 30px rgba(15,27,45,.18)', marginBottom: 8 }}>
          <h2>Ask the assistant</h2>
          <form onSubmit={async (e) => { e.preventDefault(); const q = String(new FormData(e.currentTarget).get('q') ?? ''); setBusy(true); setA(await askAssistant(q).catch(() => ({ ok: false, text: 'That did not work. Open Guide in the menu.' }))); setBusy(false); }}>
            <label className="sr-only" htmlFor="as-q">Your question</label>
            <textarea id="as-q" name="q" className="pi" rows={2} maxLength={500} placeholder="How do I send a final offer?" style={{ width: '100%' }} />
            <button className="pb pb--primary" disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} style={{ marginTop: '.5rem' }}>{busy ? 'Looking' : 'Ask'}</button>
          </form>
          {a ? <div role="status" style={{ marginTop: '.75rem', whiteSpace: 'pre-line', fontSize: '.9rem' }}>{a.text}{a.link ? <p style={{ marginTop: '.5rem' }}><Link href={a.link}>Open the guide section</Link></p> : null}</div> : null}
        </section>
      ) : null}
      <button type="button" className="pb pb--primary" aria-expanded={open} onClick={() => setOpen(!open)} style={{ float: 'right' }}>{open ? 'Close' : 'Ask the assistant'}</button>
    </div>
  );
}
