import Link from 'next/link';
import type { Metadata } from 'next';
import { pageMeta } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { SITE } from '@/lib/site-seo';
import { catalogue } from '@/server/site';

export const dynamic = 'force-dynamic';
export const metadata = pageMeta(SITE, { title: 'Devices We Buy: Phones, Tablets and Laptops', path: '/devices', description: 'Every phone, tablet and laptop BuyBack Program buys, with a link to the current offer for each model and how we grade condition.' }) as Metadata;
const trail = [['Home', '/'], ['Devices we buy']] as const;
export default async function Devices() {
  const cat = await catalogue();
  return (
    <Page title="Devices we buy" lead="Pick your model to see what we pay today by storage and condition." trail={trail}>
      {cat.types.map((t) => (
        <section key={t.id} id={t.id} aria-labelledby={`h-${t.id}`} className="mb-10">
          <h2 id={`h-${t.id}`} className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-4">{t.plural}</h2>
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{t.models.map((m) => <li key={m.slug}><Link className="block border border-border rounded-lg px-4 py-3 text-navy hover:border-amber" href={`/worth/${m.slug}`}>{m.storages.length ? `What is my ${m.name} worth?` : `${m.name}: ask us for an offer`}</Link></li>)}</ul>
        </section>
      ))}
      <section id="conditions" aria-labelledby="h-cond"><h2 id="h-cond" className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-4">How we grade condition</h2>
        <div className="grid sm:grid-cols-2 gap-5">{cat.conditions.map((c) => <div key={c.id} className="border border-border rounded-xl p-5"><h3 className="font-semibold text-navy mb-1">{c.label}</h3><p className="text-sm text-grey-text mb-2">{c.summary}</p><ul className="list-disc pl-5 text-sm text-grey-text space-y-1">{c.checklist.map((x) => <li key={x}>{x}</li>)}</ul></div>)}</div>
        <p className="text-grey-text mt-6">We do not buy smartwatches or earbuds at the moment. Selling {cat.bulk_threshold} devices or more? <Link className="underline" href="/business">See business sales</Link>.</p></section>
      <JsonLd trail={trail} path="/devices" />
    </Page>
  );
}
