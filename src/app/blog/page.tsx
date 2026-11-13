import Link from 'next/link';
import type { Metadata } from 'next';
import { pageMeta } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { SITE } from '@/lib/site-seo';
import { posts } from '@/server/blog';

export const dynamic = 'force-dynamic';
export const metadata = pageMeta(SITE, { title: 'BuyBack Program Blog: Selling Used Devices', path: '/blog', description: 'Guides on selling a used phone, tablet or laptop in Canada: getting it ready, what it is worth and how buyback works.' }) as Metadata;
const trail = [['Home', '/'], ['Blog']] as const;
export default async function Blog() {
  const list = await posts();
  return (
    <Page title="BuyBack Program blog" lead="Guides on selling used devices." trail={trail}>
      {list.length ? <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">{list.map((p) => <li key={p.id} className="border border-border rounded-xl p-6"><p className="text-xs text-grey-text mb-2">{new Date(p.published_at).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric' })}</p><h2 className="font-[var(--font-clash)] text-navy font-semibold text-lg mb-2"><Link className="hover:underline" href={`/blog/${p.slug}`}>{p.title}</Link></h2><p className="text-grey-text text-sm">{p.excerpt}</p></li>)}</ul>
        : <p className="text-grey-text">No posts yet. See <Link className="underline" href="/devices">the devices we buy</Link> or <Link className="underline" href="/#estimator">get a quote</Link>.</p>}
      <JsonLd trail={trail} path="/blog" />
    </Page>
  );
}
