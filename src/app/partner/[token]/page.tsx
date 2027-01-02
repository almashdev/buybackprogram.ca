import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CONSENT_TEXT } from '@almash/kit/esign';
import { Page } from '@/components/Chrome';
import { EndPartnership, SignTerms } from '@/features/partner/Terms';
import { endView, partnerNotice, termsView, type PartnerTerms } from '@/features/partner/words';
import { env } from '@/lib/env';
import { rpc } from '@/server/db';
import { dollars, longDate } from '@/server/site';
import { KINDS, monthLabel, outcome, sums, type Statement } from '@/features/partner-statements/doc';
import { cadExact } from '@/lib/cad';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Your partner page | BuyBack Program', robots: { index: false, follow: false }, referrer: 'no-referrer' };
interface Portal extends PartnerTerms { name: string; slug: string; commission_cents: number; next_cents: number | null; next_from: string | null; leads_30d: number; leads: number; owed_cents: number; paid_cents: number; statements: Statement[]; earnings: Array<{ at: string; cents: number; paid_at: string | null; device: string | null }> }
// A referral partner's own page by private link: their link, what it brought and what they earned. No seller details.
export default async function PartnerPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f]{32,80}$/.test(token)) notFound();
  const p = await rpc<Portal | null>('partner_portal', { p_token: token });
  if (!p) notFound();
  const link = `${env.appUrl}/?ref=${p.slug}`, notice = partnerNotice(p), terms = termsView(p, '', token), end = endView(p);
  return (
    <Page offers={false} title={`${p.name}: your partner page`} trail={[['Home', '/'], ['Partner page']]}>
      <div className="max-w-[47.5rem] space-y-6">
        {notice ? <p className="rounded-lg bg-secondary px-4 py-3 text-navy">{notice}</p> : null}
        {terms?.sign ? <section id="terms" className="rounded-xl border border-border bg-card p-6 scroll-mt-24"><h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-2">{terms.heading}</h2>
          <p className="text-navy mb-4">{terms.sign.why}</p><SignTerms key={terms.sign.sha256} token={token} body={terms.sign.body} sha256={terms.sign.sha256} consent={CONSENT_TEXT} /></section> : null}
        <section className="rounded-xl border border-border bg-card p-6"><h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-2">Your link</h2>
          <p className="font-mono text-navy break-all bg-secondary rounded-lg px-3 py-2">{link}</p>
          <p className="text-sm text-grey-text mt-2">Share it with people who have a phone, tablet or laptop to sell. A request made within 30 days of opening your link is yours. You earn {dollars(p.commission_cents)} for each device we buy and pay for.{p.next_cents !== null ? ` From ${p.next_from} it is ${dollars(p.next_cents)}.` : ''}</p></section>
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">{[['Requests, 30 days', String(p.leads_30d)], ['Requests in all', String(p.leads)], ['Owed to you', cadExact(p.owed_cents)], ['Paid to you', cadExact(p.paid_cents)]].map(([k, v]) =>
          <div key={k} className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-grey-text">{k}</p><p className="font-[var(--font-clash)] text-navy text-2xl font-bold">{v}</p></div>)}</section>
        {p.statements.length ? <section className="rounded-xl border border-border bg-card p-6"><h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-1">Your statements</h2>
          <p className="text-sm text-grey-text mb-3">One for each month, paid by Interac e-Transfer.</p>
          <ul className="divide-y divide-border text-sm">{p.statements.map((s) => <li key={s.month} className="py-3">
            <details><summary className="cursor-pointer min-h-11"><span className="font-semibold text-navy">{monthLabel(s.month)}</span><span className="block text-grey-text">{outcome(s)}</span></summary>
              <ul className="mt-2 space-y-2">{s.lines.map((l, i) => <li key={i} className="flex justify-between gap-3"><span className="min-w-0">{l.label}<span className="block text-grey-text">{longDate(l.on)}{l.kind === 'earning' ? '' : `, ${KINDS[l.kind].toLowerCase()}`}{l.why ? `: ${l.why}` : ''}</span></span><span className="shrink-0">{cadExact(l.cents)}</span></li>)}</ul>
              <dl className="mt-3 border-t border-border pt-2">{sums(s).map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="text-grey-text">{k}</dt><dd className="font-semibold text-navy">{v}</dd></div>)}</dl>
            </details>
            <a className="mt-1 inline-flex min-h-11 items-center underline text-navy" href={`/partner/${token}/statement/${s.month.slice(0, 7)}/pdf`} target="_blank" rel="noopener">{monthLabel(s.month)} statement (PDF)</a></li>)}</ul></section> : null}
        <section className="rounded-xl border border-border bg-card p-6"><h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-3">Earnings</h2>
          {p.earnings.length ? <ul className="divide-y divide-border text-sm">{p.earnings.map((e) => <li key={e.at} className="py-2 flex justify-between gap-3"><span>{longDate(e.at)}{e.device ? `, ${e.device}` : ''}</span><span>{cadExact(e.cents)} {e.paid_at ? `(paid ${longDate(e.paid_at)})` : '(owed)'}</span></li>)}</ul>
            : <p className="text-grey-text text-sm">Nothing yet. Earnings show here once a sale from your link is paid.</p>}</section>
        {terms?.copies.length ? <section id={terms.sign ? undefined : 'terms'} className="rounded-xl border border-border bg-card p-6 scroll-mt-24"><h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-3">Signed terms</h2>
          <ul className="divide-y divide-border text-sm">{terms.copies.map((c) => <li key={c.url} className="py-2 flex flex-wrap justify-between gap-3"><span>{c.line}</span><a href={c.url} target="_blank" rel="noopener" className="underline">{c.label}</a></li>)}</ul></section> : null}
        {end ? <details className="rounded-xl border border-border bg-card p-6"><summary className="cursor-pointer font-semibold text-navy">{end.title}</summary><p className="text-sm text-grey-text my-3">{end.text}</p><EndPartnership token={token} button={end.button} confirm={end.confirm} /></details> : null}
      </div>
    </Page>
  );
}
