'use client';
import { AppleRelayNote } from '@almash/kit/forms/relay-note';
import { useId, useState } from 'react';
import { BotCheck } from '@/features/forms/BotCheck';
import { track } from '@/features/track/Beacon';
import { WATCH_CONSENT } from '@/lib/quote-list';

// "Tell me when this price goes up": email, device, storage, condition. The tick box holds the exact words that are kept
// as the record of consent, apart from any consent for offers. Only devices with a price today can be watched.
export interface WatchDevice { model: string; name: string; storages: string[] }
export interface WatchStart { model: string; storage: string; condition: string }
const input = 'w-full px-4 py-3 rounded-lg border border-border bg-card text-navy focus:outline-none focus:ring-2 focus:ring-amber';
const label = 'block text-sm font-medium text-navy mb-2';
const showIt = (el: HTMLElement | null) => el?.scrollIntoView({ block: 'center' });
export function PriceWatch({ devices, conditions, start }: { devices: WatchDevice[]; conditions: Array<{ id: string; label: string }>; start?: Partial<WatchStart> }) {
  const id = useId();
  const [model, setModel] = useState(start?.model ?? devices[0]?.model ?? '');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const [error, setError] = useState('');
  const [tries, setTries] = useState(0);
  const d = devices.find((x) => x.model === model) ?? devices[0];
  if (!d?.storages.length) return null;
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(String(f.get('email') ?? '').trim())) { setError('Enter your email address.'); return; }
    if (f.get('agree') !== 'on') { setError('Tick the box so we may email you about this price.'); return; }
    setBusy(true); setError('');
    try {
      const r = await fetch('/api/price-watch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: f.get('email'), model, storage: f.get('storage'), condition: f.get('condition'), website: f.get('website'), turnstile: f.get('cf-turnstile-response'), path: location.pathname }) });
      const j = (await r.json()) as { ok: boolean; message: string };
      if (j.ok) { setDone(j.message); track('step', { step: 'price_watch' }); } else { setError(j.message); setTries((n) => n + 1); }
    } catch { setError('We could not reach the server. Check your connection and try again.'); }
    setBusy(false);
  }
  if (done) return <div role="status" ref={showIt} className="rounded-lg border border-amber bg-amber/10 p-4 text-navy text-sm"><p>{done}</p><button type="button" className="underline mt-2" onClick={() => setDone('')}>Watch another price</button></div>;
  return (
    <form onSubmit={send} noValidate className="grid sm:grid-cols-2 gap-4">
      {devices.length > 1 ? <div className="sm:col-span-2"><label className={label} htmlFor={`${id}m`}>Device</label><select id={`${id}m`} className={input} value={model} onChange={(e) => setModel(e.target.value)}>{devices.map((x) => <option key={x.model} value={x.model}>{x.name}</option>)}</select></div> : null}
      <div><label className={label} htmlFor={`${id}s`}>Storage</label><select id={`${id}s`} key={d.model} name="storage" className={input} defaultValue={start?.model === d.model ? start.storage : undefined}>{d.storages.map((s) => <option key={s}>{s}</option>)}</select></div>
      <div><label className={label} htmlFor={`${id}c`}>Condition</label><select id={`${id}c`} name="condition" className={input} defaultValue={start?.condition ?? 'good'}>{conditions.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></div>
      <div className="sm:col-span-2"><label className={label} htmlFor={`${id}e`}>Email address</label><input id={`${id}e`} name="email" type="email" autoComplete="email" maxLength={254} className={input} /><AppleRelayNote inputId={`${id}e`} className="text-xs text-gray-600" /></div>
      <div className="hidden" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <label className="sm:col-span-2 flex items-start gap-3 text-sm text-grey-text"><input type="checkbox" name="agree" /><span>{WATCH_CONSENT}</span></label>
      <BotCheck className="sm:col-span-2" round={tries} />
      <div className="sm:col-span-2 flex flex-wrap items-center gap-3"><button disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} className="border border-navy text-navy font-semibold px-5 py-3 rounded-lg disabled:opacity-60">{busy ? 'Saving' : 'Tell me when it goes up'}</button>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}</div>
    </form>
  );
}
