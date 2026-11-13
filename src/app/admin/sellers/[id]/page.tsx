import { notFound } from 'next/navigation';
import { Card, Head, Kv, cad } from '@/features/portal/ui';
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
      <Head title={`Viewing as ${d.home.name ?? 'seller'}`} purpose="Read only. This is what the seller sees in their account. Nothing here can be changed, and this view is recorded in the audit log." />
      <Card title="Account"><Kv rows={[['Email', d.home.email], ['ID check', d.home.identity], ['Payout method', d.home.payout_method], ['Paid so far', cad(d.home.paid_cents)]]} /></Card>
      {d.sales.map((s) => <Card key={s.id} title={`${s.code}: ${s.title}`}><SaleView s={s} target={{}} dropoffOffered={site.dropoff_enabled} readOnly /></Card>)}
    </>
  );
}
