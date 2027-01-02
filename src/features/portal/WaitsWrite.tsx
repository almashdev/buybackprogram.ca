'use client';
import { useState, useTransition } from 'react';
import { Said } from '@almash/kit/ui/said';
import type { ActState } from './actions';
import { people, type WaitsLook } from './waits';
import { writeToWaiting } from './waits-action';

/** Who gets it, the exact words for each, a tick to leave a person out, and Send. A refusal keeps every tick. */
export function WaitsWrite({ d, rows }: { d: Pick<WaitsLook, 'version' | 'night' | 'subject'>; rows: Array<{ id: string; who: string; line: string; text: string }> }) {
  const [out, setOut] = useState<string[]>([]), [said, setSaid] = useState<ActState | null>(null), [busy, go] = useTransition();
  const ids = rows.map((r) => r.id).filter((id) => !out.includes(id));
  const why = d.night ? 'It is night. Write to them in the morning.' : ids.length ? '' : 'Nobody has a tick.';
  const send = () => go(async () => setSaid(await writeToWaiting(ids, d.version)));
  return (
    <div>
      {rows.map((r, i) => (
        <div key={r.id} style={{ borderTop: '1px solid var(--p-line)', padding: '.5rem 0' }}>
          <label style={{ display: 'flex', gap: '.65rem', alignItems: 'baseline', minHeight: '2.75rem', paddingTop: '.5rem' }}><input type="checkbox" checked={!out.includes(r.id)} onChange={(e) => setOut((o) => e.target.checked ? o.filter((x) => x !== r.id) : [...o, r.id])} />
            <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}><b>{r.who}</b><br /><span className="pm">{r.line}</span></span></label>
          <details open={i === 0}><summary className="pm" style={{ cursor: 'pointer', padding: '.5rem 0' }}>The exact email</summary><p><b>{d.subject}</b></p><p style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere', margin: '.35rem 0 .5rem' }}>{r.text}</p></details>
        </div>))}
      {rows.length ? <span className="pf__end"><button type="button" className="pb pb--primary btn--sm" data-bm="primary" disabled={busy || !!why} title={why || undefined} onClick={send}>{busy ? 'Sending' : `Send to ${people(ids.length)}`}</button>
        {why ? <span className="pm">{why}</span> : said && !said.ok ? <span role="alert" className="pf__err">{said.message}</span> : null}</span> : null}
      {said?.ok ? <Said text={said.message} at={said} className="pf__ok" /> : null}
    </div>
  );
}
