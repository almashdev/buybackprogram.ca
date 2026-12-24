import Link from 'next/link';
import type { Metadata } from 'next';
import { pageMeta } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { SITE } from '@/lib/site-seo';
import { siteSearch } from '@/server/howto';

export const dynamic = 'force-dynamic';
type P = { searchParams: Promise<{ q?: string }> };
export async function generateMetadata({ searchParams }: P): Promise<Metadata> {
  const meta = pageMeta(SITE, { title: 'Search: Prices, Guides and Pages', path: '/search', description: 'Search BuyBack Program for the price of your phone, tablet or laptop, a guide to get it ready to sell, or a page of the site.' }) as Metadata;
  return (await searchParams).q ? { ...meta, robots: { index: false, follow: true } } : meta;
}
const trail = [['Home', '/'], ['Search']] as const;
// Site search: models we buy (by name and by what people call them), the guides and the fixed pages.
export default async function Search({ searchParams }: P) {
  const q = ((await searchParams).q ?? '').trim().slice(0, 80);
  const exact = `my ${q.toLowerCase()} worth`; // the model typed in full comes before its Pro and Max
  const r = (await siteSearch(q)).sort((a, b) => Number(b.title.toLowerCase().includes(exact)) - Number(a.title.toLowerCase().includes(exact)));
  return (
    <Page title="Search" lead="Type a model, like iPhone 13 or Galaxy S22, or a question." trail={trail}>
      <form action="/search" className="flex gap-2 max-w-[640px] mb-8" role="search"><label htmlFor="q" className="sr-only">Search the site</label>
        <input id="q" name="q" defaultValue={q} maxLength={80} className="flex-1 min-w-0 px-4 py-3 rounded-lg border border-border bg-card text-navy" placeholder="For example: iPad Air" />
        <button data-bm="primary" className="bg-amber text-navy font-semibold px-6 rounded-lg min-h-11">Search</button></form>
      {q ? r.length ? <ul className="space-y-3 max-w-[760px]">{r.map((x) => <li key={x.path}><Link href={x.path} className="block rounded-xl border border-border bg-card p-4 hover:border-amber"><span className="text-xs uppercase tracking-wider text-grey-text">{x.kind}</span>
          <span className="block font-semibold text-navy">{x.title}</span><span className="block text-sm text-grey-text">{x.note}</span></Link></li>)}</ul>
        : <p className="text-grey-text">Nothing found for &quot;{q}&quot;. Try the model name as it appears in your settings, or <Link className="underline" href="/devices">see every device we buy</Link>. You can also ask us in the chat.</p>
        : <p className="text-grey-text">Or browse <Link className="underline" href="/devices">every device we buy</Link> and <Link className="underline" href="/guides">the guides to get it ready to sell</Link>.</p>}
      <JsonLd trail={trail} path="/search" />
    </Page>
  );
}
