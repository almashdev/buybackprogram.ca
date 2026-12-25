import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { article, pageMeta } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { sanitizeHtml } from '@/lib/sanitize';
import { SITE } from '@/lib/site-seo';
import { post } from '@/server/blog';

export const dynamic = 'force-dynamic';
type P = { params: Promise<{ slug: string }> };
const fit = (s: string, min: number, max: number, pad: string) => { const t = s.trim().slice(0, max); return t.length < min ? `${t}${pad}`.slice(0, max) : t; };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const p = await post((await params).slug);
  if (!p) return { title: 'Post not found', robots: { index: false } };
  return pageMeta(SITE, { title: fit(p.title, 20, 60, ' | BuyBack Program Blog'), description: fit(p.meta_description ?? p.excerpt ?? p.title, 70, 160, '. Read the full guide on the BuyBack Program blog, with steps for selling a used device in Canada.'), path: `/blog/${p.slug}`, type: 'article', published: p.published_at }) as Metadata;
}
export default async function BlogPost({ params }: P) {
  const p = await post((await params).slug);
  if (!p) notFound();
  const trail = [['Home', '/'], ['Blog', '/blog'], [p.title]] as const;
  return (
    <Page title={p.title} lead={p.excerpt} trail={trail}>
      <article className="prose max-w-[47.5rem]" dangerouslySetInnerHTML={{ __html: sanitizeHtml(p.content_html ?? '') }} />
      <JsonLd trail={trail} path={`/blog/${p.slug}`} nodes={[article(SITE, { headline: p.title, path: `/blog/${p.slug}`, description: p.excerpt, published: p.published_at, author: 'BuyBack Program' })]} />
    </Page>
  );
}
