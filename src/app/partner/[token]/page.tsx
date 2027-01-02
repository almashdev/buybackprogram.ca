import { exact } from '@/lib/cad';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Page } from '@/components/Chrome';
import { env } from '@/lib/env';
import { rpc } from '@/server/db';
import { longDate } from '@/server/site';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Your partner page | BuyBack Program', robots: { index: false, follow: false } };
interface Portal { name: string; slug: string; commission_cents: number; active: boolean; next_cents: number | null; next_from: string | null; leads_30d: number; leads: number; owed_cents: number; paid_cents: number; earnings: Array<{ at: string; cents: number; paid_at: string | null; device: string | null }> }
// A referral partner's own page by private link: their link, what it brought and what they earned. No seller details.
export default async function PartnerPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f]{32,80}$/.test(token)) notFound();
  const p = await rpc<Portal | null>('partner_portal', { p_token: token });
  if (!p) notFound();
  const link = `${env.appUrl}/?ref=${p.slug}`;
  return (
    <Page offers={false} title={`${p.name}: your partner page`} trail={[['Home', '/'], ['Partner page']]}>
      <div className="max-w-[47.5rem] space-y-6">
        {!p.active ? <p className="rounded-lg bg-secondary px-4 py-3 text-navy">This partnership is paused. Your link still works, but new sales do not earn a commission.</p> : null}
        <section className="rounded-xl border border-border bg-card p-6"><h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-2">Your link</h2>
          <p className="font-mono text-navy break-all bg-secondary rounded-lg px-3 py-2">{link}</p>
          <p className="text-sm text-grey-text mt-2">Share it with people who have a phone, tablet or laptop to sell. A request made within 30 days of opening your link is yours. You earn {exact(p.commission_cents)} for each device we buy and pay for.{p.next_cents !== null ? ` From ${p.next_from} it is ${exact(p.next_cents)}.` : ''}</p></section>
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">{[['Requests, 30 days', String(p.leads_30d)], ['Requests in all', String(p.leads)], ['Owed to you', exact(p.owed_cents)], ['Paid to you', exact(p.paid_cents)]].map(([k, v]) =>
          <div key={k} className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-grey-text">{k}</p><p className="font-[var(--font-clash)] text-navy text-2xl font-bold">{v}</p></div>)}</section>
        <section className="rounded-xl border border-border bg-card p-6"><h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-3">Earnings</h2>
          {p.earnings.length ? <ul className="divide-y divide-border text-sm">{p.earnings.map((e) => <li key={e.at} className="py-2 flex justify-between gap-3"><span>{longDate(e.at)}{e.device ? `, ${e.device}` : ''}</span><span>{exact(e.cents)} {e.paid_at ? `(paid ${longDate(e.paid_at)})` : '(owed)'}</span></li>)}</ul>
            : <p className="text-grey-text text-sm">Nothing yet. Earnings show here once a sale from your link is paid.</p>}</section>
      </div>
    </Page>
  );
}
