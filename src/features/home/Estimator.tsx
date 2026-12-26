'use client';
import { AppleRelayNote } from '@almash/kit/forms/relay-note';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useKept } from '@almash/kit/forms/keep';
import type { Catalogue } from '@/server/site';
import { LeadForm } from '@/features/forms/LeadForm';
import { PhoneBox } from '@/features/phone-box/PhoneBox';
import { ListPanel, cash } from '@/features/quote/ListPanel';
import { PriceWatch } from '@/features/quote/PriceWatch';
import { track, visitorId } from '@/features/track/Beacon';
import { dayMonth } from '@/lib/dates';
import { cleanItems, leadKindOf, MAX_COUNT, refOf, type QuoteList, type QuoteRef } from '@/lib/quote-list';

// The instant estimator (same steps and progress bar as before). It reads models from the price table and asks the
// server for every price, so each number shown is the price-table price, frozen and held for the days shown. A quote is
// a list: one device, or several of different models. The list is kept in this browser (which devices, never a price),
// so a refresh brings it back priced by the server.
const KEY = 'bb_quote_list';
const readSaved = (): QuoteRef[] => { try { return cleanItems(JSON.parse(localStorage.getItem(KEY) ?? 'null')) ?? []; } catch { return []; } };
const save = (refs: QuoteRef[]) => { try { if (refs.length) localStorage.setItem(KEY, JSON.stringify(refs)); else localStorage.removeItem(KEY); } catch { /* private mode: the list lasts for this visit */ } };
type Answer = { list: QuoteList } | { error: string; refused: boolean };
async function priceList(items: QuoteRef[]): Promise<Answer> {
  try {
    const r = await fetch('/api/quote/list', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ items, vid: visitorId() }) });
    const j = (await r.json()) as QuoteList & { error?: string };
    return r.ok ? { list: j } : { error: j.error ?? 'We could not work out a quote. Try again.', refused: r.status === 400 };
  } catch { return { error: 'We could not reach the server. Check your connection and try again.', refused: false }; }
}

const field = 'w-full min-w-0 px-[min(1rem,4vw)] py-3 rounded-lg border border-border bg-card text-navy focus:outline-none focus:ring-2 focus:ring-amber disabled:opacity-50';
const label = 'block text-sm font-medium text-navy mb-2';
const chip = (on: boolean) => `min-w-0 break-words px-[min(1rem,4vw)] py-3 rounded-lg border text-sm text-left transition-all ${on ? 'border-amber bg-amber/10 text-navy' : 'border-border bg-card text-grey-text hover:border-amber/50'}`;
const step = 'shrink-0 w-[min(3rem,56px)] h-[min(3rem,56px)] rounded-lg border border-border bg-card text-navy text-xl font-semibold disabled:opacity-40';
const cta = 'bg-amber text-navy font-semibold px-[min(2rem,6vw)] py-3 rounded-lg hover:bg-amber-light transition-colors';

