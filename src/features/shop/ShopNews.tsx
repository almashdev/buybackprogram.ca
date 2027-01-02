'use client';
import { AppleRelayNote } from '@almash/kit/forms/relay-note';
import { useId, useState } from 'react';
import { BotCheck } from '@/features/forms/BotCheck';
import { track } from '@/features/track/Beacon';
import { NEWS_CONSENT, NEWS_LEAD, NEWS_TITLE, tickKind, type NewsKind } from './news';

// "Tell me about new devices" on the pages of the shop: kinds, email, and the words that are kept as the record of consent.
const input = 'w-full px-4 py-3 rounded-lg border border-border bg-card text-navy focus:outline-none focus:ring-2 focus:ring-amber';
const box = 'mt-12 bg-secondary rounded-2xl border border-border p-6 sm:p-8';
export function ShopNews({ kinds, start }: { kinds: NewsKind[]; /** the kind of this page */ start?: string | null }) {
  const id = useId();
  const [picked, setPicked] = useState<'all' | string[]>(start && kinds.some((k) => k.code === start) ? [start] : 'all');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const [error, setError] = useState('');
  const [tries, setTries] = useState(0);
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), missing: string[] = [];
    if (picked !== 'all' && !picked.length) missing.push('Choose at least one kind of device.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(String(f.get('email') ?? '').trim())) missing.push('Enter your email address.');
    if (f.get('agree') !== 'on') missing.push('Tick the box so we may email you.');
    if (missing.length) { setError(missing.join(' ')); return; }
    setBusy(true); setError('');
    try {
      const r = await fetch('/api/shop-news', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: f.get('email'), kinds: picked, website: f.get('website'), turnstile: f.get('cf-turnstile-response'), path: location.pathname }) });
      const j = (await r.json()) as { ok: boolean; message: string };
      if (j.ok) { setDone(j.message); track('step', { step: 'shop_news' }); } else { setError(j.message); setTries((n) => n + 1); }
    } catch { setError('We could not reach the server. Check your connection and try again.'); }
    setBusy(false);
  }
  return (
    <section aria-labelledby={`${id}t`} className={box} id="shop-news">
      <h2 id={`${id}t`} className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-2">{NEWS_TITLE}</h2>
      {done ? <p role="status" className="rounded-lg border border-amber bg-amber/10 p-4 text-navy text-sm">{done}</p> : <>
        <p className="text-grey-text mb-5">{NEWS_LEAD}</p>
        <form onSubmit={send} onChange={() => setError('')} noValidate className="grid gap-4 max-w-[45rem]">
          <fieldset><legend className="block text-sm font-medium text-navy mb-2">Which devices?</legend>
            <div className="flex flex-wrap gap-2">{[{ code: 'all', label: 'Every kind' }, ...kinds].map((k) => { const on = k.code === 'all' ? picked === 'all' : picked !== 'all' && picked.includes(k.code);
              return <label key={k.code} className={`inline-flex items-center gap-2 min-h-11 px-4 py-2 rounded-full border text-sm text-navy cursor-pointer ${on ? 'border-amber bg-amber/10' : 'border-border bg-card'}`}><input type="checkbox" checked={on} onChange={() => setPicked((p) => tickKind(p, k.code))} />{k.label}</label>; })}</div></fieldset>
          <div><label className="block text-sm font-medium text-navy mb-2" htmlFor={`${id}e`}>Email address</label><input id={`${id}e`} name="email" type="email" autoComplete="email" maxLength={254} className={input} /><AppleRelayNote inputId={`${id}e`} className="text-xs text-gray-600" /></div>
          <div className="hidden" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
          <label className="flex items-start gap-3 text-sm text-grey-text"><input type="checkbox" name="agree" className="mt-1" /><span>{NEWS_CONSENT}</span></label>
          <BotCheck round={tries} />
          <div className="flex flex-wrap items-center gap-3"><button disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} className="border border-navy text-navy font-semibold px-5 py-3 rounded-lg disabled:opacity-60">{busy ? 'Saving' : 'Email me what is new'}</button>
            {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}</div>
        </form></>}
    </section>
  );
}
