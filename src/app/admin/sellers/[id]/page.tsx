import { exact } from '@/lib/cad';
import { notFound } from 'next/navigation';
import { History } from '@almash/kit/inbox/History';
import '@almash/kit/inbox/inbox.css';
import { ActForm } from '@/features/portal/Act';
import { Card, Head, Kv } from '@/features/portal/ui';
import { SaleView, type SaleData } from '@/features/seller/SaleView';
import { ask, requireAdmin } from '@/server/staff';
import { siteFacts } from '@/server/site';

// View-as, read only: the seller's portal exactly as they see it, with no buttons. Every opening is in the audit log.
export default async function SellerAs({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin('/admin');
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [d, site] = await Promise.all([ask<{ home: { name: string | null; email: string; identity: string; paid_cents: number; payout_method: string | null } | null; sales: SaleData[] }>('admin_read', 'seller_view', { seller_id: id }).catch(() => null), siteFacts()]);
  if (!d?.home) notFound();
  return (
    <>
      <Head title={`Viewing as ${d.home.name ?? 'seller'}`} purpose="Read only: what the seller sees. This view is recorded in the audit log." />
      <Card title="Account"><Kv rows={[['Email', d.home.email], ['ID check', d.home.identity], ['Payout method', d.home.payout_method], ['Paid so far', exact(d.home.paid_cents)]]} /></Card>
      <Card title="Everything with this seller"><History person={`seller:${id}`} /></Card>
      <Card title="Join another account into this one"><p className="pm" style={{ marginBottom: '.5rem' }}>For one person with two accounts. Everything moves here, both addresses sign in to this account and both get an email. This cannot be undone from the portal.</p>
        <ActForm call="admin_do" name="seller_merge" hidden={{ keep_id: id }} label="Join the accounts" confirm="Move everything from that account into this one?" done="Joined.">
          <label className="pl" htmlFor="mg-e">Email address of the other account</label><input id="mg-e" name="merge_email" type="email" className="pi" required />
          <label className="pl" htmlFor="mg-r">Why they are the same person</label><input id="mg-r" name="reason" className="pi" maxLength={300} placeholder="Confirmed by phone" required />
        </ActForm></Card>
      {d.sales.map((s) => <Card key={s.id} title={`${s.code}: ${s.title}`}><SaleView s={s} target={{}} dropoffOffered={site.dropoff_enabled} readOnly /></Card>)}
    </>
  );
}
