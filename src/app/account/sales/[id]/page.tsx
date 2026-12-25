import { notFound } from 'next/navigation';
import { Page } from '@/components/Chrome';
import { SaleView, type SaleData } from '@/features/seller/SaleView';
import { rpc } from '@/server/db';
import { requireSeller } from '@/server/seller';
import { siteFacts } from '@/server/site';
import { walletReady } from '@/server/wallet';

// One sale in the seller's account. Another seller's sale is simply not found.
export default async function AccountSale({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const me = await requireSeller(`/account/sales/${id}`);
  const [s, site] = await Promise.all([rpc<SaleData | null>('seller_sale', { p_seller: me.id, p_id: id }), siteFacts()]);
  if (!s) notFound();
  return <Page offers={false} title={s.title} trail={[['Home', '/'], ['Your account', '/account'], [s.code]]}><SaleView s={s} target={{ id }} dropoffOffered={site.dropoff_enabled} account />{walletReady() && ['accepted', 'label_sent', 'dropoff_booked', 'received', 'inspected', 'final_offer_sent', 'final_offer_accepted', 'paid_out'].includes(s.status) ? <p><a href={`/account/sales/${id}/wallet`} className="underline" data-testid="wallet-add">Add to Apple Wallet</a></p> : null}</Page>;
}
