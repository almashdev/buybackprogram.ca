import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { faq as faqLd, pageMeta, service } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { LeadForm } from '@/features/forms/LeadForm';
import { businessBenefits } from '@/features/home/content';
import { SITE } from '@/lib/site-seo';
import { dollars, siteFacts } from '@/server/site';
import { industryPage } from './data';

// BB5: one device type for one industry (/business/sell-<type>/<industry>, and /<place>). Bulk terms come from
// settings, prices from the table; a pair that makes no sense does not exist.
const cap = (s: string) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());
async function load(type: string, industry: string, place: string | null) { const d = await industryPage(type, industry, place); if (d.status !== 'ok') notFound(); return d; }
const titleFor = (plural: string, ind: string, where: string) => [`Sell ${plural} from ${cap(ind)}${where}`, `${plural} from ${cap(ind)}${where}`, `Sell ${plural} from ${cap(ind)}`].find((t) => t.length <= 60) ?? `Sell ${plural}: ${cap(ind)}`.slice(0, 60);
export async function industryMetadata(type: string, industry: string, place: string | null): Promise<Metadata> {
  const d = await load(type, industry, place);
  const where = d.place ? ` in ${d.place.name}` : '';
  return pageMeta(SITE, { title: titleFor(d.type.plural, d.industry.plural, where), path: `/business/sell-${d.type.id}/${d.industry.slug}${d.place ? `/${d.place.slug}` : ''}`, noindex: !d.index,
    description: `One quote, one collection and one payment for your ${d.industry.name}'s used ${d.type.plural}${where}. Every device erased and listed on your statement.`.slice(0, 160) }) as Metadata;
}
export async function IndustryPage({ type, industry, place }: { type: string; industry: string; place: string | null }) {
  const [d, s] = await Promise.all([load(type, industry, place), siteFacts()]);
  const where = d.place ? ` in ${d.place.name}` : '';
  const base = `/business/sell-${d.type.id}/${d.industry.slug}`, path = d.place ? `${base}/${d.place.slug}` : base;
  const trail = [['Home', '/'], ['Business sales', '/business'], ...(d.place ? [[`${d.type.plural} from ${d.industry.plural}`, base] as const, [d.place.name] as const] : [[`${d.type.plural} from ${d.industry.plural}`] as const])] as Array<readonly [string, string?]>;
  return (
    <Page title={`Sell your ${d.industry.name}'s ${d.type.plural}${where}`} lead={d.industry.intro} trail={trail}>
      <div className="grid lg:grid-cols-2 gap-10">
        <div>
          <p className="text-grey-text mb-6"><strong className="text-navy">What we usually buy from {d.industry.plural}:</strong> {d.industry.uses}</p>
          <h2 className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-4">Top prices for {d.type.plural} today</h2>
          <ul className="divide-y divide-border border border-border rounded-xl mb-8">{d.models.map((m) => <li key={m.slug} className="flex justify-between p-3"><Link className="underline" href={`/worth/${m.slug}`}>{m.name}</Link><span className="font-semibold text-navy">up to {dollars(m.top_cents)}</span></li>)}</ul>
          <h2 className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-4">Bulk terms</h2>
          <ul className="list-disc pl-6 text-grey-text space-y-2">{businessBenefits(s).map((b) => <li key={b}>{b}</li>)}<li>Paid by {s.payout_methods_text}, {s.payout_time_text}.</li>
            {d.place ? <li>From {d.place.name}: courier pickup from {s.bulk_pickup_min_devices} devices; smaller lots ship with prepaid labels, usually {d.place.days_min} to {d.place.days_max} business days{d.place.carrier_confirmed ? '' : ' (an estimate)'}.</li> : null}</ul>
          <h2 className="font-[var(--font-clash)] text-navy text-2xl font-semibold mt-8 mb-4">Questions {d.industry.plural} ask</h2>
          <dl className="space-y-4">{d.industry.faq.map((f) => <div key={f.q}><dt className="font-semibold text-navy">{f.q}</dt><dd className="text-grey-text">{f.a}</dd></div>)}</dl>
          {d.other_types.length ? <nav aria-label="Other devices" className="mt-8"><h2 className="font-semibold text-navy mb-2">Other devices from {d.industry.plural}</h2><ul className="flex flex-wrap gap-2">{d.other_types.map((t) => <li key={t.id}><Link className="inline-block border border-border rounded-full px-3 py-1 text-sm" href={`/business/sell-${t.id}/${d.industry.slug}`}>{t.plural}</Link></li>)}</ul></nav> : null}
          {d.related.length ? <nav aria-label="Other industries" className="mt-6"><h2 className="font-semibold text-navy mb-2">{d.type.plural} from other businesses</h2><ul className="flex flex-wrap gap-2">{d.related.map((r) => <li key={r.slug}><Link className="inline-block border border-border rounded-full px-3 py-1 text-sm" href={`/business/sell-${r.type}/${r.slug}`}>{cap(r.name)}</Link></li>)}</ul></nav> : null}
        </div>
        <div className="bg-secondary rounded-2xl border border-border p-6 sm:p-8 h-fit"><h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-4">Request a bulk quote</h2><LeadForm kind="bulk" /></div>
      </div>
      <JsonLd trail={trail} path={path} nodes={[service(SITE, { name: `${d.type.name} buyback for ${d.industry.plural}${where}`, path, serviceType: 'Bulk used device buyback', areaServed: d.place ? [d.place.name] : ['Canada'] }), faqLd(d.industry.faq.map((f) => ({ question: f.q, answer: f.a })))]} />
    </Page>
  );
}
