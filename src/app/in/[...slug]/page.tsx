import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { pageMeta, placeTitle } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { SITE } from '@/lib/site-seo';
import { catalogue, siteFacts } from '@/server/site';
import { placeBySlug, placeIndex, placeLabel, served } from '@/lib/seo/world';
import { typeTitle } from '@/features/models/groups';
import { placeCards, PLACE_IDS } from '@/lib/seo/data-blocks';
import { VizBoard } from '@almash/kit/seo-viz';
import '@/features/seo/viz';
import { redirectIfRetired } from '@almash/kit/src/seo/removed-pages-next.ts';
import { retiredSlug } from '@/lib/seo/retired';

// almash REQ-071: the hub of one place. A place we do not buy from yet says coming soon.
export const dynamic = 'force-dynamic';
type P = { params: Promise<{ slug: string[] }> };
const get = async (p: P['params']) => { const s = (await p).slug; const place = s.length === 1 ? placeBySlug(s[0]!) : null; if (!place) { redirectIfRetired(`/in/${s.join('/')}`, retiredSlug); notFound(); } return place; };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const p = await get(params); const label = placeLabel(p);
  const say = (where: string) => (served(p) ? `Sell a used phone, tablet or laptop from ${where}. See what we pay by model and mail it in with a prepaid label.` : `Buying used devices from ${where} is coming soon. Today we buy by mail from Canada.`);
  const full = say(label);   // a very long place name says its own name only, to stay within 160 characters
  return pageMeta(SITE, { title: placeTitle(['Sell a Used Device', 'Sell a Device'], p.names, ''), description: (full.length <= 160 ? full : say(p.name)).slice(0, 160), path: `/in/${p.slug}` }) as Metadata;
}
const pill = 'inline-flex px-4 py-2 rounded-full border border-border text-navy text-sm hover:border-amber';
export default async function Hub({ params }: P) {
  const p = await get(params); const [cat, s] = await Promise.all([catalogue(), siteFacts()]); const idx = placeIndex(); const ok = served(p);
  const ref = (q: typeof p) => ({ slug: q.slug, name: q.name, lat: q.lat, lng: q.lng, kind: q.kind, parent: null });
  const facts = placeCards(ref(p), [], PLACE_IDS.filter((x) => x !== 'nearby'));   // what we hold about the place stands here, once (REQ-112)
  const near = idx.nearby(p, 12); const kids = idx.children(p, 24);
  const trail = [['Home', '/'], ['Places', '/in'], [p.name]] as Array<readonly [string, string?]>;
  return (
    <Page title={`Sell a used device in ${p.name}`} trail={trail} lead={ok ? `We buy used phones, tablets and laptops by mail from anywhere in Canada${p.kind === 'country' ? '' : `, including ${placeLabel(p)}`}. Paid by ${s.payout_methods_text}, ${s.payout_time_text}.` : `We do not buy from ${p.country} yet. Buying here is coming soon.`}>
      {p.population ? <p className="text-grey-text mb-8">{p.name} has about {p.population.toLocaleString('en-CA')} people (GeoNames, CC BY 4.0).</p> : null}
      {ok ? cat.types.filter((t) => t.models.some((m) => m.storages.length)).map((t) => <section key={t.id} className="mb-10" aria-labelledby={`t-${t.id}`}><h2 id={`t-${t.id}`} className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-3">{typeTitle(t.plural)} we buy in {p.name}</h2>
        <ul className="flex flex-wrap gap-3">{t.models.filter((m) => m.storages.length).slice(0, 24).map((m) => <li key={m.slug}><Link className={pill} href={`/offer/${m.slug}/in/${p.slug}`}>Sell my {m.name}</Link></li>)}</ul><p className="mt-3"><Link className="underline text-navy" href={`/sell-${t.id}`}>Every model of {t.plural} we buy</Link></p></section>) : null}
      {facts.sections.length ? <section className="mb-10" aria-label={`About ${p.name}`}><VizBoard sections={facts.sections} />{facts.sources.length ? <p className="text-grey-text text-xs mt-3 max-w-[47.5rem]">Sources: {facts.sources.map((x) => x.name).join('; ')}.</p> : null}</section> : null}
      {kids.length ? <section className="mb-10" aria-labelledby="kids"><h2 id="kids" className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-3">{p.kind === 'country' ? 'Provinces and states' : 'Biggest places'}</h2><ul className="flex flex-wrap gap-3">{kids.map((q) => <li key={q.slug}><Link className={pill} href={`/in/${q.slug}`}>{q.name}</Link></li>)}</ul></section> : null}
      {near.length ? <section aria-labelledby="near"><h2 id="near" className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-3">Nearby places</h2><ul className="flex flex-wrap gap-3">{near.map((q) => <li key={q.slug}><Link className={pill} href={`/in/${q.slug}`}>{q.name}</Link></li>)}</ul></section> : null}
      <JsonLd trail={trail} path={`/in/${p.slug}`} />
    </Page>
  );
}
