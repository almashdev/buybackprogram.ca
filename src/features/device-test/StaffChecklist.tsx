'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { saveCheck, type CheckInput } from './actions';

export interface StaffItem { key: string; section: string; label: string; help: string | null; widget: string; choices: Array<{ id: string; label: string; outcome: string }>; blocking: boolean; photo: 'never' | 'on_fail' | 'always'; scale: boolean; mirrors: string | null }
export interface StaffResult { outcome: string; choice: string | null; value: { text?: string; number?: string }; skip_reason: string | null; doc_ids: string[]; scale_shown: boolean; retested: boolean }
interface Need { key: string; need: string }
const WORD: Record<string, string> = { pass: 'passed', fail: 'failed', skipped: 'skipped', unsupported: 'could not run on the phone', review: 'left for us to read', na: 'not on the phone' };

// The guided staff checklist: one section at a time, every check answered. A failed check takes its photo (a defect
// close-up with a ruler or coin), a check the seller's own test answered differently is tested twice, and a check is
// skipped only with a reason. The database refuses anything else; this screen only mirrors its rules.
export function StaffChecklist({ deviceId, saleId, items, results, self, missing }: { deviceId: string; saleId: string; items: StaffItem[]; results: Record<string, StaffResult>; self: Record<string, { outcome: string }> | null; missing: Need[] }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [err, setErr] = useState<{ key: string; message: string } | null>(null);
  const sections = [...new Set(items.map((i) => i.section))];
  const needs = new Map(missing.map((m) => [m.key, m.need]));
  const firstOpen = sections.find((s) => items.some((i) => i.section === s && needs.has(i.key))) ?? sections[0]!;
  const [open, setOpen] = useState(firstOpen);
  const save = (i: Omit<CheckInput, 'deviceId'>) => start(async () => {
    setErr(null);
    const r = await saveCheck({ deviceId, ...i });
    if (!r.ok) setErr({ key: i.item, message: r.message }); else router.refresh();
  });
  const upload = async (item: StaffItem, r: StaffResult | undefined, files: FileList | null) => {
    if (!files?.length) return;
    const ids = [...(r?.doc_ids ?? [])];
    for (const file of [...files].slice(0, 6)) {
      const f = new FormData(); f.set('file', file); f.set('kind', 'intake_photo'); f.set('sale_id', saleId); f.set('device_id', deviceId);
      try { const j = (await (await fetch('/api/upload', { method: 'POST', body: f })).json()) as { ok: boolean; id?: string; message?: string }; if (!j.ok || !j.id) { setErr({ key: item.key, message: j.message ?? 'The photo did not upload.' }); return; } ids.push(j.id); }
      catch { setErr({ key: item.key, message: 'The photo did not upload. Check the connection and try again.' }); return; }
    }
    // a photo-only check passes with its photo; any other check keeps its answer and gains the photo
    save({ item: item.key, outcome: r?.outcome ?? (item.widget === 'photo' ? 'pass' : undefined), choice: r?.choice ?? undefined, text: r?.value?.text, number: r?.value?.number, skipReason: r?.skip_reason ?? undefined, scaleShown: r?.scale_shown, retested: r?.retested, docIds: ids });
  };
  return (
    <div data-testid="staff-checklist">
      <nav className="ptabs" aria-label="Sections">{sections.map((s) => { const n = items.filter((i) => i.section === s && needs.has(i.key)).length; return <button key={s} type="button" aria-current={s === open ? 'page' : undefined} onClick={() => setOpen(s)}>{s}{n ? <span className="ptabs__n">{n}</span> : null}</button>; })}</nav>
      {items.filter((i) => i.section === open).map((i) => {
        const r = results[i.key]; const seller = i.mirrors ? self?.[i.mirrors] : undefined; const need = needs.get(i.key);
        const differs = !!seller && !!r && ['pass', 'fail'].includes(seller.outcome) && ['pass', 'fail'].includes(r.outcome) && seller.outcome !== r.outcome;
        const keep = { item: i.key, text: r?.value?.text, number: r?.value?.number, scaleShown: r?.scale_shown, retested: r?.retested };
        return (
          <section key={i.key} className={`pc${need ? ' pc--warn' : ''}`} data-item={i.key}>
            <h2 style={{ fontSize: '1rem' }}>{i.label}{i.blocking ? <span className="pg pg--bad" style={{ marginLeft: '.5rem' }}>must pass to buy</span> : null}</h2>
            {i.help ? <p className="pm">{i.help}</p> : null}
            {seller ? <p className="pm">The seller's own test: <b>{WORD[seller.outcome] ?? seller.outcome}</b>.</p> : null}
            {r ? <p className="pm">Answer: <b>{r.choice ? i.choices.find((c) => c.id === r.choice)?.label : r.value?.text ?? r.value?.number ?? WORD[r.outcome]}</b>{r.skip_reason ? ` (${r.skip_reason})` : ''}. {r.doc_ids.length ? <>{r.doc_ids.map((d, n) => <a key={d} href={`/files/${d}`} target="_blank" rel="noreferrer" style={{ marginRight: '.5rem' }}>Photo {n + 1}</a>)}</> : null}</p> : null}
            <div className="pf pf--inline" style={{ flexWrap: 'wrap' }}>
              {i.widget === 'confirm' ? <><button type="button" className="pb pb--primary" disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} onClick={() => save({ ...keep, outcome: 'pass' })}>Pass</button><button type="button" className="pb pb--danger" disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} onClick={() => save({ ...keep, outcome: 'fail' })}>Fail</button></> : null}
              {['text', 'imei', 'number'].includes(i.widget) ? <form className="pf pf--inline" onSubmit={(e) => { e.preventDefault(); const v = String(new FormData(e.currentTarget).get('v') ?? ''); save({ item: i.key, outcome: 'pass', ...(i.widget === 'number' ? { number: v } : { text: v }), scaleShown: r?.scale_shown, retested: r?.retested }); }}>
                <label className="sr-only" htmlFor={`v-${i.key}`}>{i.label}</label><input id={`v-${i.key}`} name="v" className="pi" defaultValue={r?.value?.text ?? r?.value?.number ?? ''} inputMode={i.widget === 'text' ? 'text' : 'numeric'} maxLength={i.widget === 'number' ? 6 : 40} style={{ width: '12rem' }} /><button className="pb pb--primary" disabled={busy} title={busy ? 'One moment: this is still working.' : undefined}>Save</button></form> : null}
              {i.choices.map((c) => <button key={c.id} type="button" className={`pb pb--${r?.choice === c.id ? 'primary' : 'ghost'}`} disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} onClick={() => save({ item: i.key, choice: c.id, scaleShown: r?.scale_shown, retested: r?.retested })}>{c.label}</button>)}
              {i.photo !== 'never' && (r || i.widget === 'photo') ? <label className="pb pb--ghost" style={{ cursor: 'pointer' }}>{i.widget === 'photo' ? 'Take the photo' : 'Add a photo'}<input type="file" accept="image/jpeg,image/png" capture="environment" multiple className="sr-only" disabled={busy} onChange={(e) => { void upload(i, r, e.target.files); e.target.value = ''; }} /></label> : null}
            </div>
            {i.scale && r?.outcome === 'fail' ? <label className="pm" style={{ display: 'block', marginTop: '.4rem' }}><input type="checkbox" checked={r.scale_shown} disabled={busy} onChange={(e) => save({ ...keep, choice: r.choice ?? undefined, outcome: r.choice ? undefined : r.outcome, scaleShown: e.target.checked })} /> A ruler or coin is in the photo for scale</label> : null}
            {differs ? <label className="pm" style={{ display: 'block', marginTop: '.4rem' }}><input type="checkbox" checked={r.retested} disabled={busy} onChange={(e) => save({ ...keep, choice: r.choice ?? undefined, outcome: r.choice ? undefined : r.outcome, retested: e.target.checked })} /> Tested a second time: the seller's own test said it {WORD[seller.outcome]}</label> : null}
            {!i.blocking ? <details style={{ marginTop: '.4rem' }}><summary className="pm" style={{ cursor: 'pointer' }}>Skip this check</summary>
              <form className="pf pf--inline" onSubmit={(e) => { e.preventDefault(); save({ item: i.key, outcome: 'skipped', skipReason: String(new FormData(e.currentTarget).get('why') ?? '') }); }}>
                <label className="sr-only" htmlFor={`w-${i.key}`}>Why it is skipped</label><input id={`w-${i.key}`} name="why" className="pi" placeholder="Why it cannot be checked" maxLength={300} /><button className="pb pb--ghost" disabled={busy} title={busy ? 'One moment: this is still working.' : undefined}>Skip with this reason</button></form></details> : null}
            {need ? <p className="pf__err">Needs {need}.</p> : null}
            {err?.key === i.key ? <p className="pf__err" role="alert">{err.message}</p> : null}
          </section>
        );
      })}
      <p className="pm">{sections.indexOf(open) + 1 < sections.length ? <button type="button" className="pb pb--ghost" onClick={() => { setOpen(sections[sections.indexOf(open) + 1]!); window.scrollTo({ top: 0 }); }}>Next section: {sections[sections.indexOf(open) + 1]}</button> : null}</p>
    </div>
  );
}
