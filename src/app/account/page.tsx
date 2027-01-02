import { exact } from '@/lib/cad';
import { START, forSeller } from '@/features/mobile/modules/seller-shape';
import Link from 'next/link';
import { SellerGuide } from '@/features/guide-me/Help';
import { Page } from '@/components/Chrome';
import { SellerForm } from '@/features/seller/forms';
import { SignOutForm } from '@/features/uploads/Tray';
import { acceptTerms, signOut } from '@/features/seller/actions';
import { rpc } from '@/server/db';
import { requireSeller } from '@/server/seller';
import { longDate } from '@/server/site';
import '@almash/kit/data-checks/data-checks.css';
import { readIssues } from '@almash/kit/data-checks';
import { DataCheckPopup } from '@almash/kit/data-checks/popup';

interface Home { data_checks?: unknown; name: string | null; email: string; identity: string; paid_cents: number; payout_method: string | null;
  sales: Array<{ id: string; code: string; title: string; status: string; offer_cents: number; final_cents: number | null; created_at: string }>; requests: Array<{ token: string; created_at: string; device: string | null }> }
const STATUS: Record<string, string> = { offered: 'Offer waiting for you', accepted: 'Accepted', label_sent: 'Label sent', dropoff_booked: 'Drop-off booked', received: 'Received', inspected: 'Inspected, payout on its way', final_offer_sent: 'Final offer waiting for you',
  final_offer_accepted: 'Payout on its way', paid_out: 'Paid', closed: 'Paid', declined: 'Declined', expired: 'Offer expired', return_due: 'Being sent back', returned: 'Sent back', cancelled: 'Cancelled', requested: 'Being prepared' };
