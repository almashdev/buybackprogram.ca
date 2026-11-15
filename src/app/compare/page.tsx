import Link from 'next/link';
import type { Metadata } from 'next';
import { pageMeta } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { SITE } from '@/lib/site-seo';
import { catalogue } from '@/server/site';

export const dynamic = 'force-dynamic';
export const metadata = pageMeta(SITE, { title: 'Sell, Trade In or Sell It Yourself?', path: '/compare', description: 'For each device we buy: what we pay today next to a trade-in or a private sale, with what each way asks of you. Our own prices and terms only.' }) as Metadata;
const trail = [['Home', '/'], ['Compare']] as const;
// The hub of the comparison pages: every model with a current price, both comparisons.
export default async function CompareHub() {
  const cat = await catalogue();
  return (
    <Page title="Sell it to us, trade it in or sell it yourself?" lead="Pick your model. Each page puts our price for it today next to the other ways to part with it." trail={trail}>
      {cat.types.map((t) => { const priced = t.models.filter((m) => m.storages.length); return priced.length ? (
        <section key={t.id} aria-labelledby={`c-${t.id}`} className="mb-8"><h2 id={`c-${t.id}`} className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-3">{t.plural}</h2>
          <ul className="grid sm:grid-cols-2 gap-2 text-sm">{priced.map((m) => <li key={m.slug} className="rounded-lg border border-border px-4 py-3"><span className="block font-semibold text-navy mb-1">{m.name}</span>
            <Link className="underline text-navy mr-4" href={`/compare/sell-vs-trade-in/${m.slug}`}>Sell or trade in</Link><Link className="underline text-navy" href={`/compare/sell-vs-private-sale/${m.slug}`}>Sell to us or yourself</Link></li>)}</ul></section>) : null; })}
      <p className="text-xs text-grey-text">BuyBack Program is not affiliated with any store, carrier or marketplace. We only state our own prices and terms.</p>
      <JsonLd trail={trail} path="/compare" />
    </Page>
  );
}
