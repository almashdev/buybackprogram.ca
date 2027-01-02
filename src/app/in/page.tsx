import Link from 'next/link';
import type { Metadata } from 'next';
import { pageMeta } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { SITE } from '@/lib/site-seo';
import { placeBySlug, placeIndex } from '@/lib/seo/world';

export const dynamic = 'force-dynamic';
export const generateMetadata = (): Metadata => pageMeta(SITE, { title: 'Where We Buy Used Phones and Laptops', description: 'We buy used phones, tablets and laptops by mail from anywhere in Canada. Pick your province to see what we pay in your area.', path: '/in' }) as Metadata;
const trail = [['Home', '/'], ['Places']] as const;
export default function Places() {
  const ca = placeBySlug('canada'); const prov = ca ? placeIndex().children(ca, 20) : [];
  return (
    <Page title="Where we buy used devices" trail={trail} lead="We buy by mail from anywhere in Canada. Buying from other countries is coming soon.">
      <ul className="flex flex-wrap gap-3">{ca ? <li><Link className="inline-flex px-4 py-2 rounded-full border border-border text-navy text-sm hover:border-amber" href={`/in/${ca.slug}`}>All of Canada</Link></li> : null}
        {prov.map((p) => <li key={p.slug}><Link className="inline-flex px-4 py-2 rounded-full border border-border text-navy text-sm hover:border-amber" href={`/in/${p.slug}`}>{p.name}</Link></li>)}</ul>
      <JsonLd trail={trail} path="/in" />
    </Page>
  );
}
