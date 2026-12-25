'use client';
import { useActionState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { doorAction, importPrices, type ActState } from './actions';
import { Said } from '@almash/kit/ui/said';

const START: ActState = { ok: false, message: '' };
/** A staff form: hidden fields name the door call, children are the inputs. The answer shows beside the button. */
export function ActForm({ call, name, hidden = {}, label, children, done, go, confirm, variant = 'ghost', inline, show, guide, run = doorAction }: { call: 'staff_do' | 'admin_do' | 'ops_do'; name: string; hidden?: Record<string, string>; label: string; show?: string; guide?: string;
  children?: React.ReactNode; done?: string; go?: string; confirm?: string; variant?: 'primary' | 'ghost' | 'danger'; inline?: boolean;
  /** a client part may send the form its own way (a step that waits for photos) */ run?: (s: ActState, f: FormData) => Promise<ActState> }) {
  const [state, action, pending] = useActionState(run, START);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) ref.current?.reset(); }, [state]);
  return (
    <form ref={ref} action={action} className={inline ? 'pf pf--inline' : 'pf'} translate={name.startsWith('payout') ? 'no' : undefined} onSubmit={(e) => { if (confirm && !window.confirm(confirm)) e.preventDefault(); }}>
      <input type="hidden" name="_call" value={call} /><input type="hidden" name="_name" value={name} />
      {done ? <input type="hidden" name="_done" value={done} /> : null}{go ? <input type="hidden" name="_go" value={go} /> : null}{show ? <input type="hidden" name="_show" value={show} /> : null}
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <span className="pf__end"><button className={`pb pb--${variant} btn--sm`} data-bm={variant === 'primary' ? 'primary' : variant === 'ghost' ? 'ghost' : undefined} data-guide={guide} disabled={pending} title={pending ? 'One moment: this is still working.' : undefined}>{pending ? 'Working' : label}</button>
        {state.ok ? <Said text={state.message} at={state} className="pf__ok" /> : state.message ? <span role="alert" className="pf__err">{state.message}</span> : null}</span>
    </form>
  );
}
export function ImportForm() {
  const [state, action, pending] = useActionState(importPrices, START);
  return (
    <form action={action} className="pf">
      <label className="pl" htmlFor="csv">Paste CSV (model, storage, condition, price)</label>
      <textarea id="csv" name="csv" rows={5} className="pi" placeholder={'model,storage,condition,price\niphone-13,128GB,good,305'} />
      <span className="pf__end"><button className="pb pb--ghost" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined}>{pending ? 'Importing' : 'Import prices'}</button>{state.ok ? <Said text={state.message} at={state} className="pf__ok" /> : state.message ? <span role="alert" className="pf__err">{state.message}</span> : null}</span>
    </form>
  );
}
/** Reloads the page's data when one of its topics changed (new lead, claimed lead, new alert). Slower when the tab is hidden. */
export function Live({ topics }: { topics: string[] }) {
  const router = useRouter();
  useEffect(() => {
    let last = ''; let stop = false;
    const run = async () => {
      if (stop || document.hidden) return;
      try { const r = await fetch(`/api/live?t=${topics.join(',')}`, { cache: 'no-store' }); if (!r.ok || document.querySelector('[data-testid="error-panel"]')) return; const sig = await r.text(); if (last && sig !== last) router.refresh(); last = sig; } catch { /* next round */ }
    };
    void run(); const t = setInterval(run, 15_000);
    return () => { stop = true; clearInterval(t); };
  }, [router, topics]);
  return null;
}
