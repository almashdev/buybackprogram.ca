import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { redirectIfRetired } from '@almash/kit/src/seo/removed-pages-next.ts';
import { retiredSlug } from '@/lib/seo/retired';
import { faq as faqLd, pageMeta, placeTitle, service } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { CallInvite } from '@/features/calls/CallInvite';
import { LeadForm } from '@/features/forms/LeadForm';
import { businessBenefits } from '@/features/home/content';
import { SITE } from '@/lib/site-seo';
import { ontario } from '@/lib/seo/grid';
import { dollars, siteFacts } from '@/server/site';
import { VizBoard, VizFaq, type VizSection } from '@almash/kit/seo-viz';
import { linksSection } from './viz';
import { industryPage } from './data';

// BB5: one device type for one industry (/business/sell-<type>/<industry>, and /<place>). Bulk terms come from
// settings, prices from the table; a pair that makes no sense does not exist.
const cap = (s: string) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());
async function load(type: string, industry: string, place: string | null) { const d = await industryPage(type, industry, place); if (d.status !== 'ok') { redirectIfRetired(`/business/sell-${type}/${industry}${place ? `/${place}` : ''}`, retiredSlug); notFound(); } return d; }
const titleFor = (plural: string, i: { name: string; plural: string }, place: { slug: string; name: string } | null) => { const p = cap(i.plural), few = p.replace(/^Delivery And /, '').replace(/ (Companies|Brokerages|Stores)$/, ''), kind = plural.replace(/^(Samsung|Google|Other) /, '');
  return placeTitle([`Sell ${plural} from ${p}`, `${plural} from ${p}`, `${kind} from ${few}`, `${few}: ${kind}`], place ? ontario(place) : null, ': One Bulk Quote'); };
export async function industryMetadata(type: string, industry: string, place: string | null): Promise<Metadata> {
  const d = await load(type, industry, place);
  const where = d.place ? ` in ${d.place.name}` : '';
  const path = `/business/sell-${d.type.id}/${d.industry.slug}${d.place ? `/${d.place.slug}` : ''}`;
  return pageMeta(SITE, { title: titleFor(d.type.plural, d.industry, d.place), path, noindex: !d.index,
    description: `One quote, one collection and one payment for your ${d.industry.name}'s used ${d.type.plural}${where}. Every device erased and listed on your statement.`.slice(0, 160) }) as Metadata;
}
export async function IndustryPage({ type, industry, place }: { type: string; industry: string; place: string | null }) {
  const [d, s] = await Promise.all([load(type, industry, place), siteFacts()]);
  const where = d.place ? ` in ${d.place.name}` : '';
  const base = `/business/sell-${d.type.id}/${d.industry.slug}`, path = d.place ? `${base}/${d.place.slug}` : base;
  const trail = [['Home', '/'], ['Business sales', '/business'], ...(d.place ? [[`${d.type.plural} from ${d.industry.plural}`, base] as const, [d.place.name] as const] : [[`${d.type.plural} from ${d.industry.plural}`] as const])] as Array<readonly [string, string?]>;
  const sections: VizSection[] = [
    { id: 'uses', heading: `What we usually buy from ${d.industry.plural}`, icon: 'building', paras: [d.industry.uses] },
    { id: 'prices', heading: `Top prices for ${d.type.plural} today`, icon: 'dollar', paras: [], stats: d.models[0] ? [{ value: dollars(d.models[0].top_cents), label: `Top offer: ${d.models[0].name}`, icon: 'dollar' }] : undefined,
      links: d.models.map((m) => ({ href: `/worth/${m.slug}`, label: m.name })) },
    { id: 'terms', heading: 'Bulk terms', icon: 'fleet', paras: [...businessBenefits(s), `Paid by ${s.payout_methods_text}, ${s.payout_time_text}.`, ...(d.place ? [`From ${d.place.name}: courier pickup from ${s.bulk_pickup_min_devices} devices; smaller lots ship with prepaid labels, usually ${d.place.days_min} to ${d.place.days_max} business days${d.place.carrier_confirmed ? '' : ' (an estimate)'}.`] : [])],
      stats: d.place ? [{ value: `${d.place.days_min} to ${d.place.days_max}`, unit: 'business days', label: `Prepaid label from ${d.place.name}`, icon: 'route' }] : undefined },
    linksSection('others', `Other devices from ${d.industry.plural}`, d.other_types.map((t) => ({ href: `/business/sell-${t.id}/${d.industry.slug}`, label: t.plural })), 'phone'),
    linksSection('industries', `Other businesses that sell ${d.type.plural}`, d.related.map((r) => ({ href: `/business/sell-${r.type}/${r.slug}`, label: cap(r.name) })), 'building'),
  ].filter((x): x is VizSection => !!x);
  return (
    <Page title={`Sell your ${d.industry.name}'s ${d.type.plural}${where}`} lead={d.industry.intro} trail={trail}>
      <VizBoard sections={sections} />
      <aside aria-labelledby="bulk-quote" className="bg-secondary rounded-2xl border border-border p-6 sm:p-8 h-fit max-w-[45rem] mb-12"><h2 id="bulk-quote" className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-4">Request a bulk quote</h2><CallInvite /><LeadForm kind="bulk" /></aside>
      <VizFaq items={d.industry.faq.map((f) => ({ question: f.q, answer: f.a }))} title={`Questions ${d.industry.plural} ask`} />
      <JsonLd trail={trail} path={path} nodes={[service(SITE, { name: `${d.type.name} buyback for ${d.industry.plural}${where}`, path, serviceType: 'Bulk used device buyback', areaServed: d.place ? [d.place.name] : ['Canada'] }), faqLd(d.industry.faq.map((f) => ({ question: f.q, answer: f.a })))]} />
    </Page>
  );
}
