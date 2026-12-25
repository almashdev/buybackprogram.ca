import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Page } from '@/components/Chrome';
import type { SaleData } from '@/features/seller/SaleView';
import { ReviewForm } from '@/features/seller/ReviewForm';
import { rpc } from '@/server/db';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Review your sale | BuyBack Program', robots: { index: false, follow: false } };
// The review page for a paid sale, from the review email. One review per sale.
export default async function Review({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f]{32,80}$/.test(token)) notFound();
  const s = await rpc<SaleData | null>('sale_public', { p_token: token });
  if (!s || !['paid_out', 'closed'].includes(s.status)) notFound();
  return <Page offers={false} title={`${s.first_name === 'there' ? 'Hello' : s.first_name}, how did we do?`} trail={[['Home', '/'], ['Your review']]}>
    <div className="max-w-[40rem]"><p className="text-grey-text mb-6">You sold us your {s.title}. Your review helps other people decide where to sell. We publish every honest review, high or low.</p><ReviewForm token={token} /></div>
  </Page>;
}
