import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import '@almash/kit/personal-page/personal-page.css';
import '@almash/kit/plans/plans.css';
import '@/features/staff-pages/staff-pages.css';
import { pageCards, pageMetaOf } from '@/features/staff-pages/model';
import { PublicPage } from '@/features/staff-pages/PublicPage';
import { ORIGIN } from '@/lib/site-seo';
import { catalogue } from '@/server/site';
import { formStamp, photoPath, staffPage } from '@/server/staff-pages';

export const dynamic = 'force-dynamic';
// A Sales person's page on their own domain (Pro). Only src/proxy.ts leads here, for a proven domain of a live page; the address
// itself answers 404. No menu, chat or cookie: the page is the person's. Its links lead to this site and name the page.
const read = cache((handle: string) => staffPage(handle));
type P = { params: Promise<{ handle: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const p = await read((await params).handle);
  if (!p?.domain) return { title: 'Page not found', robots: { index: false, follow: false } };
  const m = pageMetaOf(p), url = `https://${p.domain}/`, photo = photoPath(p);
  return { ...m, applicationName: p.name, manifest: null, alternates: { canonical: url }, openGraph: { ...m, url, type: 'website', images: photo ? [`https://${p.domain}${photo}`] : undefined } };
}
export default async function OwnPage({ params }: P) {
  const p = await read((await params).handle);
  if (!p?.domain) notFound();
  return <div className="min-h-dvh bg-background"><PublicPage page={p} items={pageCards(await catalogue(), p.items, ORIGIN, p.handle)} photo={photoPath(p)} home={`${ORIGIN}/?via=${p.handle}`} stamp={formStamp(p.handle)} /></div>;
}
