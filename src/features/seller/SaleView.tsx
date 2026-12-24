import Link from 'next/link';
import { dollars, longDate } from '@/server/site';
import { longWhen } from '@/lib/dates';
import { priceRows } from '@/lib/quote-list';
import type { Statement } from '@/features/bulk/BulkCard';
import { AcceptForm, SellerForm, Upload, input, label, type Method, type Target } from './forms';
import { TipCard } from './TipCard';
import { TestCard, type DeviceTests } from './TestCard';

export interface SaleData {
  id: string; code: string; token: string; status: string; kind: string; title: string; quantity: number; offer_cents: number; bonus_cents: number; final_cents: number | null; route: string | null;
  offered_at: string | null; expires_at: string | null; expired: boolean; accepted_at: string | null; carrier: string | null; tracking: string | null; dropoff_at: string | null; dropoff_address: string | null;
  received_at: string | null; inspected_at: string | null; final_offer_reason: string | null; final_offer_at: string | null; return_reason: string | null; return_tracking: string | null; returned_at: string | null; paid_at: string | null;
  first_name: string; email: string | null; has_account: boolean; signed: { at: string; name: string; sha256: string } | null; identity: 'none' | 'pending' | 'approved' | 'rejected'; identity_reason: string | null; id_required: boolean;
  payout: { status: string; amount_cents: number; method: string | null; sent_at: string | null; reference: string | null } | null; payout_method: string | null; methods: Method[]; payout_time: string; return_days: number; bill_text: string | null;
  devices: Array<{ n: number; model_name: string; storage: string | null; quoted: string; graded: string | null; unit_cents: number; final_unit_cents: number | null; note: string | null; lock_state: string; missing?: boolean; wiped?: boolean }>;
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
    <span className="text-right text-navy font-semibold whitespace-nowrap">{r.was_cents !== null ? <><s className="text-grey-text font-normal">{dollars(r.was_cents)}</s> </> : null}{dollars(r.cents)}{r.each ? <span className="text-grey-text font-normal"> each</span> : null}</span></li>)}</ul>;
}
const h2 = 'font-[var(--font-clash)] text-navy text-xl font-semibold mb-3';
const when = (iso: string | null) => longWhen(iso);
/** A bulk list in one line: "30 x iPhone 13 128GB (Good); 10 x ..." */
const grouped = (ds: SaleData['devices']) => Object.entries(ds.reduce<Record<string, number>>((a, d) => { const k = `${d.model_name}${d.storage ? ` ${d.storage}` : ''} (${d.quoted})`; a[k] = (a[k] ?? 0) + 1; return a; }, {}))
  .sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} x ${k}`).join('; ');

// One sale as its seller sees it: by private link, in the account, in the app, and (read only) for an Admin's view-as.
export function SaleView({ s, target, dropoffOffered, readOnly, account }: { s: SaleData; target: Target; dropoffOffered: boolean; readOnly?: boolean; account?: boolean }) {
  const base = `/sale/${s.token}`;
  const ended = ['declined', 'expired', 'returned', 'cancelled', 'return_due'].includes(s.status);
  const step = AT[s.status] ?? 0;
  const canSign = !readOnly && !s.signed && !s.expired && ['offered', 'accepted'].includes(s.status);
  const q = target.token ? `?t=${target.token}` : '';
  const bulk = s.kind === 'bulk';
  const needId = s.id_required && s.signed && (s.identity === 'none' || s.identity === 'rejected') && !ended && s.status !== 'paid_out' && s.status !== 'closed';
  return (
    <div className="max-w-[760px] space-y-6">
      {!ended ? <ol className="grid grid-cols-6 gap-1 text-[0.7rem] sm:text-xs text-center" aria-label="Progress">{STEPS.map(([k, l], i) => <li key={k} aria-current={i === step ? 'step' : undefined} className={`pt-2 border-t-4 ${i <= step ? 'border-amber text-navy font-semibold' : 'border-border text-grey-text'}`}>{l}</li>)}</ol> : null}
      <p className="text-sm text-grey-text">Sale {s.code}. {s.title}.</p>

      {s.status === 'offered' && s.expired || s.status === 'expired' ? <section className={box}><h2 className={h2}>This offer has passed its last day</h2><p className="text-grey-text mb-4">Prices move, so an offer is held for a set number of days. Get a fresh quote in a few seconds, or reply to our email and we will reopen this one.</p><Link data-bm="primary" className="inline-block bg-amber text-navy font-semibold px-6 py-3 rounded-lg" href="/#estimator">Get a new quote</Link></section> : null}
      {s.status === 'declined' ? <section className={box}><h2 className={h2}>You declined this offer</h2><p className="text-grey-text">Changed your mind? Reply to our email and we will reopen it.</p></section> : null}
      {s.status === 'cancelled' ? <section className={box}><h2 className={h2}>This sale was cancelled</h2><p className="text-grey-text">Start a new quote any time.</p></section> : null}

      {canSign ? <section className={box}>
        <p className="text-xs uppercase tracking-wider text-grey-text mb-1">Our offer</p>
        <p className="font-[var(--font-clash)] text-navy text-4xl font-bold">{dollars(s.offer_cents)}</p>
        <p className="text-grey-text text-sm mt-1 mb-2">{bulk ? `${s.devices.length} devices: ${grouped(s.devices)}` : s.devices.length > 1 ? `For your ${s.devices.length} devices, each at its own price` : s.devices.map((d) => [d.model_name, d.storage, d.quoted].filter(Boolean).join(', ')).join('; ')}.{s.bonus_cents ? ` Includes ${dollars(s.bonus_cents)} for the accessories.` : ''}{s.expires_at && s.status === 'offered' ? ` Held until ${longDate(s.expires_at)}.` : ''}</p>
        {!bulk && s.devices.length > 1 ? <DeviceList ds={s.devices} /> : null}
        <p className="text-grey-text text-sm mb-5">The offer is based on the condition you described. We confirm it when we inspect {s.devices.length > 1 ? 'each device' : 'the device'}. If the condition differs you get a revised offer, which you can accept, or decline and have {s.devices.length > 1 ? 'the devices' : 'the device'} sent back free.</p>
        <h2 className={h2}>{s.status === 'accepted' ? 'Sign the bill of sale' : 'Accept and sign'}</h2>
        <AcceptForm target={target} bulk={bulk} company={s.company ?? null} price={dollars(s.offer_cents)} methods={s.methods} route={s.route} dropoff={dropoffOffered} email={s.email} billText={s.bill_text ?? ''} />
        {s.status === 'offered' ? <details className="mt-6 text-sm"><summary className="cursor-pointer text-grey-text underline">This offer is not for me</summary><div className="mt-3"><SellerForm use="act" action="decline" target={target} button="Decline the offer" quiet><label className={label} htmlFor="dec-reason">Tell us why (optional)</label><input id="dec-reason" name="reason" className={input} maxLength={300} /></SellerForm></div></details> : null}
      </section> : null}

      {s.status === 'final_offer_sent' ? <section className={`${box} border-amber`}>
        <h2 className={h2}>Your final offer: {dollars(s.final_cents)}</h2>
        <p className="text-grey-text mb-2">{s.devices.length > 1 ? 'We inspected each device, and the condition differs from what was described.' : 'We inspected your device and its condition differs from what was described.'} The first offer was {dollars(s.offer_cents)}.</p>
        <p className="text-navy mb-4"><b>What we found:</b> {s.final_offer_reason}</p>
        {s.devices.some((d) => d.graded || d.missing) ? <ul className="text-sm text-grey-text mb-4 list-disc pl-5">{s.devices.filter((d) => !bulk || d.missing || (d.final_unit_cents ?? d.unit_cents) < d.unit_cents).map((d) => <li key={d.n}>{bulk ? `${d.n}. ` : ''}{d.model_name}: {d.missing ? 'not in the shipment' : <>described as {d.quoted}, graded {d.graded ?? d.quoted}{d.note ? ` (${d.note})` : ''}</>}</li>)}</ul> : null}
        {!bulk && s.devices.length > 1 ? <DeviceList ds={s.devices} final /> : null}
        {bulk ? <p className="text-sm mb-4"><a className="underline text-navy" href={`${base}/statement`}>Every device on the list, with its price (PDF)</a></p> : null}
        {s.photos.filter((p) => p.kind === 'intake_photo').length ? <div className="flex flex-wrap gap-3 mb-5">{s.photos.filter((p) => p.kind === 'intake_photo').map((p, i) => <a key={p.id} href={`/files/${p.id}${q}`} className="underline text-sm text-navy">Inspection photo {i + 1}</a>)}</div> : null}
        {s.tests?.some((t) => t.staff) ? <p className="text-sm text-navy mb-4">Every test result and photo behind this price is under "What our tests found" below.</p> : null}
        {!readOnly ? <div className="space-y-5">
          <SellerForm use="act" action="final_accept" target={target} button={`Sign and accept ${dollars(s.final_cents)}`}>
            {s.price_change_text ? <details className="rounded-lg border border-border p-4" open><summary className="cursor-pointer font-semibold text-navy text-sm">What you are signing</summary><pre className="whitespace-pre-wrap text-xs text-grey-text mt-3 font-sans" data-testid="price-change-text">{s.price_change_text}</pre></details> : null}
            <div><label className={label} htmlFor="fa-name">Full legal name (this is your signature)</label><input id="fa-name" name="name" className={input} autoComplete="name" maxLength={120} required /></div>
            <label className="flex gap-2 text-sm text-navy"><input type="checkbox" name="d_seen" className="mt-1" required /> I have seen the test results and photos, and I accept the price changes listed above.</label>
          </SellerForm>
          <SellerForm use="act" action="final_decline" target={target} button="Decline and send it back to me" quiet confirm="Decline the final offer? We send your device back at no cost." /></div> : null}
        <p className="text-grey-text text-sm mt-4">If you decline, we send the device back to you within {s.return_days} days at no cost.</p>
      </section> : null}

      {s.signed && !ended ? <section className={box}><h2 className={h2}>{step >= 5 ? 'Paid' : step >= 3 ? (s.devices.length > 1 ? 'We have your devices' : 'We have your device') : 'What happens next'}</h2>
        <ul className="space-y-3 text-sm text-navy">
          {s.status === 'accepted' ? <li>{s.route === 'dropoff' ? 'We will email you a drop-off time and the address.' : s.route === 'pickup' ? 'We will email you to book the courier pickup from your office. Keep the devices together, each with its charger if you have it.' : 'We are preparing your prepaid label. It arrives by email, usually the same business day.'}</li> : null}
          {s.status === 'label_sent' ? <li><b>Your prepaid label is ready.</b> Carrier: {s.carrier}. Tracking number: {s.tracking}. Print the <Link className="underline" href={`${base}/slip`}>packing slip</Link>, put it in the box and hand the parcel to the carrier.</li> : null}
          {s.status === 'dropoff_booked' ? <li><b>Drop-off booked for {when(s.dropoff_at)}.</b> {s.dropoff_address ? `Address: ${s.dropoff_address}. ` : ''}Bring the device and a piece of government photo ID. Show the <Link className="underline" href={`${base}/slip`}>packing slip</Link> on your phone.</li> : null}
          {step >= 3 && s.received_at ? <li>Received on {when(s.received_at)}.</li> : null}
          {s.status === 'received' ? <li>Inspection is next, usually within one business day. You get an email either way.</li> : null}
          {s.status === 'inspected' || s.status === 'final_offer_accepted' ? <li><b>The price is settled: {dollars(s.final_cents)}.</b> Your payout goes out {s.payout_time || 'shortly'}.</li> : null}
          {s.payout?.status === 'sent' ? <li><b>{dollars(s.payout.amount_cents)} was sent on {when(s.payout.sent_at)}.</b> Reference ending {s.payout.reference}.</li> : null}
          {s.payout?.status === 'sent' && !readOnly ? <li>How did it go? <Link className="underline" href={`${base}/review`}>Leave a review</Link>. It takes a minute.</li> : null}
          {s.payout?.status === 'failed' ? <li className="text-destructive">The payout could not be sent. Check your payout details{account ? <> in <Link className="underline" href="/account/profile">your profile</Link></> : ' by signing in to your account'}, then we send it again.</li> : null}
          {bulk && s.statement ? <li><b>Your statement:</b> every device, its final price and its erasure record. <a className="underline" href={`${base}/statement`}>Download the statement (PDF)</a></li> : null}
          <li>Signed by {s.signed.name}{s.signer_title ? `, ${s.signer_title}` : ''} on {when(s.signed.at)}. <a className="underline" href={`${base}/bill-of-sale`}>Download the signed {bulk ? 'bulk sale agreement' : 'bill of sale'} (PDF)</a></li>
        </ul>
        {!readOnly && s.payout && ['due', 'ready'].includes(s.payout.status) ? <TipCard target={target} /> : null}</section> : null}

      {s.price_change_signed ? <p className="rounded-lg bg-secondary px-4 py-3 text-sm text-navy" data-testid="price-change-signed">You signed for the final offer of {dollars(s.final_cents)} as {s.price_change_signed.name} on {when(s.price_change_signed.at)}. Record {s.price_change_signed.sha256.slice(0, 12)}.</p> : null}
      {s.tests?.length && !ended ? <TestCard tests={s.tests} target={target} readOnly={readOnly} /> : null}

      {needId && !readOnly ? <section className={`${box} border-amber`}><h2 className={h2}>{s.identity === 'rejected' ? 'We need a clearer photo of your ID' : 'Add a photo of your ID'}</h2>
        {s.identity === 'rejected' && s.identity_reason ? <p className="text-destructive text-sm mb-2">{s.identity_reason}</p> : null}
        <p className="text-grey-text text-sm mb-4">The law on second-hand goods asks us to confirm who we buy from. Take a photo of the front of your driver's licence, passport or provincial photo card. The name must match the name you signed with. The photo is deleted after it is reviewed. Nothing is paid before this step.</p>
        <Upload target={target} kind="id_front" button="Take or choose a photo of your ID" capture="environment" /></section> : null}
      {s.signed && s.identity === 'pending' && !ended ? <p className="rounded-lg bg-secondary px-4 py-3 text-sm text-navy">Your ID is with us for review. This usually takes less than one business day.</p> : null}

      {s.signed && step < 3 && !ended ? <section className={box}><h2 className={h2}>Before you send it</h2>
        <ol className="list-decimal pl-5 space-y-2 text-sm text-navy">
          <li><b>Back up</b> anything you want to keep.</li>
          <li><b>Sign out.</b> iPhone, iPad and Mac: Settings, your name, Sign Out, and switch off Find My. Android: Settings, Accounts, remove your Google account.</li>
          <li><b>Erase it.</b> iPhone and iPad: Settings, General, Transfer or Reset, Erase All Content and Settings. Android: Settings, System, Reset, Erase all data.</li>
          <li><b>Take out</b> the SIM card and any memory card.</li>
          <li><b>Pack it well</b> with padding, with the packing slip inside.</li>
        </ol>
        <p className="text-grey-text text-sm mt-3">A device with an activation lock still on cannot be bought, and would be sent back.</p>
        {!readOnly ? <div className="mt-4"><p className="text-sm text-grey-text mb-2">Optional: photos of the device as you send it. They help if a parcel is damaged on the way.</p><Upload target={target} kind="device_photo" button="Add photos of the device" capture="environment" />{s.photos.filter((p) => p.kind === 'device_photo').length ? <p className="text-sm text-grey-text mt-2">{s.photos.filter((p) => p.kind === 'device_photo').length} photos saved.</p> : null}</div> : null}
      </section> : null}

      {s.status === 'return_due' || s.status === 'returned' ? <section className={box}><h2 className={h2}>{s.status === 'returned' ? 'Your device is on its way back' : 'We are sending your device back'}</h2>
        <p className="text-grey-text">{s.return_reason}.{s.status === 'returned' ? (s.return_tracking ? ` Tracking number: ${s.return_tracking}.` : ' It was handed back in person.') : ` It ships within ${s.return_days} days at no cost to you.`}</p></section> : null}

      {s.offered_at ? <section className={box}><h2 className={h2}>Messages</h2>
        {s.messages.length ? <ul className="space-y-3 mb-5">{s.messages.map((m) => <li key={m.id} className={`rounded-lg px-4 py-3 text-sm ${m.sender === 'seller' ? 'bg-amber/10 ml-8' : 'bg-secondary mr-8'}`}><p className="text-xs text-grey-text mb-1">{m.sender === 'seller' ? 'You' : m.staff}, {when(m.at)}</p><p className="text-navy whitespace-pre-wrap">{m.body}</p></li>)}</ul> : <p className="text-grey-text text-sm mb-4">Questions about this sale? Write to us here.</p>}
        {!readOnly ? <SellerForm use="act" action="message" target={target} button="Send message" quiet><label className="sr-only" htmlFor="msg-body">Your message</label><textarea id="msg-body" name="body" rows={3} className={input} maxLength={4000} /></SellerForm> : null}</section> : null}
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
