'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { KeepForm, forgetKept } from '@almash/kit/forms/keep';
import { BotCheck } from '@/features/forms/BotCheck';
import { input, label } from '@/features/seller/styles';
import { partnerRef, track, visitorId } from '@/features/track/Beacon';
import { callMissing, slotDays, type CallForm, type CallPageData } from './model';

const BANDS = ['10 to 25', '26 to 50', '51 to 100', '101 to 250', 'More than 250'];
const main = 'bg-amber text-navy font-semibold px-[min(2rem,6vw)] py-4 rounded-lg hover:bg-amber-light transition-colors disabled:opacity-60';
const quiet = 'border border-border text-navy font-semibold px-6 py-3 rounded-lg hover:bg-secondary transition-colors disabled:opacity-60';

/** Pick a day, then a time of that day. Times are Toronto times, whatever clock the phone has. */
export function SlotPicker({ slots }: { slots: string[] }) {
  const id = useId(), days = slotDays(slots), [at, setAt] = useState(0), d = days[Math.min(at, days.length - 1)];
  if (!d) return null;
  return (
    <div className="space-y-5" data-testid="slots">
      <div><label className={label} htmlFor={`${id}d`}>Day</label><select id={`${id}d`} className={input} value={Math.min(at, days.length - 1)} onChange={(e) => setAt(Number(e.target.value))}>{days.map((x, i) => <option key={x.day} value={i}>{x.day}</option>)}</select></div>
      <fieldset><legend className={label}>Time (Toronto)</legend>
        <div className="grid grid-cols-2 min-[375px]:grid-cols-3 sm:grid-cols-4 gap-2 max-h-72 overflow-y-auto p-1" key={d.day}>{d.times.map((t) => <label key={t.value} className="relative block"><input type="radio" name="at" value={t.value} className="peer absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
          <span className="block text-center text-sm text-navy border border-border bg-card rounded-lg py-3 whitespace-nowrap peer-checked:bg-navy peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-amber">{t.label}</span></label>)}</div>
      </fieldset>
    </div>
  );
}

async function send(body: Record<string, unknown>): Promise<CallForm> {
  try { return (await (await fetch('/api/call', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json()) as CallForm; }
  catch { return { ok: false, message: 'We could not reach the server. Check your connection and try again. What you typed is still here.' }; }
}
const fields = (f: FormData) => Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v)]));
const Problems = ({ list }: { list: string[] }) => list.length ? <div role="alert"><ul className="text-sm text-destructive list-disc pl-5">{list.map((p) => <li key={p}>{p}</li>)}</ul></div> : null;

/** A new person: the time, who they are, and the number we call. */
export function NewCall({ p }: { p: CallPageData }) {
  const id = useId(), router = useRouter(), [busy, setBusy] = useState(false), [problems, setProblems] = useState<string[]>([]), [tries, setTries] = useState(0);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), missing = callMissing((k) => String(f.get(k) ?? '').trim(), { name: true, phone: true, email: true });
    if (missing.length) { setProblems(missing); return; }
    setBusy(true); setProblems([]);
    const q = new URLSearchParams(location.search), utm: Record<string, string> = {};
    for (const k of ['source', 'medium', 'campaign', 'term', 'content']) { const v = q.get(`utm_${k}`); if (v) utm[k] = v; }
    const ref = partnerRef(); if (ref) utm.ref = ref;
    const r = await send({ ...fields(f), turnstile: f.get('cf-turnstile-response'), path: location.pathname, referrer: document.referrer, vid: visitorId(), utm });
    if (r.ok) { forgetKept('book-call'); track('step', { step: 'call_booked' }); router.push(r.token ? `/call/${r.token}` : '/business'); return; }
    setProblems([r.message]); setTries((n) => n + 1); setBusy(false); router.refresh(); // the times may have changed
  }
  return (
    <form onSubmit={submit} noValidate className="grid grid-cols-1 sm:grid-cols-2 gap-5" data-testid="book-call">
      <KeepForm name="book-call" />
      <div className="sm:col-span-2"><SlotPicker slots={p.slots} /></div>
      <div><label className={label} htmlFor={`${id}n`}>Your name</label><input className={input} id={`${id}n`} name="name" autoComplete="name" maxLength={120} /></div>
      <div><label className={label} htmlFor={`${id}c`}>Company (optional)</label><input className={input} id={`${id}c`} name="company" autoComplete="organization" maxLength={160} /></div>
      <div><label className={label} htmlFor={`${id}p`}>Phone number we call</label><input className={input} id={`${id}p`} name="phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={40} /></div>
      <div><label className={label} htmlFor={`${id}e`}>Email address</label><input className={input} id={`${id}e`} name="email" type="email" autoComplete="email" maxLength={254} /></div>
      <div className="sm:col-span-2"><label className={label} htmlFor={`${id}dc`}>How many devices?</label><select className={input} id={`${id}dc`} name="device_count" defaultValue=""><option value="">Choose one (optional)</option>{BANDS.map((b) => <option key={b}>{b}</option>)}</select></div>
      <div className="sm:col-span-2"><label className={label} htmlFor={`${id}t`}>What should we know before the call? (optional)</label><textarea className={input} id={`${id}t`} name="note" rows={3} maxLength={500} /></div>
      <div className="hidden" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <BotCheck className="sm:col-span-2" round={tries} />
      <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center gap-4">
        <button data-bm="primary" className={`${main} sm:shrink-0`} disabled={busy} title={busy ? 'One moment: this is still working.' : undefined}>{busy ? 'Booking' : 'Book the call'}</button>
        {problems.length ? <Problems list={problems} /> : <p className="text-xs text-grey-text">We use your number and address for this call. See our <Link className="underline" href="/privacy">privacy policy</Link>.</p>}
      </div>
    </form>
  );
}

