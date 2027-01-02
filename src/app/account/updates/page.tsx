import Link from 'next/link';
import { Page } from '@/components/Chrome';
import { rpc } from '@/server/db';
import { requireSeller } from '@/server/seller';
import { longDate } from '@/server/site';

interface Notices { unread: number; rows: Array<{ id: string; title: string; body: string; link: string | null; urgent: boolean; at: string; read: boolean }> }
// Every update we sent the seller, newest first: the same news as the email, kept in the account. Opening the page marks them read.
export default async function Updates() {
  const me = await requireSeller();
  const n = await rpc<Notices>('seller_notices', { p_seller: me.id, p_limit: 50 });
  if (n.unread) await rpc('seller_notices_read', { p_seller: me.id });
  return (
    <Page offers={false} title="Your updates" trail={[['Home', '/'], ['Your account', '/account'], ['Updates']]}>
      <div className="max-w-[47.5rem] space-y-4">
        <p className="text-grey-text">Everything we have sent you about your sales, newest first. We email every update, and text you as well when something needs your answer soon. <Link className="underline text-navy" href="/account/emails">Choose your emails and texts</Link>.</p>
        {n.rows.length ? <ul className="space-y-3">{n.rows.map((r) => <li key={r.id} data-row={r.id} className={`rounded-xl border bg-card p-5 ${r.urgent && !r.read ? 'border-amber' : 'border-border'}`}>
          <span className="flex flex-wrap justify-between gap-2"><span className="font-semibold text-navy">{r.read ? null : <span className="sr-only">New: </span>}{r.title}</span><span className="text-sm text-grey-text">{longDate(r.at)}</span></span>
          <span className="block text-navy mt-1">{r.body}</span>
          {r.link ? <Link className="inline-block underline text-navy mt-2" href={r.link}>{r.link === '/account' ? 'Open your account' : r.link === '/account/profile' ? 'Open payout details' : r.link.startsWith('/worth/') ? 'See the price' : 'Open the sale'}</Link> : null}</li>)}</ul>
          : <p className="text-grey-text">No updates yet. When we send you an offer or news about a sale, it shows here too.</p>}
      </div>
    </Page>
  );
}
