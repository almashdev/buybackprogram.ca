'use client';
import { AppleRelayNote } from '@almash/kit/forms/relay-note';
import { useState } from 'react';
import { useKept } from '@almash/kit/forms/keep';
import type { Catalogue } from '@/server/site';
import { LeadForm, type QuoteCarry } from '@/features/forms/LeadForm';
import { PhoneBox } from '@/features/phone-box/PhoneBox';
import { track, visitorId } from '@/features/track/Beacon';
import { dayMonth } from '@/lib/dates';

// The instant estimator (same steps and progress bar as before). It reads models from the price table and asks the
// server for the quote, so the number shown is the price-table price, frozen and held for the days shown.
type Quote = { ask_us: boolean; quote_id?: string; unit_price_cents?: number; valid_until?: string; model_name?: string };
const field = 'w-full px-4 py-3 rounded-lg border border-border bg-card text-navy focus:outline-none focus:ring-2 focus:ring-amber disabled:opacity-50';
const chip = (on: boolean) => `px-4 py-3 rounded-lg border text-sm font-medium transition-all ${on ? 'border-amber bg-amber/10 text-navy' : 'border-border bg-card text-grey-text hover:border-amber/50'}`;
const QTY = [['1', 1], ['2 to 5', 2], ['6 to 9', 6]] as const;