/** The private link of a lead: book, move or cancel. */
export function LinkCall({ token, p }: { token: string; p: CallPageData }) {
  const id = useId(), router = useRouter(), [busy, setBusy] = useState(''), [problems, setProblems] = useState<string[]>([]), [moving, setMoving] = useState(false), [ending, setEnding] = useState(false);
  const c = p.call;
  async function go(what: 'book' | 'move' | 'cancel', f: FormData) {
    const missing = what === 'cancel' ? [] : callMissing((k) => String(f.get(k) ?? '').trim(), { phone: what === 'book' && !p.phone_end });
    if (missing.length) { setProblems(missing); return; }
    setBusy(what); setProblems([]);
    const r = await send({ ...fields(f), do: what, token });
    setBusy('');
    if (r.ok) { setMoving(false); setEnding(false); } else setProblems([r.message]);
    router.refresh();
  }
  const on = (what: 'book' | 'move' | 'cancel') => (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); void go(what, new FormData(e.currentTarget)); };
  if (c && !moving) return (
    <div className="space-y-6">
      <div role="status" className="bg-navy rounded-xl p-6 sm:p-8" data-testid="my-call"><p className="text-white/70 text-sm mb-1">Your call</p><p className="font-[var(--font-clash)] text-amber text-2xl font-bold">{c.when}</p>
        <p className="text-white/80 text-sm mt-2">{c.with} from our team calls you on the number ending in {p.phone_end}. It takes about {p.minutes} minutes. Times are Toronto times.</p></div>
      {c.started ? <p className="text-grey-text">Your call is now. Keep your phone near you.</p> : ending ? <form onSubmit={on('cancel')} className="space-y-4"><label className={label} htmlFor={`${id}r`}>Why does it not suit you? (optional)</label><input id={`${id}r`} className={input} name="reason" maxLength={300} />
        <div className="flex flex-wrap gap-3"><button className={main} data-bm="primary" disabled={!!busy} title={busy ? 'One moment: this is still working.' : undefined}>{busy ? 'Cancelling' : 'Yes, cancel the call'}</button><button type="button" className={quiet} data-bm="ghost" onClick={() => setEnding(false)}>Keep the call</button></div><Problems list={problems} /></form>
        : <div className="flex flex-wrap gap-3">{p.slots.length ? <button type="button" className={quiet} data-bm="ghost" onClick={() => { setMoving(true); setProblems([]); }}>Move the call</button> : null}<button type="button" className={quiet} data-bm="ghost" onClick={() => { setEnding(true); setProblems([]); }}>Cancel the call</button><Problems list={problems} /></div>}
    </div>);
  if (!p.slots.length) return <NoTimes />;
  return (
    <form onSubmit={on(c ? 'move' : 'book')} noValidate className="space-y-5" data-testid="pick-call">
      {c ? <p className="text-navy">Your call is on <b>{c.when}</b>. Pick the new time.</p> : p.last ? <p className="text-grey-text">{p.last.cancelled ? `The call of ${p.last.when} is cancelled.` : `We had a call on ${p.last.when}.`} You can pick another time here.</p> : null}
      <SlotPicker slots={p.slots} />
      {c ? null : <>
        {p.phone_end ? <p className="text-grey-text text-sm">We call you on the number ending in {p.phone_end}.</p> : <div><label className={label} htmlFor={`${id}p`}>Phone number we call</label><input className={input} id={`${id}p`} name="phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={40} /></div>}
        {p.has_email ? null : <div><label className={label} htmlFor={`${id}e`}>Email address for the invite (optional)</label><input className={input} id={`${id}e`} name="email" type="email" autoComplete="email" maxLength={254} /></div>}
        <div><label className={label} htmlFor={`${id}t`}>What should we know before the call? (optional)</label><textarea className={input} id={`${id}t`} name="note" rows={3} maxLength={500} /></div></>}
      <div className="flex flex-wrap items-center gap-3"><button className={main} data-bm="primary" disabled={!!busy} title={busy ? 'One moment: this is still working.' : undefined}>{busy ? 'Saving' : c ? 'Move the call' : 'Book the call'}</button>{c ? <button type="button" className={quiet} data-bm="ghost" onClick={() => { setMoving(false); setProblems([]); }}>Keep the time</button> : null}<Problems list={problems} /></div>
    </form>);
}

export const NoTimes = () => <div className="space-y-4" data-testid="no-times"><p className="text-navy">No time is open right now. Send us a message and we call you back.</p><Link data-bm="primary" className="inline-block bg-amber text-navy font-semibold px-6 py-3 rounded-lg" href="/contact">Send a message</Link></div>;
