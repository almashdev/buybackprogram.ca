import { exact } from '@/lib/cad';
import Link from 'next/link';
import { longDate } from '@/server/site';
import { longWhen } from '@/lib/dates';
import { priceRows } from '@/lib/quote-list';
import type { Statement } from '@/features/bulk/BulkCard';
import { SellerFiles } from '@/features/uploads/parts';
import { AcceptForm, SellerForm, type Method, type Target } from './forms';
import { input, label } from './styles';
import { TipCard } from './TipCard';
import { TestCard, type DeviceTests } from './TestCard';
import { NextCard } from './NextCard';
import { ReadyList } from './ReadyList';
import { PhotoGrid } from './PhotoGrid';
import { ENDED, canCancel, idSide, idWords, needsId, nextStep, readySteps, stop } from './next-step';

/** What a signed-in seller saved with an earlier sale (app.seller_sale); the private link never carries it. */
export interface Saved { name: string | null; address: { line1?: string | null; city?: string | null; province?: string | null; postal?: string | null } | null; payout_method: string | null; payout_detail: string | null }
export interface SaleData {
  saved?: Saved | null;
  id: string; code: string; token: string; status: string; kind: string; title: string; quantity: number; offer_cents: number; bonus_cents: number; final_cents: number | null; route: string | null;
  offered_at: string | null; expires_at: string | null; expired: boolean; accepted_at: string | null; carrier: string | null; tracking: string | null; dropoff_at: string | null; dropoff_address: string | null;
  received_at: string | null; inspected_at: string | null; final_offer_reason: string | null; final_offer_at: string | null; return_reason: string | null; return_tracking: string | null; returned_at: string | null; paid_at: string | null;
  first_name: string; email: string | null; has_account: boolean; signed: { at: string; name: string; sha256: string } | null; identity: 'none' | 'pending' | 'approved' | 'rejected'; identity_reason: string | null; identity_side?: 'front' | 'back' | null; id_required: boolean;
  payout: { status: string; amount_cents: number; method: string | null; sent_at: string | null; reference: string | null } | null; payout_method: string | null; methods: Method[]; payout_time: string; return_days: number; bill_text: string | null;
  devices: Array<{ n: number; model_name: string; storage: string | null; quoted: string; graded: string | null; unit_cents: number; final_unit_cents: number | null; note: string | null; lock_state: string; missing?: boolean; wiped?: boolean; type?: string | null }>;
  answer_by?: string | null; return_due_by?: string | null; label_doc?: { id: string; pdf: boolean } | null; ready_steps?: string[]; certificate?: { code: string; issued_at: string; devices: number } | null;
  sign_again?: { reason: string; asked_at: string; bill_text: string } | null; replaced?: Array<{ id: string; name: string; signed_at: string; replaced_at: string }>;
  company?: string | null; statement?: Statement | null; signer_title?: string | null;
  tests?: DeviceTests[]; price_change_text?: string | null; price_change_signed?: { at: string; name: string; sha256: string } | null;
  photos: Array<{ id: string; kind: string }>; messages: Array<{ id: string; sender: 'staff' | 'seller'; body: string; at: string; staff: string }>;
}
const STEPS = [['offered', 'Offer'], ['accepted', 'Accepted'], ['shipping', 'On its way'], ['received', 'Received'], ['inspected', 'Inspected'], ['paid_out', 'Paid']] as const;
const AT: Record<string, number> = { requested: 0, offered: 0, accepted: 1, label_sent: 2, dropoff_booked: 2, received: 3, inspected: 4, final_offer_sent: 4, final_offer_accepted: 4, paid_out: 5, closed: 5 };
const box = 'rounded-xl border border-border bg-card p-6';
/** An online sale of several devices: each group with its own price (and its final price once inspected). */
function DeviceList({ ds, final }: { ds: SaleData['devices']; final?: boolean }) {
  return <ul className="my-4 divide-y divide-border border-y border-border text-sm" aria-label="Your devices and their prices">{priceRows(ds, final).map((r, i) => <li key={i} className="py-2.5 flex justify-between gap-4"><span className="min-w-0 text-navy"><b>{r.name}</b><br /><span className="text-grey-text">{r.detail}</span></span>
    <span className="text-right text-navy font-semibold whitespace-nowrap">{r.was_cents !== null ? <><s className="text-grey-text font-normal">{exact(r.was_cents)}</s> </> : null}{exact(r.cents)}{r.each ? <span className="text-grey-text font-normal"> each</span> : null}</span></li>)}</ul>;
}
const h2 = 'font-[var(--font-clash)] text-navy text-xl font-semibold mb-3';
const when = (iso: string | null) => longWhen(iso);
/** A bulk list in one line: "30 x iPhone 13 128GB (Good); 10 x ..." */
const grouped = (ds: SaleData['devices']) => Object.entries(ds.reduce<Record<string, number>>((a, d) => { const k = `${d.model_name}${d.storage ? ` ${d.storage}` : ''} (${d.quoted})`; a[k] = (a[k] ?? 0) + 1; return a; }, {}))
  .sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} x ${k}`).join('; ');

// One sale as its seller sees it: by private link, in the account, in the app, and (read only) for an Admin's view-as.
export function SaleView({ s, target, dropoffOffered, readOnly, account }: { s: SaleData; target: Target; dropoffOffered: boolean; readOnly?: boolean; account?: boolean }) {
  const base = `/sale/${s.token}`;
  const ended = ENDED.includes(s.status);
  const step = AT[s.status] ?? 0;
  const canSign = !readOnly && !s.signed && !s.sign_again && !s.expired && ['offered', 'accepted'].includes(s.status);
  const q = target.token ? `?t=${target.token}` : '';
  const bulk = s.kind === 'bulk';
  const needId = needsId(s);
  const ready = readySteps(s);
  const photos = (kind: string) => s.photos.filter((p) => p.kind === kind);
  const described = bulk ? `${s.devices.length} devices: ${grouped(s.devices)}` : s.devices.length > 1 ? `For your ${s.devices.length} devices, each at its own price` : s.devices.map((d) => [d.model_name, d.storage, d.quoted].filter(Boolean).join(', ')).join('; ') || s.title;
  return (
    <div className="max-w-[47.5rem] space-y-6">
      {!ended ? <div>
        <ol className="grid grid-cols-6 gap-1 text-xs text-center" aria-label="Progress">{STEPS.map(([k, l], i) => <li key={k} aria-current={i === step ? 'step' : undefined} className={`pt-2 border-t-4 ${i <= step ? 'border-amber text-navy font-semibold' : 'border-border text-grey-text'}`}><span className="sr-only sm:not-sr-only">{l}</span></li>)}</ol>
        <p className="sm:hidden text-sm text-navy font-semibold" aria-hidden="true">Step {step + 1} of {STEPS.length}: {STEPS[step]![1]}</p></div> : null}
      <p className="text-sm text-grey-text">Sale {s.code}. {stop(s.title)}</p>

      <NextCard n={nextStep(s, { account: !!account })} q={q}>
        {ready ? <ReadyList steps={ready} target={target} readOnly={readOnly} /> : null}
        {ready ? <p className="text-grey-text text-sm mt-3">A device with an activation lock still on cannot be bought, and would be sent back. <Link className="underline" href="/guides/check-activation-lock">Check that the lock is off</Link>.</p> : null}
      </NextCard>

      {canSign ? <section className={box} id="sign">
        <p className="text-xs uppercase tracking-wider text-grey-text mb-1">Our offer</p>
        <p className="font-[var(--font-clash)] text-navy text-4xl font-bold">{exact(s.offer_cents)}</p>
        <p className="text-grey-text text-sm mt-1 mb-2">{[stop(described), s.bonus_cents ? `Includes ${exact(s.bonus_cents)} for the accessories.` : '', s.expires_at && s.status === 'offered' ? `Held until ${longDate(s.expires_at)}.` : ''].filter(Boolean).join(' ')}</p>
        {!bulk && s.devices.length > 1 ? <DeviceList ds={s.devices} /> : null}
        <p className="text-grey-text text-sm mb-5">The offer is based on the condition you described. We confirm it when we inspect {s.devices.length > 1 ? 'each device' : 'the device'}. If the condition differs you get a revised offer, which you can accept, or decline and have {s.devices.length > 1 ? 'the devices' : 'the device'} sent back free.</p>
        <h2 className={h2}>{s.status === 'accepted' ? 'Sign the bill of sale' : 'Accept and sign'}</h2>
        <AcceptForm target={target} bulk={bulk} company={s.company ?? null} price={exact(s.offer_cents)} methods={bulk || dropoffOffered ? s.methods : s.methods.filter((x) => x.id !== 'cash')} route={s.route} dropoff={dropoffOffered} email={s.email} billText={s.bill_text ?? ''} saved={s.saved} />
        {s.status === 'offered' ? <details className="mt-6 text-sm"><summary className="cursor-pointer text-grey-text underline">This offer is not for me</summary><div className="mt-3"><SellerForm use="act" action="decline" target={target} button="Decline the offer" quiet><label className={label} htmlFor="dec-reason">Tell us why (optional)</label><input id="dec-reason" name="reason" className={input} maxLength={300} /></SellerForm></div></details> : null}
      </section> : null}

      {s.sign_again && account && !readOnly && !ended ? <section className={`${box} border-amber`} id="sign">
        <h2 className={h2}>{bulk ? 'Sign the bulk sale agreement again' : 'Sign the bill of sale again'}</h2>
        <p className="text-navy mb-2 break-words"><b>Why:</b> {s.sign_again.reason}</p>
        <p className="text-grey-text text-sm mb-5">Sign with the name on your account{s.saved?.name ? <>: <b>{s.saved.name}</b></> : null}. Is that name wrong? <Link className="underline" href="/account/profile#name">Correct your name first</Link>.</p>
        <AcceptForm again target={target} bulk={bulk} company={s.company ?? null} price={exact(s.offer_cents)} methods={[]} route={null} dropoff={false} email={s.email ?? 'account'} billText={s.sign_again.bill_text} saved={s.saved} />
      </section> : null}

      {s.status === 'final_offer_sent' ? <section className={`${box} border-amber`} id={readOnly ? undefined : 'final-offer'}>
        <h2 className={h2}>Your final offer: {exact(s.final_cents)}</h2>
        <p className="text-grey-text mb-2">{s.devices.length > 1 ? 'We inspected each device, and the condition differs from what was described.' : 'We inspected your device and its condition differs from what was described.'} The first offer was {exact(s.offer_cents)}.</p>
        <p className="text-navy mb-4"><b>What we found:</b> {s.final_offer_reason}</p>
        {s.devices.some((d) => d.graded || d.missing) ? <ul className="text-sm text-grey-text mb-4 list-disc pl-5">{s.devices.filter((d) => !bulk || d.missing || (d.final_unit_cents ?? d.unit_cents) < d.unit_cents).map((d) => <li key={d.n}>{bulk ? `${d.n}. ` : ''}{d.model_name}: {d.missing ? 'not in the shipment' : <>described as {d.quoted}, graded {d.graded ?? d.quoted}{d.note ? ` (${d.note})` : ''}</>}</li>)}</ul> : null}
        {!bulk && s.devices.length > 1 ? <DeviceList ds={s.devices} final /> : null}
        {bulk ? <p className="text-sm mb-4"><a className="underline text-navy" href={`${base}/statement`}>Every device on the list, with its price (PDF)</a></p> : null}
        <PhotoGrid ids={photos('intake_photo').map((p) => p.id)} q={q} name="Inspection photo" className="mb-5" />
        {s.tests?.some((t) => t.staff) ? <p className="text-sm text-navy mb-4">Every test result and photo behind this price is under "What our tests found" below.</p> : null}
        {!readOnly ? <div className="space-y-5">
          <SellerForm use="act" action="final_accept" target={target} button={`Sign and accept ${exact(s.final_cents)}`}>
            {s.price_change_text ? <details className="rounded-lg border border-border p-4" open><summary className="cursor-pointer font-semibold text-navy text-sm">What you are signing</summary><pre className="whitespace-pre-wrap text-xs text-grey-text mt-3 font-sans" data-testid="price-change-text">{s.price_change_text}</pre></details> : null}
            <div><label className={label} htmlFor="fa-name">Full legal name (this is your signature)</label><input id="fa-name" name="name" className={input} autoComplete="name" maxLength={120} required /></div>
            <label className="flex gap-3 text-sm text-navy"><input type="checkbox" name="d_seen" required /> I have seen the test results and photos, and I accept the price changes listed above.</label>
          </SellerForm>
          <SellerForm use="act" action="final_decline" target={target} button="Decline and send it back to me" quiet confirm="Decline the final offer? We send your device back at no cost." /></div> : null}
        <p className="text-grey-text text-sm mt-4">If you decline, we send the device back to you within {s.return_days} days at no cost.</p>
      </section> : null}

      {(s.signed || s.price_change_signed || s.replaced?.length) && !ended ? <section className={box}><h2 className={h2}>Your documents</h2>
        <ul className="space-y-3 text-sm text-navy">
          {s.certificate ? <li><b>Data-wipe certificate:</b> {s.certificate.devices === 1 ? 'your device was erased' : `${s.certificate.devices} devices were erased`}. <a className="underline" href={`${base}/certificate`} data-testid="certificate-link">Download the certificate (PDF)</a></li> : null}
          {bulk && s.statement ? <li><b>Your statement:</b> every device, its final price and its erasure record. <a className="underline" href={`${base}/statement`}>Download the statement (PDF)</a></li> : null}
          {s.signed ? <li>Signed by {s.signed.name}{s.signer_title ? `, ${s.signer_title}` : ''} on {stop(when(s.signed.at))} <a className="underline" href={`${base}/bill-of-sale`}>Download the signed {bulk ? 'bulk sale agreement' : 'bill of sale'} (PDF)</a></li> : null}
          {(s.replaced ?? []).map((r) => <li key={r.id} data-testid="replaced-copy">Earlier copy, replaced: signed by {r.name} on {stop(when(r.signed_at))} <a className="underline" href={`${base}/bill-of-sale?copy=${r.id}`}>Download the earlier copy (PDF)</a></li>)}
          {s.price_change_signed ? <li data-testid="price-change-signed">You signed for the final offer of {exact(s.final_cents)} as {s.price_change_signed.name} on {stop(when(s.price_change_signed.at))} Record {s.price_change_signed.sha256.slice(0, 12)}.</li> : null}
        </ul>
        {!readOnly && s.payout && ['due', 'ready'].includes(s.payout.status) ? <TipCard target={target} /> : null}</section> : null}

      {s.tests?.length && !ended ? <TestCard tests={s.tests} target={target} readOnly={readOnly} /> : null}

      {needId && !readOnly ? <section className={`${box} border-amber`} id="your-id"><h2 className={h2}>{s.identity === 'rejected' ? 'One thing to fix on your ID' : 'Add a photo of your ID'}</h2>
        {s.identity === 'rejected' && s.identity_reason ? <p className="text-destructive font-semibold mb-2">{s.identity_reason}</p> : null}
        <p className="text-grey-text text-sm mb-4">{idWords(s)}</p>
        <SellerFiles saleId={s.id} token={target.token} kind={idSide(s)} /></section> : null}
      {s.signed && s.identity === 'pending' && !ended ? <p className="rounded-lg bg-secondary px-4 py-3 text-sm text-navy">Your ID is with us for review. This usually takes less than one business day.</p> : null}

      {ready && !readOnly ? <section className={box}><h2 className={h2}>Photos before you send it (optional)</h2>
        <p className="text-sm text-grey-text mb-3">Photos of the device as you send it help if a parcel is damaged on the way.</p>
        <PhotoGrid ids={photos('device_photo').map((p) => p.id)} q={q} name="Your photo" className="mb-4" />
        <SellerFiles saleId={s.id} token={target.token} kind="device_photo" already={photos('device_photo').length} /></section> : null}

      {s.offered_at ? <section className={box}><h2 className={h2}>Messages</h2>
        {s.messages.length ? <ul className="space-y-3 mb-5">{s.messages.map((m) => <li key={m.id} className={`rounded-lg px-4 py-3 text-sm ${m.sender === 'seller' ? 'bg-amber/10 ml-8' : 'bg-secondary mr-8'}`}><p className="text-xs text-grey-text mb-1">{m.sender === 'seller' ? 'You' : m.staff}, {when(m.at)}</p><p className="text-navy whitespace-pre-wrap">{m.body}</p></li>)}</ul> : <p className="text-grey-text text-sm mb-4">Questions about this sale? Write to us here.</p>}
        {!readOnly ? <SellerForm use="act" action="message" target={target} button="Send message" quiet><label className="sr-only" htmlFor="msg-body">Your message</label><textarea id="msg-body" name="body" rows={3} className={input} maxLength={4000} /></SellerForm> : null}</section> : null}

      {!readOnly && canCancel(s.status) ? <details className="text-sm"><summary className="cursor-pointer text-grey-text underline">I changed my mind</summary><div className={`${box} mt-3`}><p className="text-navy mb-4">You can cancel while the device is still with you. It costs nothing.</p>
        <SellerForm use="act" action="cancel" target={target} button="Cancel the sale" quiet confirm="Cancel this sale?"><label className="flex gap-3 text-navy"><input type="checkbox" name="have_it" required /> I still have the device.</label>
          <label className={label} htmlFor="cancel-why">Tell us why (optional)</label><input id="cancel-why" name="reason" className={input} maxLength={300} /></SellerForm></div></details> : null}
    </div>
  );
}

/** Code 39 bars for the sale code on the packing slip: any scanner reads it and types the code into Receive. */
const C39: Record<string, string> = { '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn', '4': 'nnnwwnnnw', '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw', '8': 'wnnwnnwnn', '9': 'nnwwnnwnn',
  A: 'wnnnnwnnw', B: 'nnwnnwnnw', C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn', F: 'nnwnwwnnn', G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn', K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn', N: 'nnnnwnnww',
  O: 'wnnnwnnwn', P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn', S: 'nnwnnnwwn', T: 'nnnnwnwwn', U: 'wwnnnnnnw', V: 'nwwnnnnnw', W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn', Z: 'nwwnwnnnn', '-': 'nwnnnnwnw', '*': 'nwnnwnwnn' };
export function Barcode({ code }: { code: string }) {
  let x = 0; const bars: Array<[number, number]> = [];
  for (const ch of `*${code}*`) { const p = C39[ch] ?? C39['-']!; [...p].forEach((c, i) => { const w = c === 'w' ? 3 : 1; if (i % 2 === 0) bars.push([x, w]); x += w; }); x += 1; }
  return <svg role="img" aria-label={`Barcode for ${code}`} viewBox={`0 0 ${x} 40`} width="100%" height="80" preserveAspectRatio="none" style={{ maxWidth: 420 }}>{bars.map(([bx, w]) => <rect key={bx} x={bx} y={0} width={w} height={40} fill="#000" />)}</svg>;
}
