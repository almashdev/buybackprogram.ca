import { exact } from '@/lib/cad';
import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { SellerForm } from '@/features/seller/forms';
import { NextCard } from '@/features/seller/NextCard';
import { nextForRequest } from '@/features/seller/next-step';
import { Page } from '@/components/Chrome';
import { lineDetail, type QuoteList } from '@/lib/quote-list';
import { callPage } from '@/server/calls';
import { rpc } from '@/server/db';
import { longDate, siteFacts } from '@/server/site';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Your request | BuyBack Program', robots: { index: false, follow: false } };
interface Quote { unit_price_cents: number; quantity: number; valid_until: string; expired: boolean; model_name: string; storage: string; condition_label: string }
interface Req { kind: string; created_at: string; device: Record<string, string | undefined>; company: string | null; first_name: string; status: 'received' | 'replied' | 'accepted' | 'closed'; quote: Quote | null; list: QuoteList | null; sale_token: string | null; can_accept_now: boolean }
// The seller's own page, opened with the private link from the confirmation email. A saved quote opens here too.
export default async function MyRequest({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const s = await siteFacts();
  const trail = [['Home', '/'], ['Your request']] as const;
  if (/^quote-[0-9a-f-]{36}$/.test(token)) {
    const q = await rpc<Quote | null>('quote_get', { p_id: token.slice(6) });
    if (!q) notFound();
    return <Page offers={false} title="Your saved quote" trail={trail}><p className="text-2xl font-[var(--font-clash)] text-navy font-semibold">{exact(q.unit_price_cents)} for your {q.model_name}, {q.storage}, {q.condition_label}</p>
      <p className="text-grey-text mt-2 mb-6">{q.expired ? 'This quote has passed its last day. Get a fresh one in a few seconds.' : `Held until ${longDate(q.valid_until)}.`}</p>
      <Link data-bm="primary" className="inline-block bg-amber text-navy font-semibold px-6 py-3 rounded-lg" href="/#estimator">{q.expired ? 'Get a new quote' : 'Finish my sell request'}</Link></Page>;
  }
  if (!/^[0-9a-f]{32,80}$/.test(token)) notFound();
  const [r, call] = await Promise.all([rpc<Req | null>('my_request', { p_token: token }), callPage(token).catch(() => null)]);
  if (!r) notFound();
  if (r.sale_token) redirect(`/sale/${r.sale_token}`); // the offer exists: its page has everything
  return (
    <Page offers={false} title={r.first_name ? `${r.first_name}, here is your request` : 'Your request'} trail={trail}>
      <div className="max-w-[40rem] space-y-6">
        <NextCard n={nextForRequest(r, s.reply_time_text)} />
        <dl className="grid grid-cols-[6rem_1fr] sm:grid-cols-[10rem_1fr] gap-y-3 text-sm"><dt className="text-grey-text">Sent on</dt><dd className="text-navy">{longDate(r.created_at)}</dd>
          {r.company ? <><dt className="text-grey-text">Company</dt><dd className="text-navy">{r.company}</dd></> : null}
          {r.device.model_name && !r.list ? <><dt className="text-grey-text">Device</dt><dd className="text-navy">{[r.device.model_name, r.device.storage, r.device.condition_label].filter(Boolean).join(', ')}</dd></> : null}
          {r.device.device_count && !r.list ? <><dt className="text-grey-text">Devices</dt><dd className="text-navy">{r.device.device_count}</dd></> : null}
          {r.quote ? <><dt className="text-grey-text">Your quote</dt><dd className="text-navy font-semibold">{exact(r.quote.unit_price_cents)}{r.quote.quantity > 1 ? ' each' : ''}, held until {longDate(r.quote.valid_until)}</dd></> : null}</dl>
        {r.list ? <section aria-labelledby="your-list" className="rounded-xl border border-border bg-card p-5 sm:p-6"><h2 id="your-list" className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-2">Your {r.list.devices} {r.list.devices === 1 ? 'device' : 'devices'}</h2>
          <ul className="divide-y divide-border">{r.list.lines.map((l) => <li key={l.n} className="py-3 flex justify-between gap-4 text-sm"><span className="min-w-0"><b className="text-navy">{l.model_name}{l.quantity > 1 ? ` x ${l.quantity}` : ''}</b><br /><span className="text-grey-text">{lineDetail(l)}</span></span>
            <span className="text-right text-navy font-semibold whitespace-nowrap">{l.unit_price_cents ? exact(l.unit_price_cents * l.quantity) : 'Ask us'}{l.unit_price_cents && l.quantity > 1 ? <><br /><span className="text-grey-text font-normal">{exact(l.unit_price_cents)} each</span></> : null}</span></li>)}</ul>
          {r.list.total_cents ? <p className="flex justify-between gap-4 border-t border-border pt-3 text-navy font-semibold"><span>Total</span><span>{exact(r.list.total_cents)}</span></p> : null}
          <p className="text-grey-text text-sm mt-3">{r.list.ask_us_devices ? '"Ask us" means a person prices that device for you; it is not in the total. ' : ''}{r.list.valid_until ? (r.list.expired ? 'These prices have passed their last day. Our reply has the prices of today.' : `Prices held until ${longDate(r.list.valid_until)}. We inspect each device on its own.`) : ''}</p></section> : null}
        {r.can_accept_now && (r.quote || r.list) ? <section id="accept" className="rounded-xl border border-amber bg-amber/5 p-6"><h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-2">Ready to sell? Accept your quote now</h2>
          <p className="text-grey-text text-sm mb-4">Take {exact(r.list ? r.list.total_cents : r.quote!.unit_price_cents * r.quote!.quantity)} today without waiting for our reply. You sign the bill of sale on the next page, then we send your prepaid label. We confirm the price when we inspect {r.list && r.list.devices > 1 ? 'the devices' : 'the device'}.</p>
          <SellerForm use="acceptNow" button="Accept this quote" hidden={{ _token: token }} /></section> : null}
        {call?.call || (r.status !== 'closed' && call?.slots.length) ? <section aria-labelledby="talk" className="rounded-xl border border-border bg-card p-5 sm:p-6"><h2 id="talk" className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-2">{call.call ? 'Your call' : 'Would you rather talk?'}</h2>
          <p className="text-grey-text text-sm mb-3">{call.call ? `We call you on ${call.call.when}.` : `Pick a time and we call you. It takes about ${call.minutes} minutes.`}</p><Link className="underline text-navy font-semibold text-sm" href={`/call/${token}`}>{call.call ? 'Move or cancel the call' : 'Pick a time for a call'}</Link></section> : null}
        <p className="text-grey-text text-sm">Questions? Reply to our email{s.site_email ? <> or write to <a className="underline" href={`mailto:${s.site_email}`}>{s.site_email}</a></> : null}. We reply {s.reply_time_text}.</p>
      </div>
    </Page>
  );
}
