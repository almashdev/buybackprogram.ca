import { notFound } from 'next/navigation';
import { IndustryPage, industryMetadata } from '@/features/seo/IndustryPage';

export const dynamic = 'force-dynamic';
type P = { params: Promise<{ industry: string; place?: string[] }> };
const one = (p?: string[]) => (p && p.length === 1 ? p[0]! : null);
export const generateMetadata = async ({ params }: P) => { const q = await params; return industryMetadata('samsung-galaxy', q.industry, one(q.place)); };
export default async function SellIndustry({ params }: P) {
  const q = await params;
  if (q.place && q.place.length > 1) notFound();
  return <IndustryPage type="samsung-galaxy" industry={q.industry} place={one(q.place)} />;
}