export function Estimator({ cat, dropoff, preset, phoneBox = false }: { cat: Catalogue; dropoff: boolean; preset?: { type: string; model: string; storage?: string; condition?: string }; phoneBox?: boolean }) {
  const blank = { type: preset?.type ?? '', model: preset?.model ?? '', storage: preset?.storage ?? '', locked: '', condition: preset?.condition ?? '', qty: 1 };
  const [a, setA] = useKept(`estimate${preset ? `-${preset.model}` : ''}`, blank);
  const { type, model, storage, locked, condition, qty } = a;
  const put = <K extends keyof typeof a>(k: K) => (v: (typeof a)[K]) => setA((x) => ({ ...x, [k]: v }));
  const setType = put('type'), setModel = put('model'), setStorage = put('storage'), setLocked = put('locked'), setCondition = put('condition');
  const setQty = (v: number | ((n: number) => number)) => setA((x) => ({ ...x, qty: typeof v === 'function' ? v(x.qty) : v }));
  const [list, setList] = useState<QuoteList | null>(null);
  const [editing, setEditing] = useState<number | null>(null); // the line being changed
  const [open, setOpen] = useState(true); // the questions; closed once a quote is there
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [claim, setClaim] = useState(false);
  const [sent, setSent] = useState(false);
  const [kept, setKept] = useState(false);
  const panel = useRef<HTMLDivElement>(null), first = useRef<HTMLSelectElement>(null);
  const presetModel = preset?.model;

  // the list of an earlier visit, priced again by the server
  useEffect(() => {
    const refs = readSaved();
    if (!refs.length) return;
    let live = true;
    void priceList(refs).then((a) => {
      if (!live) return;
      if ('list' in a) { setList(a.list); setError(''); save(a.list.lines.map(refOf)); if (!presetModel || a.list.lines.some((l) => l.model === presetModel)) setOpen(false); }
      else if (a.refused) { save([]); setError('Your saved list could not be opened. Please add the devices again.'); }
      else setError(`Your saved list is safe. ${a.error}`);
    });
    return () => { live = false; };
  }, [presetModel, retry]);

  const models = cat.types.find((t) => t.id === type)?.models ?? [];
  const m = models.find((x) => x.slug === model);
  const sizes = m?.storages.length ? m.storages : m?.sizes ?? []; // no price yet: the size still goes with the question
  const ready = !!(type && model && condition && locked && (storage || (m && !sizes.length)));
  const progress = !open ? 3 : (type ? 1 : 0) + (model ? 1 : 0) + (storage && locked && condition ? 1 : 0);
  const refs = list?.lines.map(refOf) ?? [];

  async function apply(items: QuoteRef[], after?: () => void) {
    if (!items.length) { save([]); setList(null); setClaim(false); setOpen(true); setEditing(null); setError(''); return; }
    setBusy(true); setError('');
    const a = await priceList(items);
    setBusy(false);
    if (!('list' in a)) { setError(a.error); return; }
    setList(a.list); save(a.list.lines.map(refOf)); setKept(false); after?.();
  }
  function add() {
    if (!ready) return;
    const line: QuoteRef = { model, storage: storage || null, condition, carrier_locked: locked === 'locked', quantity: qty };
    void apply(editing === null ? [...refs, line] : refs.map((r, i) => (i === editing ? line : r)), () => {
      setOpen(false); setEditing(null); track('quote_seen', { model });
      setTimeout(() => panel.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 50);
    });
  }
  function ask(line: QuoteRef | null, i: number | null) { // open the questions: empty for one more device, or filled in to change a line
    if (line) setType(cat.types.find((t) => t.models.some((x) => x.slug === line.model))?.id ?? '');
    setModel(line?.model ?? ''); setStorage(line?.storage ?? ''); setCondition(line?.condition ?? ''); setLocked(line ? (line.carrier_locked ? 'locked' : 'unlocked') : ''); setQty(line?.quantity ?? 1);
    setEditing(i); setOpen(true); setError('');
    setTimeout(() => first.current?.focus(), 50);
  }
  const cond = cat.conditions.find((c) => c.id === condition);
  const kind = list ? leadKindOf(list) : 'sell';
  const only = list?.lines.length === 1 ? list.lines[0]! : null;
  const watchable = (list?.lines ?? []).filter((l) => l.unit_price_cents && l.storage);
  const total = list?.total_cents ? cash(list.total_cents) : '';
  const some = list && list.ask_us_devices > 0 && total ? ` ${list.ask_us_devices === 1 ? 'One device has' : `${list.ask_us_devices} devices have`} no price online yet: a person prices ${list.ask_us_devices === 1 ? 'it' : 'them'} for you, and ${list.ask_us_devices === 1 ? 'it is' : 'they are'} not in the total.` : '';
  const summary = !list ? '' : kind === 'bulk' ? `Your list of ${list.devices} devices${total ? `, ${total} at today's prices,` : ''} goes with this request, so you do not type it again.${some}`
    : kind === 'ask_us' ? `${list.title}. We send you an offer for ${list.devices === 1 ? 'it' : 'them'}.` : `${total} for your ${list.title}${only ? `, ${[only.storage, only.condition_label].filter(Boolean).join(', ')}` : ''}. This quote is carried into your request.${some}`;
  return (
    <div className="bg-card rounded-2xl border border-border p-[min(1.5rem,6vw)] sm:p-8 shadow-[0_4px_40px_rgba(15,27,45,0.08)]">
      <div className="flex gap-2 mb-8" aria-hidden="true">{[1, 2, 3].map((s) => <div key={s} className={`h-1 flex-1 rounded-full transition-colors ${s <= progress ? 'bg-amber' : 'bg-border'}`} />)}</div>
      {open && !sent ? <>
        {list ? <p className="font-semibold text-navy mb-4">{editing === null ? 'Add another device' : `Change ${list.lines[editing]?.model_name ?? 'this device'}`}</p> : null}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div><label className={label} htmlFor="est-type">Device type</label>
            <select ref={first} id="est-type" className={field} value={type} onChange={(e) => { setType(e.target.value); setModel(''); setStorage(''); }}><option value="">Select device type</option>{cat.types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
          <div><label className={label} htmlFor="est-model">Model</label>
            <select id="est-model" className={field} value={model} disabled={!type} onChange={(e) => { setModel(e.target.value); setStorage(''); }}><option value="">Select model</option>{models.map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}</select></div>
          <div><label className={label} htmlFor="est-storage">Storage</label>
            <select id="est-storage" className={field} value={storage} disabled={!sizes.length} onChange={(e) => setStorage(e.target.value)}><option value="">{m && !sizes.length ? 'Ask us for this model' : 'Select storage'}</option>{sizes.map((s) => <option key={s}>{s}</option>)}</select></div>
          <div><label className={label} htmlFor="est-lock">Carrier locked?</label>
            <select id="est-lock" className={field} value={locked} onChange={(e) => setLocked(e.target.value)}><option value="">Select option</option><option value="unlocked">Unlocked</option><option value="locked">Carrier locked</option></select></div>
          <fieldset className="min-w-0 md:col-span-2"><legend className={label}>Condition</legend>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(7.5rem,100%),1fr))] md:grid-cols-4 gap-3">{cat.conditions.map((c) => <button type="button" key={c.id} aria-pressed={condition === c.id} onClick={() => setCondition(c.id)} className={chip(condition === c.id)}><span className="block font-semibold text-navy">{c.label}</span><span className="block text-xs mt-1">{c.summary}</span></button>)}</div>
            {cond ? <div className="mt-3 rounded-lg bg-secondary p-4 text-sm text-grey-text"><p className="font-semibold text-navy mb-1">{cond.label} means</p><ul className="list-disc pl-5 space-y-0.5">{cond.checklist.map((x) => <li key={x}>{x}</li>)}</ul></div> : null}
            <details className="mt-3 text-sm text-grey-text"><summary className="cursor-pointer underline text-navy py-2.5">Not sure? Compare the conditions</summary>
              <div className="grid sm:grid-cols-2 gap-4 mt-3">{cat.conditions.map((c) => <div key={c.id}><p className="font-semibold text-navy mb-1">{c.label}</p><ul className="list-disc pl-5 space-y-0.5">{c.checklist.map((x) => <li key={x}>{x}</li>)}</ul></div>)}</div></details>
          </fieldset>
          <div className="md:col-span-2"><label className={label} htmlFor="est-qty">How many like this?</label>
            <div className="flex items-center gap-2"><button type="button" className={step} aria-label="One fewer" disabled={qty <= 1} title={qty <= 1 ? 'One is the fewest.' : undefined} onClick={() => setQty((n) => Math.max(1, n - 1))}>-</button>
              <input id="est-qty" type="number" inputMode="numeric" min={1} max={MAX_COUNT} value={qty || ''} onChange={(e) => setQty(Math.min(MAX_COUNT, Math.max(0, Math.trunc(Number(e.target.value)) || 0)))} onBlur={() => setQty((n) => n || 1)} className={`${field} !w-[min(6rem,112px)] text-center`} />
              <button type="button" className={step} aria-label="One more" onClick={() => setQty((n) => Math.min(MAX_COUNT, n + 1))}>+</button></div>
            <p className="text-xs text-grey-text mt-2">Different models? Add them one by one to the same quote. From {cat.bulk_threshold} devices our business team makes one offer for the lot. <Link className="underline" href="/#business-sales" onClick={() => track('cta_click', { via: 'estimator_bulk' })}>Request a bulk quote</Link> if you have no list yet.</p></div>
        </div>
        <button data-bm="primary" type="button" onClick={add} disabled={!ready || !qty || busy} title={!ready ? 'Answer the questions above first.' : busy ? 'One moment: this is still working.' : undefined} className="w-full mt-8 bg-amber text-navy font-semibold py-4 rounded-lg hover:bg-amber-light transition-colors disabled:opacity-50 disabled:cursor-not-allowed">{busy ? 'Working it out' : !list ? 'Get my quote' : editing === null ? 'Add to my quote' : 'Save this change'}</button>
        {!ready ? <p className="text-xs text-grey-text mt-2">Choose the device type, model, storage, carrier lock and condition to see your quote.</p> : null}
        {list ? <button type="button" className="underline text-navy text-sm mt-3 py-2" onClick={() => { setOpen(false); setEditing(null); setError(''); }}>{editing === null ? 'Back to my quote' : 'Keep it as it was'}</button> : null}
      </> : null}
      {error ? <p role="alert" className="text-sm text-destructive mt-3">{error}{!list && error.startsWith('Your saved list is safe') ? <> <button type="button" className="underline" onClick={() => setRetry((n) => n + 1)}>Try again</button></> : null}</p> : null}
      {list && !sent ? (
        <div ref={panel} className={`${open ? 'mt-6 ' : ''}bg-navy rounded-xl p-[min(1.25rem,5vw)] sm:p-8 text-center break-words animate-fade-up scroll-mt-24`}>
          <div role="status">
            <p className="text-white/70 text-xs uppercase tracking-wider mb-2">{list.devices === 1 ? 'Your quote' : `Your quote for ${list.devices} devices`}</p>
            {total ? <p className="font-[var(--font-clash)] text-amber text-[length:min(2.25rem,13vw)] md:text-5xl font-bold mb-3">{total}</p> : <p className="font-[var(--font-clash)] text-white text-2xl font-semibold mb-2">Ask us for {list.devices === 1 ? 'this one' : 'these'}</p>}
            {list.lines.some((l) => l.repriced) ? <p className="text-white text-sm mb-3">A price had passed its last day, so it is now the price of today.</p> : null}
          </div>
          <ListPanel list={list} busy={busy} onChange={(i) => ask(list.lines[i]!, i)} onRemove={(i) => void apply(refs.filter((_, x) => x !== i), () => { setEditing(null); if (editing !== null) setOpen(false); })} />
          <p className="text-white/70 text-sm my-5">{total ? `Held until ${list.valid_until ? dayMonth(list.valid_until) : ''}. We confirm the final offer when we inspect ${list.devices === 1 ? 'the device' : 'each device'}.${some}` : 'We do not have a current price online. Send it to us and a person replies with an offer.'}{kind === 'bulk' ? ` For ${list.threshold} devices or more, our business team makes one offer for the lot.` : ''}</p>
          <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 justify-center">
            {!claim ? <button type="button" onClick={() => { setClaim(true); track('cta_click', { via: 'claim_offer' }); }} className={cta}>{kind === 'bulk' ? 'Send my list to the business team' : kind === 'ask_us' ? 'Ask for an offer' : 'Claim this offer'}</button> : null}
            {!open ? <button type="button" onClick={() => ask(null, null)} className="px-[min(1.5rem,5vw)] py-3 rounded-lg border border-white/40 text-white font-semibold">Add another device</button> : null}</div>
          {!claim && !kept && only?.quote_id && kind === 'sell' ? <form className="mt-5 flex flex-col sm:flex-row gap-2 justify-center" onSubmit={async (e) => { e.preventDefault(); const email = String(new FormData(e.currentTarget).get('email') ?? ''); const r = await fetch('/api/quote/keep', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ quote_id: only.quote_id, email }) }).catch(() => null); if (r?.ok) setKept(true); else setError(r ? 'That email address does not look right.' : 'We could not reach the server. Try again.'); }}>
            <label className="sr-only" htmlFor="est-keep">Email address</label><input id="est-keep" name="email" type="email" required placeholder="Email me this quote" className="min-w-0 px-4 py-2 rounded-lg text-navy bg-white" /><AppleRelayNote inputId="est-keep" className="text-xs text-white/80" /><button className="px-4 py-2 rounded-lg border border-white/40 text-white font-semibold">Save</button></form> : null}
          {kept ? <p className="text-white/70 text-sm mt-4">Saved. We will email you the quote.</p> : null}
          {!claim && phoneBox && total ? <PhoneBox quoteId={only?.quote_id ?? undefined} /> : null}
        </div>
      ) : null}
      {list && claim ? <div className="mt-6" id="claim"><LeadForm kind={kind} list={{ items: refs, summary }} dropoff={dropoff} onSent={() => { save([]); setSent(true); }} />
        {sent ? <button type="button" className="underline text-navy mt-4 py-2" onClick={() => { setSent(false); setClaim(false); setList(null); setKept(false); ask(null, null); }}>Start a new quote</button> : null}</div> : null}
      {watchable.length && !sent && !open && !claim ? <details className="mt-6 rounded-xl border border-border p-4"><summary className="cursor-pointer font-semibold text-navy">Not ready to sell? Tell me when this price goes up</summary>
        <div className="mt-4"><PriceWatch key={watchable.map((l) => l.model).join()} conditions={cat.conditions} start={{ model: watchable[0]!.model, storage: watchable[0]!.storage!, condition: watchable[0]!.condition }}
          devices={[...new Map(watchable.map((l) => [l.model, { model: l.model, name: l.model_name, storages: cat.types.flatMap((t) => t.models).find((x) => x.slug === l.model)?.storages ?? [l.storage!] }])).values()]} /></div></details> : null}
    </div>
  );
}
