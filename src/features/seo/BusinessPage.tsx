import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { pageMeta, service } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { LeadForm } from '@/features/forms/LeadForm';
import { businessBenefits } from '@/features/home/content';
import { SITE } from '@/lib/site-seo';
import { siteFacts } from '@/server/site';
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
  return pageMeta(SITE, { title: `Sell Business Phones and Laptops in Bulk${where}`.slice(0, 60), path: d?.place ? `/business/${d.place.slug}` : '/business', noindex: d ? !d.index : false,
    description: `One quote, one collection and one payment for your company's used phones, tablets and laptops${where}. Every device is wiped and listed on your statement.` }) as Metadata;
}
export async function BusinessPage({ place }: { place?: string }) {
  const [d, s, inds] = await Promise.all([load(place), siteFacts(), place ? Promise.resolve([]) : industries()]);
  const p = d?.place;
  const trail = [['Home', '/'], ...(p ? [['Business sales', '/business'] as const, [p.name] as const] : [['Business sales'] as const])] as Array<readonly [string, string?]>;
  const path = p ? `/business/${p.slug}` : '/business';
  return (
    <Page title={`Sell your company's devices in bulk${p ? ` in ${p.name}` : ''}`} lead="Phones, tablets and laptops from offices, retail, healthcare, construction and schools." trail={trail}>
      <div className="grid lg:grid-cols-2 gap-10">
        <div>
          <h2 className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-4">How a bulk sale works</h2>
          <ol className="list-decimal pl-6 text-grey-text space-y-2 mb-8"><li>Send the enquiry with a rough count and the device types.</li><li>We ask for your device list: model, storage and condition.</li><li>We price every device from our price table and send one offer for the lot.</li><li>We collect, count and inspect, then send one payment and a statement that lists every device.</li></ol>
          <h2 className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-4">Bulk terms</h2>
          <ul className="list-disc pl-6 text-grey-text space-y-2">{businessBenefits(s).map((b) => <li key={b}>{b}</li>)}<li>Paid by {s.payout_methods_text}, {s.payout_time_text}.</li>
            {p ? <li>Collection from {p.name}: courier pickup from {s.bulk_pickup_min_devices} devices; smaller lots ship with prepaid labels, usually {p.days_min} to {p.days_max} business days{p.carrier_confirmed ? '' : ' (an estimate)'}.</li> : null}</ul>
          <p className="mt-6 text-grey-text">Selling one device? <Link className="underline" href="/#estimator">Get an instant quote</Link> or see <Link className="underline" href="/devices">the devices we buy</Link>.</p>
          {d?.related.length ? <nav aria-label="Nearby places" className="mt-8"><h2 className="font-semibold text-navy mb-2">Business sales in other places</h2><ul className="flex flex-wrap gap-2">{d.related.map((r) => <li key={r.slug}><Link className="inline-flex px-3 py-1.5 rounded-full border border-border text-sm text-navy" href={`/business/${r.slug}`}>Bulk device sales in {r.name}</Link></li>)}</ul></nav> : null}
        </div>
        <div className="bg-secondary rounded-2xl border border-border p-6 sm:p-8 h-fit"><h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-4">Request a bulk quote</h2><LeadForm kind="bulk" /></div>
      </div>
      {inds.length ? <section aria-labelledby="industries" className="mt-12"><h2 id="industries" className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-4">By business</h2>
        <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">{inds.map((i) => <li key={i.slug} className="border border-border rounded-xl p-4"><p className="font-semibold text-navy mb-1">{i.plural.replace(/\b[a-z]/g, (c) => c.toUpperCase())}</p><p className="text-sm text-grey-text mb-2">{i.uses}</p>
          <p className="text-sm">{i.types.map((t, n) => <span key={t.id}>{n ? ', ' : ''}<Link className="underline" href={`/business/sell-${t.id}/${i.slug}`}>{t.plural}</Link></span>)}</p></li>)}</ul></section> : null}
      <JsonLd trail={trail} path={path} nodes={[service(SITE, { name: 'Bulk device buyback for businesses', path, serviceType: 'Bulk used device buyback', areaServed: p ? [p.name] : ['Canada'] })]} />
    </Page>
  );
}