export function Estimator({ cat, dropoff, preset, phoneBox = false }: { cat: Catalogue; dropoff: boolean; preset?: { type: string; model: string }; phoneBox?: boolean }) {
  const [a, setA] = useKept(`estimate${preset ? `-${preset.model}` : ''}`, { type: preset?.type ?? '', model: preset?.model ?? '', storage: '', locked: '', condition: '', qty: '1' });
  const { type, model, storage, locked, condition, qty } = a;
  const put = (k: keyof typeof a) => (v: string) => setA((x) => ({ ...x, [k]: v }));
  const setType = put('type'), setModel = put('model'), setStorage = put('storage'), setLocked = put('locked'), setCondition = put('condition'), setQty = put('qty');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [claim, setClaim] = useState(false);
  const [kept, setKept] = useState(false);
  const models = cat.types.find((t) => t.id === type)?.models ?? [];
  const m = models.find((x) => x.slug === model);
  const bulk = qty === 'bulk';
  const ready = !!(type && model && (bulk || (condition && locked && (storage || !m?.storages.length))));
  const progress = (type ? 1 : 0) + (model ? 1 : 0) + (storage && locked && condition ? 1 : 0);
  const reset = () => { setQuote(null); setClaim(false); setError(''); };
  async function calculate() {
    if (!ready || bulk) return;
    if (!m?.storages.length) { setQuote({ ask_us: true, model_name: m?.name }); return; }
    setBusy(true); setError('');
    try {
      const r = await fetch('/api/quote', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model, storage, condition, carrier_locked: locked === 'locked', quantity: Number(QTY.find(([l]) => l === qty)?.[1] ?? 1), vid: visitorId() }) });
      const j = (await r.json()) as Quote & { error?: string };
      if (!r.ok) setError(j.error ?? 'We could not work out a quote. Try again.');
      else { setQuote(j); track('quote_seen', { model }); }
    } catch { setError('We could not reach the server. Check your connection and try again.'); }
    setBusy(false);
  }
  const cond = cat.conditions.find((c) => c.id === condition);
  const price = quote?.unit_price_cents ? `$${Math.round(quote.unit_price_cents / 100).toLocaleString('en-CA')}` : '';
  const carry: QuoteCarry | null = quote && !quote.ask_us && quote.quote_id ? { quote_id: quote.quote_id, model_name: quote.model_name ?? '', storage, condition_label: cond?.label ?? '', price } : null;
  return (
    <div className="bg-card rounded-2xl border border-border p-6 sm:p-8 shadow-[0_4px_40px_rgba(15,27,45,0.08)]">
      <div className="flex gap-2 mb-8" aria-hidden="true">{[1, 2, 3].map((s) => <div key={s} className={`h-1 flex-1 rounded-full transition-colors ${s <= progress ? 'bg-amber' : 'bg-border'}`} />)}</div>
      <div className="grid md:grid-cols-2 gap-5">
        <div><label className="block text-sm font-medium text-navy mb-2" htmlFor="est-type">Device type</label>
          <select id="est-type" className={field} value={type} onChange={(e) => { setType(e.target.value); setModel(''); setStorage(''); reset(); }}><option value="">Select device type</option>{cat.types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
        <div><label className="block text-sm font-medium text-navy mb-2" htmlFor="est-model">Model</label>
          <select id="est-model" className={field} value={model} disabled={!type} onChange={(e) => { setModel(e.target.value); setStorage(''); reset(); }}><option value="">Select model</option>{models.map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}</select></div>
        <div><label className="block text-sm font-medium text-navy mb-2" htmlFor="est-storage">Storage</label>
          <select id="est-storage" className={field} value={storage} disabled={!m?.storages.length} onChange={(e) => { setStorage(e.target.value); reset(); }}><option value="">{m && !m.storages.length ? 'Ask us for this model' : 'Select storage'}</option>{(m?.storages ?? []).map((s) => <option key={s}>{s}</option>)}</select></div>
        <div><label className="block text-sm font-medium text-navy mb-2" htmlFor="est-lock">Carrier locked?</label>
          <select id="est-lock" className={field} value={locked} onChange={(e) => { setLocked(e.target.value); reset(); }}><option value="">Select option</option><option value="unlocked">Unlocked</option><option value="locked">Carrier locked</option></select></div>
        <fieldset className="md:col-span-2"><legend className="block text-sm font-medium text-navy mb-2">Condition</legend>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">{cat.conditions.map((c) => <button type="button" key={c.id} aria-pressed={condition === c.id} onClick={() => { setCondition(c.id); reset(); }} className={chip(condition === c.id)}>{c.label}</button>)}</div>
          {cond ? <div className="mt-3 rounded-lg bg-secondary p-4 text-sm text-grey-text"><p className="font-semibold text-navy mb-1">{cond.label}: {cond.summary}</p><ul className="list-disc pl-5 space-y-0.5">{cond.checklist.map((x) => <li key={x}>{x}</li>)}</ul></div> : null}
        </fieldset>
        <fieldset className="md:col-span-2"><legend className="block text-sm font-medium text-navy mb-2">How many devices?</legend>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">{QTY.map(([l]) => <button type="button" key={l} aria-pressed={qty === l} onClick={() => { setQty(l); reset(); }} className={chip(qty === l)}>{l}</button>)}
            <button type="button" aria-pressed={bulk} onClick={() => { setQty('bulk'); reset(); }} className={chip(bulk)}>{cat.bulk_threshold} or more (bulk)</button></div>
        </fieldset>
      </div>
      {bulk ? <a href="#business-sales" onClick={() => track('cta_click', { via: 'estimator_bulk' })} className="block text-center w-full mt-8 bg-amber text-navy font-semibold py-4 rounded-lg hover:bg-amber-light transition-colors">Request a bulk quote</a>
        : <button data-bm="primary" type="button" onClick={calculate} disabled={!ready || busy} title={!ready ? 'Answer the questions above first.' : busy ? 'One moment: this is still working.' : undefined} className="w-full mt-8 bg-amber text-navy font-semibold py-4 rounded-lg hover:bg-amber-light transition-colors disabled:opacity-50 disabled:cursor-not-allowed">{busy ? 'Working it out' : 'Get my quote'}</button>}
      {!ready && !bulk ? <p className="text-xs text-grey-text mt-2">Choose the device type, model, storage, carrier lock and condition to see your quote.</p> : null}
      {error ? <p role="alert" className="text-sm text-destructive mt-3">{error}</p> : null}
      {quote && !quote.ask_us ? (
        <div className="mt-6 bg-navy rounded-xl p-8 text-center animate-fade-up" role="status">
          <p className="text-white/60 text-xs uppercase tracking-wider mb-2">Your quote</p>
          <p className="font-[var(--font-clash)] text-amber text-4xl md:text-5xl font-bold mb-3">{price}{qty !== '1' ? <span className="text-lg text-white/70"> each</span> : null}</p>
          <p className="text-white/70 text-sm mb-6">Held until {quote.valid_until ? dayMonth(quote.valid_until) : ''}. We confirm the final offer when we inspect the device.</p>
          {!claim ? <button type="button" onClick={() => { setClaim(true); track('cta_click', { via: 'claim_offer' }); }} className="bg-amber text-navy font-semibold px-8 py-3 rounded-lg hover:bg-amber-light transition-colors">Claim this offer</button> : null}
          {!claim && !kept ? <form className="mt-5 flex flex-col sm:flex-row gap-2 justify-center" onSubmit={async (e) => { e.preventDefault(); const email = String(new FormData(e.currentTarget).get('email') ?? ''); const r = await fetch('/api/quote/keep', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ quote_id: quote.quote_id, email }) }); if (r.ok) setKept(true); else setError('That email address does not look right.'); }}>
            <label className="sr-only" htmlFor="est-keep">Email address</label><input id="est-keep" name="email" type="email" required placeholder="Email me this quote" className="px-4 py-2 rounded-lg text-navy bg-white" /><AppleRelayNote inputId="est-keep" className="text-xs text-white/80" /><button className="px-4 py-2 rounded-lg border border-white/40 text-white font-semibold">Save</button></form> : null}
          {kept ? <p className="text-white/70 text-sm mt-4">Saved. We will email you the quote.</p> : null}
          {!claim && phoneBox ? <PhoneBox quoteId={quote.quote_id} /> : null}
        </div>
      ) : null}
      {quote?.ask_us ? <div className="mt-6 rounded-xl border border-amber bg-amber/5 p-6" role="status"><p className="font-semibold text-navy mb-1">Ask us for this one</p><p className="text-sm text-grey-text mb-4">We do not have a current price online for this device. Send it to us and a person replies with an offer.</p><LeadForm kind="ask_us" modelName={[m?.name, storage].filter(Boolean).join(', ')} dropoff={dropoff} /></div> : null}
      {claim && carry ? <div className="mt-6" id="claim"><LeadForm kind="sell" quote={carry} dropoff={dropoff} /></div> : null}
    </div>
  );
}
