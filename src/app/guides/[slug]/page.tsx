import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { pageMeta } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { Md } from '@/features/howto/Md';
import { SITE } from '@/lib/site-seo';
import { howto } from '@/server/howto';
import { longDate } from '@/server/site';

export const dynamic = 'force-dynamic';
type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const g = await howto((await params).slug);
  if (!g) return { title: 'Guide not found', robots: { index: false } };
  return { ...(pageMeta(SITE, { title: g.title, path: `/guides/${g.slug}`, description: g.summary }) as Metadata), ...(g.index ? {} : { robots: { index: false, follow: true } }) };
}
export default async function Guide({ params }: P) {
  const g = await howto((await params).slug);
  if (!g) notFound();
  const path = `/guides/${g.slug}`;
  const trail = [['Home', '/'], ['Guides', '/guides'], [g.title]] as const;
  return (
    <Page title={g.title} lead={`${g.summary} About ${g.minutes} minutes.`} trail={trail}>
      <div className="grid lg:grid-cols-[1fr_300px] gap-10">
        <article className="max-w-[720px]"><Md md={g.body_md} /><p className="text-xs text-grey-text mt-8">Checked on {longDate(g.updated_on)}. Menu names can change with a software update.</p></article>
        <aside className="space-y-6">
          {g.models.length ? <section aria-labelledby="g-models"><h2 id="g-models" className="font-semibold text-navy mb-2">Models this applies to</h2><ul className="space-y-1">{g.models.map((m) => <li key={m.slug}><Link className="underline text-navy text-sm" href={`/worth/${m.slug}`}>What is my {m.name} worth?</Link></li>)}</ul></section> : null}
          {g.others.length ? <section aria-labelledby="g-more"><h2 id="g-more" className="font-semibold text-navy mb-2">More guides</h2><ul className="space-y-1">{g.others.map((o) => <li key={o.slug}><Link className="underline text-navy text-sm" href={`/guides/${o.slug}`}>{o.title}</Link></li>)}</ul></section> : null}
          <Link data-bm="primary" className="inline-block bg-amber text-navy font-semibold px-5 py-3 rounded-lg" href="/#estimator">Get my quote</Link>
        </aside>
      </div>
      <JsonLd trail={trail} path={path} nodes={[{ '@type': 'Article', headline: g.title, description: g.summary, datePublished: g.updated_on, dateModified: g.updated_on, author: { '@type': 'Organization', name: 'BuyBack Program', url: SITE.origin }, url: `${SITE.origin}${path}` }]} />
    </Page>
  );
}
