import '@almash/kit/blog/blog.css';
import { notFound } from 'next/navigation';
import { BlogPostView, postMeta } from '@almash/kit/blog/pages';
import { Footer, JsonLd, Navigation } from '@/components/Chrome';
import { OfferBar } from '@/components/OfferBar';
import { NOTES } from '@/features/notes/config';
import { SITE } from '@/lib/site-seo';
import { publishedNote } from '@/server/notes';

export const dynamic = 'force-dynamic';
interface Props { params: Promise<{ slug: string }> }
export async function generateMetadata({ params }: Props) {
  const p = await publishedNote((await params).slug);
  if (p) {
    const m = postMeta(SITE, NOTES, p);
    const d = m.description ?? '';
    return d.length >= 70 ? m : { ...m, description: `${d} A note from the BuyBack Program team on selling used phones, tablets and laptops in Canada.`.trim() };
  }
  return { title: 'Not found', robots: { index: false } };
}
export default async function Note({ params }: Props) {
  const p = await publishedNote((await params).slug);
  if (!p) notFound();
  return <><JsonLd trail={[['Home', '/'], ['Notes', '/notes'], [p.title]]} path={`/notes/${p.slug}`} /><Navigation /><main className="pt-24"><BlogPostView seo={SITE} cfg={NOTES} post={p} /></main><OfferBar /><Footer /></>;
}
