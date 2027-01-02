'use client';
import { AppleRelayNote } from '@almash/kit/forms/relay-note';
import { KeepForm, forgetKept } from '@almash/kit/forms/keep';
import { CaptureForm, captureSent } from '@almash/kit/leads/capture';
import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import type { QuoteRef } from '@/lib/quote-list';
import { BotCheck } from './BotCheck';
import { partnerRef, savedBonus, track, visitorId } from '@/features/track/Beacon';

// One form for every public enquiry: sell request, bulk enquiry, contact, "ask us" for a model with no price, and a
// request to buy a device from the shop (item: its shop number; the device and price come from the shop row).
// It lists what is missing beside the send button, keeps what was typed, and shows the server's refusal in plain words.
export type LeadKind = 'sell' | 'bulk' | 'contact' | 'ask_us' | 'buy';
export interface QuoteCarry { quote_id: string; model_name: string; storage: string; condition_label: string; price: string }
/** A device list carried into the form: which devices, and its summary line. Prices are held by the database. */
export interface ListCarry { items: QuoteRef[]; summary: string }
const input = 'w-full min-w-0 px-[min(1rem,4vw)] py-3 rounded-lg border border-border bg-card text-navy focus:outline-none focus:ring-2 focus:ring-amber';
const label = 'block text-sm font-medium text-navy mb-2';
/** The answer takes the place of a long form: bring it into view. */
const showIt = (el: HTMLElement | null) => el?.scrollIntoView({ block: 'center' });
const HEARD = ['Google search', 'A friend or family member', 'Social media', 'An ad', 'I sold to you before', 'Other'];
const BANDS = ['10 to 25', '26 to 50', '51 to 100', '101 to 250', 'More than 250'];

