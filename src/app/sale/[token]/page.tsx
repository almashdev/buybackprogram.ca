import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { KeepPlace } from '@almash/kit/ui/keep-place';
import { Page } from '@/components/Chrome';
import { SaleView, type SaleData } from '@/features/seller/SaleView';
import { rpc } from '@/server/db';
import { siteFacts } from '@/server/site';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Your sale | BuyBack Program', robots: { index: false, follow: false } };
const TITLE: Record<string, string> = { offered: 'your offer is ready', accepted: 'thank you, your offer is accepted', final_offer_sent: 'your final offer is ready', paid_out: 'you have been paid', closed: 'you have been paid' };
// The seller's sale by private link (from every email): the offer, accept and sign, the steps, the final offer, messages.
export default async function SalePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f]{32,80}$/.test(token)) notFound();
  const [s, site] = await Promise.all([rpc<SaleData | null>('sale_public', { p_token: token }), siteFacts()]);
  if (!s || s.status === 'requested') notFound();
  return <Page offers={false} title={`${s.first_name === 'there' ? 'Hello' : s.first_name}, ${TITLE[s.status] ?? 'here is your sale'}`} trail={[['Home', '/'], ['Your sale']]}><SaleView s={s} target={{ token }} dropoffOffered={site.dropoff_enabled} /><KeepPlace /></Page>;
}
