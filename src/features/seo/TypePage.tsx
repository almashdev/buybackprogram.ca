import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { pageMeta, placeTitle, service } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { SITE } from '@/lib/site-seo';
import { ontario } from '@/lib/seo/grid';
import { dollars, siteFacts } from '@/server/site';
import { VizBoard, type VizSection } from '@almash/kit/seo-viz';
import { linksSection, modelChart, placeSection } from './viz';
import { typePage } from './data';
import { typeCrumb } from './type-hub';

// BB4: one device type in one place (/sell-<type>/<place>). Every figure comes from the price table, the carrier
// table or settings; the page is indexed only once the place has its local signal.
async function load(type: string, place: string) { const d = await typePage(type, place); if (d.status !== 'ok') notFound(); return d; }
export async function typeMetadata(type: string, place: string): Promise<Metadata> {
  const d = await load(type, place);
  const top = d.models[0] ? `, up to ${dollars(d.models[0].top_cents)}` : '';
  return pageMeta(SITE, { title: placeTitle([`Sell Your ${d.type.plural}`, `Sell ${d.type.plural}`], ontario(d.place), ': Today\'s Prices'), path: `/sell-${d.type.id}/${d.place.slug}`, noindex: !d.index,
    description: `Today's prices for used ${d.type.plural} in ${d.place.name}${top}. Free prepaid label, inspection on arrival and a fast payout.`.slice(0, 160) }) as Metadata;
}
export async function TypePage({ type, place }: { type: string; place: string }) {
  const [d, s] = await Promise.all([load(type, place), siteFacts()]);
  const path = `/sell-${d.type.id}/${d.place.slug}`;
  const trail = [['Home', '/'], typeCrumb({ type: d.type.id }), [d.place.name]] as Array<readonly [string, string?]>;
  const sections: VizSection[] = [
    { id: 'prices', heading: `Top prices for ${d.type.plural} today`, icon: 'dollar', paras: [], stats: d.models[0] ? [{ value: dollars(d.models[0].top_cents), label: `Top offer: ${d.models[0].name}`, icon: 'dollar', key: true }, { value: String(d.models.length), label: `${d.type.plural} we price`, icon: 'phone', key: true }] : undefined,
      chart: d.models.length >= 2 ? modelChart(d.models) : undefined, links: d.models.map((m) => ({ href: `/worth/${m.slug}`, label: m.name })) },
    placeSection({ heading: `Selling from ${d.place.name}`, place: d.place.name, served: true, daysMin: d.place.days_min, daysMax: d.place.days_max, estimate: !d.place.carrier_confirmed, payout: s.payout_time_text, paras: [
      `A free prepaid label by email. Most boxes from ${d.place.name} arrive in ${d.place.days_min} to ${d.place.days_max} business days${d.place.carrier_confirmed ? '' : ' (an estimate)'}.`,
      'We check the device on arrival against the condition you chose. If it differs, you choose the new price or free return shipping.',
      `Paid by ${s.payout_methods_text}, ${s.payout_time_text}. Your quote is held for ${s.quote_valid_days} days.`, ...(s.dropoff_enabled ? [`Drop-off is also open in ${s.dropoff_area_text}.`] : [])] }),
    linksSection('nearby', `Sell your ${d.type.plural} in a nearby place`, d.related.map((r) => ({ href: `/sell-${d.type.id}/${r.slug}`, label: r.name }))),
    linksSection('others', `Other devices in ${d.place.name}`, d.types.map((t) => ({ href: `/sell-${t.id}/${d.place.slug}`, label: t.plural })), 'phone'),
  ].filter((x): x is VizSection => !!x);
  return (
    <Page title={`Sell your ${d.type.plural} in ${d.place.name}`} lead={`Get today's price in a minute, mail it free from ${d.place.name} and get paid ${s.payout_time_text}.`} trail={trail}>
      <VizBoard sections={sections} />
      <div className="bg-secondary rounded-2xl border border-border p-6 sm:p-8 h-fit max-w-[45rem]"><h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-3">Get your exact price</h2>
        <p className="text-grey-text mb-4">Choose the model, storage and condition and the estimator shows today&apos;s price from our table.</p><Link data-bm="primary" href="/#estimator" className="inline-block bg-amber text-navy font-semibold px-6 py-3 rounded-lg">Get my quote</Link>
        <p className="text-sm text-grey-text mt-4">Selling ten or more for a business? <Link className="underline" href={`/business/${d.place.slug}`}>Business sales in {d.place.name}</Link>.</p></div>
      <JsonLd trail={trail} path={path} nodes={[service(SITE, { name: `${d.type.name} buyback in ${d.place.name}`, path, serviceType: `Used ${d.type.name} buyback`, areaServed: [d.place.name] })]} />
    </Page>
  );
}
