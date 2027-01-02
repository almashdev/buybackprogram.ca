import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { pageMeta, placeTitle, service } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { CallInvite } from '@/features/calls/CallInvite';
import { LeadForm } from '@/features/forms/LeadForm';
import { businessBenefits, payoutShort } from '@/features/home/content';
import { SITE } from '@/lib/site-seo';
import { ontario } from '@/lib/seo/grid';
import { siteFacts } from '@/server/site';
import { VizBoard, type VizSection } from '@almash/kit/seo-viz';
import { linksSection } from './viz';
import { industries, seoPage } from './data';

// Business and bulk sales: the national page, and one page per place. Bulk terms come from settings; nothing is invented.
async function load(place?: string) {
  if (!place) return null;
  const d = await seoPage('business', null, place);
  if (d.status !== 'ok' || !d.place) notFound();
  return d;
}
export async function businessMetadata(place?: string): Promise<Metadata> {
  const d = await load(place);
  const where = d?.place ? ` in ${d.place.name}` : '';
  return pageMeta(SITE, { title: placeTitle(['Sell Business Phones and Laptops in Bulk', 'Sell Business Phones in Bulk', 'Sell Phones in Bulk'], d?.place ? ontario(d.place) : null, ''), path: d?.place ? `/business/${d.place.slug}` : '/business', noindex: d?.place ? !d.index : false,
    description: `One quote, one collection and one payment for your company's used phones, tablets and laptops${where}. Every device is wiped and listed on your statement.` }) as Metadata;
}
export async function BusinessPage({ place }: { place?: string }) {
  const [d, s, inds] = await Promise.all([load(place), siteFacts(), place ? Promise.resolve([]) : industries()]);
  const p = d?.place;
  const trail = [['Home', '/'], ...(p ? [['Business sales', '/business'] as const, [p.name] as const] : [['Business sales'] as const])] as Array<readonly [string, string?]>;
  const path = p ? `/business/${p.slug}` : '/business';
  const sections: VizSection[] = [
    { id: 'how', heading: 'How a bulk sale works', icon: 'route', paras: [],
      timeline: ['Send the enquiry with a rough count and the device types.', 'We ask for your device list: model, storage and condition.', 'We price every device from our price table and send one offer for the lot.', 'We collect, count and inspect, then send one payment and a statement that lists every device.'].map((t, n) => ({ when: `Step ${n + 1}`, title: t })) },
    { id: 'terms', heading: 'Bulk terms', icon: 'fleet', paras: [...businessBenefits(s), `Paid by ${s.payout_methods_text}, ${s.payout_time_text}.`, ...(p ? [`Collection from ${p.name}: courier pickup from ${s.bulk_pickup_min_devices} devices; smaller lots ship with prepaid labels, usually ${p.days_min} to ${p.days_max} business days${p.carrier_confirmed ? '' : ' (an estimate)'}.`] : []), 'Companies also call this IT asset recovery: we buy the devices, wipe each one and list it on your statement.', 'Selling one device? Get an instant quote or see the devices we buy.'],
      stats: [{ value: String(s.bulk_pickup_min_devices), unit: 'devices', label: 'Courier pickup from', icon: 'truck', key: true }, ...(payoutShort(s.payout_time_text) ? [{ value: payoutShort(s.payout_time_text)!, label: 'Payout', icon: 'clock', key: true }] : []), ...(p ? [{ value: `${p.days_min} to ${p.days_max}`, unit: 'business days', label: `Prepaid label from ${p.name}`, icon: 'route' }] : [])],
      links: [{ href: '/#estimator', label: 'Get an instant quote' }, { href: '/devices', label: 'The devices we buy' }] },
    linksSection('nearby', 'Business sales in other places', (d?.related ?? []).map((r) => ({ href: `/business/${r.slug}`, label: `Bulk device sales in ${r.name}` })), 'pin'),
    inds.length ? { id: 'industries', heading: 'By business', icon: 'building', paras: inds.map((i) => `${i.plural.replace(/\b[a-z]/g, (c) => c.toUpperCase())}: ${i.uses}`), links: inds.flatMap((i) => i.types.map((t) => ({ href: `/business/sell-${t.id}/${i.slug}`, label: `${t.plural} from ${i.plural}` }))) } : null,
  ].filter((x): x is VizSection => !!x);
  return (
    <Page title={`Sell your company's devices in bulk${p ? ` in ${p.name}` : ''}`} lead="Phones, tablets and laptops from offices, retail, healthcare, construction and schools." trail={trail}>
      <VizBoard sections={sections} />
      <aside aria-labelledby="bulk-quote" className="bg-secondary rounded-2xl border border-border p-6 sm:p-8 h-fit max-w-[45rem]"><h2 id="bulk-quote" className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-4">Request a bulk quote</h2><CallInvite /><LeadForm kind="bulk" /></aside>
      <JsonLd trail={trail} path={path} nodes={[service(SITE, { name: 'Bulk device buyback for businesses', path, serviceType: 'Bulk used device buyback', areaServed: p ? [p.name] : ['Canada'] })]} />
    </Page>
  );
}
