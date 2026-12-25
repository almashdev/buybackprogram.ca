import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import '@almash/kit/personal-page/personal-page.css';
import '@almash/kit/plans/plans.css';
import '@/features/staff-pages/staff-pages.css';
import { pageMeta } from '@almash/kit/seo';
import { Footer, JsonLd, Navigation } from '@/components/Chrome';
import { pageCards, pageMetaOf } from '@/features/staff-pages/model';
import { PublicPage } from '@/features/staff-pages/PublicPage';
import { SITE } from '@/lib/site-seo';
import { catalogue } from '@/server/site';
import { photoPath, staffPage } from '@/server/staff-pages';

export const dynamic = 'force-dynamic';
// A Sales person's public page (REQ-115, 0110) on this site's address. A draft, a page taken down and a suspended person are a 404.
const read = cache((handle: string) => staffPage(handle));
type P = { params: Promise<{ handle: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const p = await read((await params).handle);
  if (!p) return { title: 'Page not found', robots: { index: false, follow: false } };
  const m = pageMeta(SITE, { ...pageMetaOf(p), rawTitle: true, path: `/p/${p.handle}` }) as Metadata;
  // one page, one address in search: the own domain when there is one
  return p.domain ? { ...m, alternates: { canonical: `https://${p.domain}/` } } : m;
}
export default async function StaffPage({ params }: P) {
  const p = await read((await params).handle);
  if (!p) notFound();
  const cat = await catalogue();
  return (
    <>
      <Navigation />
      <div className="pt-[68px] bg-background"><PublicPage page={p} items={pageCards(cat, p.items)} photo={photoPath(p)} home="/" /></div>
      <JsonLd trail={[['Home', '/'], ['Contact', '/contact'], [p.name]]} path={`/p/${p.handle}`} />
      <Footer />
    </>
  );
}