// The seller portal: every sale and request under this account, what needs the seller, and what has been paid.
export default async function Account() {
  const me = await requireSeller();
  const [h, n, codes, watches] = await Promise.all([rpc<Home>('seller_home', { p_seller: me.id }), rpc<{ unread: number }>('seller_notices', { p_seller: me.id, p_limit: 1 }),
    rpc<Array<{ code: string; cents: number; label: string | null; min_sale_cents: number; expires_at: string }>>('seller_bonus_codes', { p_seller: me.id }).catch(() => []),
    rpc<Array<{ id: string; device: string; ends_at: string; price_cents: number | null; model: string; storage: string; condition: string; waiting: boolean }>>('seller_price_watches', { p_seller: me.id }).catch(() => [])]);
  const issues = readIssues(h.data_checks).map(forSeller).filter((i, n, all) => all.findIndex((x) => x.message === i.message && x.fix === i.fix) === n);
  const waiting = h.sales.filter((s) => ['offered', 'final_offer_sent'].includes(s.status));
  return (
    <Page offers={false} title={`${me.first_name === 'there' ? 'Your' : `${me.first_name}, your`} account`} trail={[['Home', '/'], ['Your account']]}>
      <div className="max-w-[47.5rem] space-y-6">
        {/* REQ-029: what to fix on the account or a sale under way, the same list staff see (kit data-checks) */}
        {issues.length ? <DataCheckPopup issues={issues} who="your account">{issues.some((i) => i.key.startsWith('seller_')) ? <Link className="underline" href="/account/profile">Open Payout details and password</Link> : null}</DataCheckPopup> : null}
        {me.terms_due ? <form action={acceptTerms} className="rounded-lg border border-amber bg-amber/10 px-4 py-3 text-sm text-navy flex flex-wrap items-center gap-3"><span>Our terms of use have changed. One tap accepts them. <Link className="underline" href="/terms">Read the full terms</Link></span><button data-bm="primary" className="bg-amber text-navy font-semibold px-4 py-2 rounded-lg btn--sm" data-testid="terms-accept">Accept new terms</button></form> : null}
        {n.unread ? <p className="rounded-lg border border-border bg-card px-4 py-3 text-navy"><Link className="underline font-semibold" href="/account/updates">{n.unread === 1 ? 'You have one new update' : `You have ${n.unread} new updates`}</Link></p> : null}
        {waiting.length ? <p className="rounded-lg bg-amber/10 border border-amber px-4 py-3 text-navy"><b>{waiting.length === 1 ? 'One sale is' : `${waiting.length} sales are`} waiting for your answer.</b></p> : null}
        {['none', 'rejected'].includes(h.identity) && h.sales.some((s) => !['declined', 'expired', 'cancelled', 'returned', 'offered'].includes(s.status)) ? <p className="rounded-lg bg-secondary px-4 py-3 text-sm text-navy">{h.identity === 'rejected' ? 'One thing to fix on your ID: open your sale to see what it is and send the new picture.' : 'Your ID has not been checked yet. Open your sale to add a photo of it.'} Nothing is paid before that.</p> : null}
        {!h.sales.length && !h.requests.length ? <section className="rounded-xl border-2 border-amber bg-card p-6" data-testid="account-empty"><h2 className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-2">{START.heading}</h2>
          <p className="text-grey-text mb-5">{START.text}</p>
          <ol className="grid gap-4 sm:grid-cols-3 mb-6">{START.steps.map(({ title: t, text: d }, i) => <li key={t} className="text-sm"><span className="block text-amber-ink font-semibold">Step {i + 1}</span><span className="block font-semibold text-navy mt-1">{t}</span><span className="block text-grey-text mt-1">{d}</span></li>)}</ol>
          <div className="flex flex-wrap gap-4 items-center"><Link data-bm="primary" className="inline-block bg-amber text-navy font-semibold px-6 py-3 rounded-lg" href="/#estimator">Get a quote</Link><Link className="underline text-navy" href="/guides">Get your device ready</Link></div></section> : null}
        {h.sales.length || h.requests.length ? <section><h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-3">Your sales</h2>
          {h.sales.length ? <ul className="space-y-3">{h.sales.map((s) => <li key={s.id}><Link href={`/account/sales/${s.id}`} data-guide="seller-sale-open" className="block rounded-xl border border-border bg-card p-5 hover:border-amber">
            <span className="flex flex-wrap justify-between gap-2"><span className="font-semibold text-navy">{s.title}</span><span className="font-semibold text-navy">{exact(s.final_cents ?? s.offer_cents)}</span></span>
            <span className="flex flex-wrap justify-between gap-2 text-sm text-grey-text mt-1"><span>{STATUS[s.status] ?? s.status}</span><span>{s.code}, {longDate(s.created_at)}</span></span></Link></li>)}</ul>
            : <p className="text-grey-text">No sales yet. A sale starts when we answer your request below with an offer.</p>}</section> : null}
        {h.requests.length ? <section><h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-3">Requests waiting for our offer</h2><ul className="space-y-2">{h.requests.map((r) => <li key={r.token}><Link className="underline text-navy" href={`/my-request/${r.token}`}>{r.device ?? 'Your request'}, sent {longDate(r.created_at)}</Link></li>)}</ul></section> : null}
        {codes.length ? <section><h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-3">Your bonus codes</h2><ul className="space-y-2">{codes.map((c) => <li key={c.code} className="rounded-lg border border-amber bg-amber/10 px-4 py-3 text-sm text-navy">
          <b>{c.code}</b>: {exact(c.cents)} extra on your next sale{c.min_sale_cents ? ` of ${exact(c.min_sale_cents)} or more` : ''}, good until {longDate(c.expires_at)}. It is added to your offer by itself.</li>)}</ul></section> : null}
        {watches.length ? <section aria-labelledby="watches"><h2 id="watches" className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-3">Your price alerts</h2><ul className="divide-y divide-border rounded-xl border border-border bg-card px-5">{watches.map((w) => <li key={w.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
          <span className="min-w-0"><Link className="font-semibold text-navy underline" href={`/worth/${w.model}/${w.storage.toLowerCase()}/${w.condition}#quote`}>{w.device}</Link><br /><span className="text-grey-text">{w.price_cents ? `We pay ${exact(w.price_cents)} now. ` : ''}{w.waiting ? 'To start it, press the button in our email.' : `We tell you when it goes up, until ${longDate(w.ends_at)}.`}</span></span>
          <SellerForm use="stopWatch" hidden={{ watch: w.id }} button="Stop" quiet /></li>)}</ul></section> : null}
        <p className="text-sm text-grey-text">Paid to you so far: <b className="text-navy">{exact(h.paid_cents)}</b>. Signed in as {h.email}.</p>
        <div className="flex flex-wrap gap-4 items-center">{h.sales.length ? <span className="guide-words"><SellerGuide /></span> : null}<Link className="border border-navy text-navy font-semibold px-5 py-2.5 rounded-lg" href="/account/profile">Payout details and password</Link><Link className="underline text-navy" href="/account/updates">All updates</Link><Link className="underline text-navy" href="/account/rewards">Rewards</Link><Link className="underline text-navy" href="/account/emails">Emails and texts</Link><Link className="underline text-navy" href="/#estimator">Sell another device</Link>
          <SignOutForm sides={['seller', 'link']} action={signOut}><button className="underline text-grey-text">Sign out</button></SignOutForm></div>
      </div>
    </Page>
  );
}