export function LeadForm({ kind, quote, list, modelName, item, pick, dropoff = true, onSent }: { kind: LeadKind; quote?: QuoteCarry | null; list?: ListCarry | null; modelName?: string; item?: string; /** the kind we picked the device for (0159) */ pick?: string; dropoff?: boolean; onSent?: () => void }) {
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [done, setDone] = useState<{ token: string; mailed: boolean } | null>(null);
  const started = useRef(false), keep = item ? `lead-${kind}-${item}` : `lead-${kind}`;
  const [tries, setTries] = useState(0);
  // a prize code won in the game on this device fills the bonus field
  useEffect(() => { const el = form.current?.elements.namedItem('bonus_code'); if (el instanceof HTMLInputElement && !el.value) el.value = savedBonus(); }, []);
  const need = (f: FormData): string[] => {
    const out: string[] = [];
    const v = (k: string) => String(f.get(k) ?? '').trim();
    if (!v('name')) out.push('Your name');
    if (!v('email') && !v('phone')) out.push('An email address or a phone number');
    if (kind === 'bulk' && !v('company')) out.push('Company name');
    if ((kind === 'sell' || kind === 'ask_us') && !quote && !list && !v('model_name')) out.push('Device model');
    if (kind === 'contact' && !v('message')) out.push('Your message');
    return out;
  };
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const missing = need(f);
    if (missing.length) { setProblems(missing.map((m) => `${m} is missing.`)); return; }
    setBusy(true); setProblems([]);
    const q = new URLSearchParams(location.search);
    const utm: Record<string, string> = {};
    for (const k of ['source', 'medium', 'campaign', 'term', 'content']) { const v = q.get(`utm_${k}`); if (v) utm[k] = v; }
    const ref = partnerRef(); if (ref) utm.ref = ref;
    const body = { ...Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v)])), kind, item, pick, quote_id: quote?.quote_id, items: list?.items, consent_marketing: f.get('consent_marketing') === 'on', turnstile: f.get('cf-turnstile-response'),
      path: location.pathname, vid: visitorId(), referrer: document.referrer, utm, ...(quote ? { model_name: quote.model_name, storage: quote.storage, condition_label: quote.condition_label } : {}) };
    try {
      const r = await fetch('/api/lead', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const j = (await r.json()) as { ok: boolean; token?: string; message?: string };
      if (j.ok) { captureSent(kind); forgetKept(keep); setDone({ token: j.token ?? '', mailed: !!String(f.get('email') ?? '').trim() }); track('step', { step: `${kind}_sent` }); onSent?.(); }
      else { setProblems([j.message ?? 'That did not go through. Try again.']); setTries((n) => n + 1); }
    } catch { setProblems(['We could not reach the server. Check your connection and try again. What you typed is still here.']); }
    setBusy(false);
  }
  if (done) return (
    <div role="status" data-form-done="" ref={showIt} className="bg-navy rounded-xl p-8 text-center">
      <p className="font-[var(--font-clash)] text-amber text-2xl font-bold mb-2">Thank you. We have it.</p>
      <p className="text-white/70 text-sm mb-4">{done.mailed ? 'A confirmation is on its way to your email. ' : ''}A person replies soon.</p>
      {done.token && kind !== 'contact' && kind !== 'buy' ? <a data-bm="primary" className="inline-block bg-amber text-navy font-semibold px-6 py-3 rounded-lg" href={`/my-request/${done.token}`}>See your request</a> : null}
    </div>
  );
  return (
    <form ref={form} onSubmit={send} noValidate onFocus={() => { if (!started.current) { started.current = true; track('form_started', { type: kind }); } }} className="grid grid-cols-1 sm:grid-cols-2 gap-5">
      <KeepForm name={keep} /><CaptureForm form={kind} />
      {quote ? <p className="sm:col-span-2 rounded-lg bg-amber/10 border border-amber px-4 py-3 text-navy text-sm"><b>{quote.price}</b> for your {quote.model_name}, {quote.storage}, {quote.condition_label}. This quote is carried into your request.</p> : null}
      {list ? <p className="sm:col-span-2 rounded-lg bg-amber/10 border border-amber px-4 py-3 text-navy text-sm">{list.summary}</p> : null}
      <div><label className={label} htmlFor={`${id}n`}>Your name</label><input className={input} id={`${id}n`} name="name" autoComplete="name" maxLength={120} /></div>
      {kind === 'bulk' ? <div><label className={label} htmlFor={`${id}c`}>Company name</label><input className={input} id={`${id}c`} name="company" autoComplete="organization" maxLength={160} /></div> : null}
      <div><label className={label} htmlFor={`${id}e`}>Email address</label><input className={input} id={`${id}e`} name="email" type="email" autoComplete="email" maxLength={254} /><AppleRelayNote inputId={`${id}e`} className="text-xs text-gray-600" /></div>
      <div><label className={label} htmlFor={`${id}p`}>Phone number</label><input className={input} id={`${id}p`} name="phone" type="tel" autoComplete="tel" maxLength={40} /></div>
      {(kind === 'sell' || kind === 'ask_us') && !quote && !list ? <div><label className={label} htmlFor={`${id}m`}>Device model</label><input className={input} id={`${id}m`} name="model_name" defaultValue={modelName} placeholder="iPhone 13 Pro, 256GB" maxLength={80} /></div> : null}
      {kind === 'sell' ? <div><label className={label} htmlFor={`${id}b`}>Bonus code (optional)</label><input className={input} id={`${id}b`} name="bonus_code" autoCapitalize="characters" maxLength={24} /></div> : null}
      {kind === 'sell' ? <div><label className={label} htmlFor={`${id}r`}>How will you send it?</label><select className={input} id={`${id}r`} name="route" defaultValue="mail"><option value="mail">Mail it in (prepaid label)</option>{dropoff ? <option value="dropoff">Drop it off</option> : null}</select></div> : null}
      {kind === 'bulk' && !list ? <><div><label className={label} htmlFor={`${id}dc`}>How many devices?</label><select className={input} id={`${id}dc`} name="device_count">{BANDS.map((b) => <option key={b}>{b}</option>)}</select></div>
        <div><label className={label} htmlFor={`${id}dt`}>Device types</label><input className={input} id={`${id}dt`} name="device_types" placeholder="iPhones, iPads" maxLength={200} /></div></> : null}
      <div className={kind === 'bulk' || (kind !== 'contact' && kind !== 'buy' && !quote && !list) ? 'sm:col-span-2' : undefined}><label className={label} htmlFor={`${id}h`}>How did you hear about us?</label><select className={input} id={`${id}h`} name="heard_from" defaultValue=""><option value="">Choose one (optional)</option>{HEARD.map((h) => <option key={h}>{h}</option>)}</select></div>
      <div className="sm:col-span-2"><label className={label} htmlFor={`${id}msg`}>{kind === 'contact' ? 'Your message' : 'Anything we should know? (optional)'}</label><textarea className={input} id={`${id}msg`} name="message" rows={3} maxLength={4000} /></div>
      <div className="hidden" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <label className="sm:col-span-2 flex items-start gap-3 text-sm text-grey-text"><input type="checkbox" name="consent_marketing" /><span>Send me BuyBack Program offers and price updates by email. You can unsubscribe in one click at any time.</span></label>
      <BotCheck className="sm:col-span-2" round={tries} />
      <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center gap-4">
        <button data-bm="primary" type="submit" disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} className="bg-amber text-navy font-semibold px-[min(2rem,6vw)] py-4 sm:shrink-0 rounded-lg hover:bg-amber-light transition-colors disabled:opacity-60">{busy ? 'Sending' : kind === 'sell' ? 'Send my sell request' : kind === 'bulk' ? 'Request a bulk quote' : kind === 'buy' ? 'Ask to buy this device' : 'Send'}</button>
        {problems.length ? <div role="alert"><ul className="text-sm text-destructive list-disc pl-5">{problems.map((p) => <li key={p}>{p}</li>)}</ul></div> : <p className="text-xs text-grey-text">We reply by email or phone. See our <Link className="underline" href="/privacy">privacy policy</Link>.</p>}
      </div>
    </form>
  );
}
