import '@almash/kit/blog/blog.css';
import { notFound } from 'next/navigation';
import { BlogPostView, postMeta } from '@almash/kit/blog/pages';
import { Footer, Navigation } from '@/components/Chrome';
import { NOTES } from '@/features/notes/config';
import { SITE } from '@/lib/site-seo';
import { publishedNote } from '@/server/notes';

export const dynamic = 'force-dynamic';
interface Props { params: Promise<{ slug: string }> }
export async function generateMetadata({ params }: Props) {
  const p = await publishedNote((await params).slug);
  return p ? postMeta(SITE, NOTES, p) : { title: 'Not found', robots: { index: false } };
}
export default async function Note({ params }: Props) {
  const p = await publishedNote((await params).slug);
  if (!p) notFound();
  return <><Navigation /><main className="pt-24"><BlogPostView seo={SITE} cfg={NOTES} post={p} /></main><Footer /></>;
}
