import { notFound, permanentRedirect } from 'next/navigation';
import { seoPage } from '@/features/seo/data';

export const dynamic = 'force-dynamic';
// The national "sell my <model>" address carries the same offer as the worth page, so it answers a permanent redirect
// there (one page per offer, no duplicate).
export default async function SellModel({ params }: { params: Promise<{ model: string }> }) {
  const d = await seoPage('worth', (await params).model, null);
  if (d.status === 'redirect' && d.to) permanentRedirect(d.to);
  if (d.status !== 'ok' || !d.model) notFound();
  permanentRedirect(`/worth/${d.model.slug}`);
}
