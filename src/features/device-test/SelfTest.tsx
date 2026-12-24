'use client';
import { useCallback, useState } from 'react';
import { caps as readCaps, type Caps, type Env } from '@/portable/checklist/sensors';
import { Widget, type Report, type TestItem } from './widgets';

type Res = Record<string, { outcome: string; choice?: string | null }>;
export interface SelfGrade { counts: { pass: number; fail: number; skipped: number; not_possible: number }; failed: Array<{ key: string; label: string }>; skipped: Array<{ key: string; label: string; reason: string }> }
const TONE: Record<string, [string, string]> = { pass: ['Passed', 'text-emerald-700'], na: ['Not on this phone', 'text-grey-text'], fail: ['Failed', 'text-destructive'], skipped: ['Skipped', 'text-amber-dark'], unsupported: ['Could not run here', 'text-grey-text'], review: ['We will read it', 'text-grey-text'] };
const btn = 'bg-amber text-navy font-semibold px-6 py-3 rounded-lg disabled:opacity-60';

// The seller's self-test, run on the phone being sold. One test at a time, each answer saved as it is given, so a
// closed tab loses nothing. Every test can be skipped, with a reason; skipped and failed tests show on the sale.
export function SelfTest({ token, modelName, items, initial, finished }: { token: string; modelName: string; items: TestItem[]; initial: Res; finished: SelfGrade | null }) {
  const [results, setResults] = useState<Res>(initial);
  const next = useCallback((r: Res, from = 0) => { for (let k = from; k < items.length; k++) if (!r[items[k]!.key]) return k; for (let k = 0; k < from; k++) if (!r[items[k]!.key]) return k; return items.length; }, [items]);
  const [at, setAt] = useState(() => next(initial));
  const [caps, setCaps] = useState<Caps | null>(null);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [end, setEnd] = useState<SelfGrade | null>(finished);
  const [reason, setReason] = useState('');
  const resumed = Object.keys(initial).length > 0;

  const post = useCallback(async (body: Record<string, unknown>) => {
    const r = await fetch('/api/device-test', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, ...body }) });
    return (await r.json()) as { ok: boolean; message?: string; grade?: SelfGrade };
  }, [token]);
  const item = items[at];
  const done = useCallback(async (r: Report) => {
    if (!item || busy) return;
    setErr('');
    let outcome = r.saved ?? r.outcome ?? item.choices.find((c) => c.id === r.choice)?.outcome ?? 'pass';
    if (!r.saved) {
      setBusy(true);
      try { const a = await post({ item: item.key, outcome: r.outcome, choice: r.choice, value: r.value, skip_reason: r.skip_reason }); if (!a.ok) { setErr(a.message ?? 'That did not save. Try again.'); setBusy(false); return; } }
      catch { setErr('That did not save. Check the connection and try again.'); setBusy(false); return; }
      setBusy(false);
    } else outcome = r.saved;
    const all = { ...results, [item.key]: { outcome, choice: r.choice } };
    setResults(all); setReason(''); setAt(next(all, at + 1));
  }, [item, busy, post, results, next, at]);
  const finish = async () => {
    setBusy(true); setErr('');
    try { const a = await post({ finish: true }); if (a.ok && a.grade) setEnd(a.grade); else setErr(a.message ?? 'That did not send. Try again.'); } catch { setErr('That did not send. Check the connection and try again.'); }
    setBusy(false);
  };

  if (end) return (
    <section className="rounded-xl border border-border bg-card p-6 space-y-4" data-testid="self-test-done">
      <h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold">Your results are with us</h2>
      <p className="text-navy" data-testid="counts">{end.counts.pass} passed, {end.counts.fail} failed, {end.counts.skipped} skipped{end.counts.not_possible ? `, ${end.counts.not_possible} this browser could not run` : ''}.</p>
      {end.failed.length ? <div><p className="text-sm font-semibold text-destructive">Failed</p><ul className="list-disc pl-5 text-sm text-navy">{end.failed.map((f) => <li key={f.key}>{f.label}</li>)}</ul></div> : null}
      {end.skipped.length ? <div><p className="text-sm font-semibold text-navy">Skipped</p><ul className="list-disc pl-5 text-sm text-navy">{end.skipped.map((f) => <li key={f.key}>{f.label}: {f.reason}</li>)}</ul></div> : null}
      <p className="text-sm text-grey-text">Your sale page now shows these results. We run the same tests when the phone arrives. You can close this page.</p>
    </section>
  );
  if (!caps) return (
    <section className="rounded-xl border border-border bg-card p-6 space-y-4">
      <p className="text-navy">This page tests the {modelName} it is open on: the screen, sound, cameras, sensors, connections, charging and battery. It takes about eight minutes and asks for the camera, the microphone and location as it goes.</p>
      <ul className="list-disc pl-5 text-sm text-grey-text space-y-1"><li>Have the charger, and wired headphones if the phone has a jack.</li><li>Each answer is saved as you give it. You can stop and come back with the same link.</li><li>A test you cannot do can be skipped with a reason. Skipped and failed tests show on your sale.</li></ul>
      <button type="button" className={btn} data-testid="begin" onClick={() => setCaps(readCaps(window as unknown as Env))}>{resumed ? 'Carry on with the tests' : 'Start the tests'}</button>
    </section>
  );
  if (!item) return (
    <section className="rounded-xl border border-border bg-card p-6 space-y-4" data-testid="summary">
      <h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold">Check your answers</h2>
      <ul className="divide-y divide-border">{items.map((i, k) => { const r = results[i.key]; const [word, tone] = TONE[r?.outcome ?? ''] ?? ['Not done', 'text-grey-text']; return <li key={i.key} className="py-2 flex items-center justify-between gap-3 text-sm"><span className="text-navy">{i.label}</span><span className="flex items-center gap-3 shrink-0"><span className={`font-semibold ${tone}`}>{word}</span><button type="button" className="underline text-navy" onClick={() => setAt(k)}>Again</button></span></li>; })}</ul>
      <div className="flex flex-wrap items-center gap-3"><button type="button" className={btn} data-testid="finish" disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} onClick={finish}>{busy ? 'Sending' : 'Send my results'}</button>{err ? <p role="alert" className="text-sm text-destructive">{err}</p> : null}</div>
    </section>
  );
  return (
    <section className="rounded-xl border border-border bg-card p-6 space-y-5" data-testid="step" data-item={item.key}>
      <div><p className="text-xs uppercase tracking-wider text-grey-text">{item.section}. Test {at + 1} of {items.length}</p>
        <div className="h-1.5 rounded bg-secondary mt-2" role="progressbar" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={Object.keys(results).length} aria-label="Tests done"><div className="h-1.5 rounded bg-amber" style={{ width: `${(Object.keys(results).length / items.length) * 100}%` }} /></div></div>
      <h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold">{item.label}</h2>
      {item.help ? <p className="text-sm text-grey-text">{item.help}</p> : null}
      <Widget key={item.key} item={item} caps={caps} token={token} done={(r) => void done(r)} />
      {err ? <p role="alert" className="text-sm text-destructive" data-testid="error">{err}</p> : null}
      <details key={`skip-${item.key}`} className="text-sm"><summary className="cursor-pointer underline text-grey-text" data-testid="skip-open">Skip this test</summary>
        <div className="mt-3 space-y-2"><label className="block text-sm font-medium text-navy" htmlFor="skip-reason">Why are you skipping it?</label>
          <input id="skip-reason" className="w-full px-4 py-3 rounded-lg border border-border bg-card text-navy" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} data-testid="skip-reason" />
          <button type="button" className="border border-navy text-navy font-semibold px-5 py-2.5 rounded-lg disabled:opacity-60" data-testid="skip" disabled={busy || reason.trim().length < 5} title={busy ? 'One moment: this is still working.' : reason.trim().length < 5 ? 'Write the reason first (5 characters or more).' : undefined} onClick={() => void done({ outcome: 'skipped', skip_reason: reason.trim() })}>Skip with this reason</button></div></details>
      <p className="text-sm"><button type="button" className="underline text-grey-text" onClick={() => setAt(items.length)}>See all tests</button></p>
    </section>
  );
}
