import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { faq as faqLd, pageMeta, service } from '@almash/kit/seo';
import { VizBoard, VizFaq, type VizSection } from '@almash/kit/seo-viz';
import { JsonLd, Page } from '@/components/Chrome';
import { Estimator } from '@/features/home/Estimator';
import { howItWorks } from '@/features/home/content';
import { deviceGroups } from '@/features/models/groups';
import { ModelFinder } from '@/features/models/ModelFinder';
import { PriceWatchBox } from '@/features/quote/PriceWatchBox';
import { SITE } from '@/lib/site-seo';
import { catalogue, dollars, siteFacts } from '@/server/site';
import { hubCities, typeHub, TYPE_IDS } from './type-hub';
import { linksSection, modelChart } from './viz';

// /sell-<type>: "sell my iPhone" with no city. Data and words in type-hub.ts (the phone app reads the same).
async function load(id: string) { const [cat, s] = await Promise.all([catalogue(), siteFacts()]); const d = typeHub(cat, s, id); if (!d) notFound(); return { cat, s, d }; }
export async function typeHubMetadata(id: string): Promise<Metadata> {
  const { d } = await load(id);
  return pageMeta(SITE, { title: d.title, description: d.description, path: `/sell-${id}`, noindex: !d.index }) as Metadata;
}
const h2 = 'font-[var(--font-clash)] text-navy text-2xl font-semibold';

export async function TypeHub({ type }: { type: (typeof TYPE_IDS)[number] }) {
  const { cat, s, d } = await load(type);
  const path = `/sell-${type}`, trail = [['Home', '/'], ['Devices we buy', '/devices'], [d.plural]] as const;
  const group = deviceGroups(cat).find((g) => g.id === type)!;
  const sections = [
    d.priced.length ? { id: 'prices', heading: `Top prices for ${d.one}s today`, icon: 'dollar', paras: [], stats: [{ value: dollars(d.priced[0]!.top_cents), label: `Top offer: ${d.priced[0]!.name}`, icon: 'dollar', key: true }, { value: String(d.priced.length), label: 'Models with a price', icon: 'phone', key: true }, { value: String(s.quote_valid_days), unit: 'days', label: 'Quote held', icon: 'calendar', key: true }], chart: d.priced.length >= 2 ? modelChart(d.priced.slice(0, 8)) : undefined } : null,
    { id: 'how', heading: `How to sell your ${d.one}`, icon: 'route', paras: [], timeline: howItWorks(s).map((x, i) => ({ when: `Step ${i + 1}`, title: x.title, sub: x.text })) },
    { id: 'grades', heading: 'What each condition means', icon: 'check', paras: [], table: { head: ['Condition', 'What it means'], rows: cat.conditions.map((c) => [c.label, c.summary]) }, links: [{ href: '/devices#conditions', label: 'The full checklist' }] },
    linksSection('cities', `Sell your ${d.one} from your city`, [...hubCities(type), { href: '/in', label: 'Every province' }], 'pin'),
    linksSection('others', 'Other devices we buy', TYPE_IDS.filter((x) => x !== type).flatMap((x) => { const o = typeHub(cat, s, x); return o ? [{ href: `/sell-${x}`, label: o.h1 }] : []; }), 'phone')
  ].filter((x): x is VizSection => !!x);
  return (
    <Page title={d.h1} lead={d.lead} trail={trail}>
      <section aria-labelledby="quote" className="mb-12 max-w-[45rem]"><h2 id="quote" className={`${h2} mb-4`}>Get your quote</h2><Estimator cat={cat} dropoff={s.dropoff_enabled} phoneBox={s.phone_box_on} preset={{ type, model: '' }} /></section>
      <ModelFinder groups={[{ ...group, title: `${d.plural} we buy` }]} />
      <VizBoard sections={sections} />
      {d.priced.length ? <PriceWatchBox devices={d.priced} conditions={cat.conditions} /> : null}
      <VizFaq items={d.faq} title={`Questions about selling your ${d.one}`} />
      <JsonLd trail={trail} path={path} nodes={[service(SITE, { name: `${d.one} buyback`, path, serviceType: `Used ${d.one} buyback`, areaServed: ['Canada'] }), faqLd(d.faq)]} />
    </Page>
  );
}
