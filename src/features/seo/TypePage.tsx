import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { pageMeta, service } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { SITE } from '@/lib/site-seo';
import { dollars, siteFacts } from '@/server/site';
import { typePage } from './data';

// BB4: one device type in one place (/sell-<type>/<place>). Every figure comes from the price table, the carrier
// table or settings; the page is indexed only once the place has its local signal.
async function load(type: string, place: string) { const d = await typePage(type, place); if (d.status !== 'ok') notFound(); return d; }
export async function typeMetadata(type: string, place: string): Promise<Metadata> {
  const d = await load(type, place);
  const top = d.models[0] ? `, up to ${dollars(d.models[0].top_cents)}` : '';
  return pageMeta(SITE, { title: `Sell ${d.type.plural} in ${d.place.name}`.slice(0, 60), path: `/sell-${d.type.id}/${d.place.slug}`, noindex: !d.index,
    description: `Today's prices for used ${d.type.plural} in ${d.place.name}${top}. Free prepaid label, inspection on arrival and a fast payout.`.slice(0, 160) }) as Metadata;
}
export async function TypePage({ type, place }: { type: string; place: string }) {
  const [d, s] = await Promise.all([load(type, place), siteFacts()]);
  const path = `/sell-${d.type.id}/${d.place.slug}`;
  const trail = [['Home', '/'], ['Devices we buy', '/devices'], [`${d.type.plural} in ${d.place.name}`]] as Array<readonly [string, string?]>;
  return (
    <Page title={`Sell your ${d.type.plural} in ${d.place.name}`} lead={`Get today's price in a minute, mail it free from ${d.place.name} and get paid ${s.payout_time_text}.`} trail={trail}>
      <div className="grid lg:grid-cols-2 gap-10">
        <div>
          <h2 className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-4">Top prices for {d.type.plural} today</h2>
          <ul className="divide-y divide-border border border-border rounded-xl mb-8">{d.models.map((m) => <li key={m.slug} className="flex justify-between p-3"><Link className="underline" href={`/worth/${m.slug}`}>{m.name}</Link><span className="font-semibold text-navy">up to {dollars(m.top_cents)}</span></li>)}</ul>
          <h2 className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-4">Selling from {d.place.name}</h2>
          <ul className="list-disc pl-6 text-grey-text space-y-2">
            <li>A free prepaid label by email. Most boxes from {d.place.province} arrive in {d.place.days_min} to {d.place.days_max} business days{d.place.carrier_confirmed ? '' : ' (an estimate)'}.</li>
            <li>We check the device on arrival against the condition you chose. If it differs, you choose the new price or free return shipping.</li>
            <li>Paid by {s.payout_methods_text}, {s.payout_time_text}. Your quote is held for {s.quote_valid_days} days.</li>
            {s.dropoff_enabled ? <li>Drop-off is also open in {s.dropoff_area_text}.</li> : null}
          </ul>
          {d.related.length ? <nav aria-label="Nearby places" className="mt-8"><h2 className="font-semibold text-navy mb-2">{d.type.plural} in nearby places</h2><ul className="flex flex-wrap gap-2">{d.related.map((r) => <li key={r.slug}><Link className="inline-block border border-border rounded-full px-3 py-1 text-sm" href={`/sell-${d.type.id}/${r.slug}`}>{r.name}</Link></li>)}</ul></nav> : null}
          <nav aria-label="Other devices" className="mt-6"><h2 className="font-semibold text-navy mb-2">Other devices in {d.place.name}</h2><ul className="flex flex-wrap gap-2">{d.types.map((t) => <li key={t.id}><Link className="inline-block border border-border rounded-full px-3 py-1 text-sm" href={`/sell-${t.id}/${d.place.slug}`}>{t.plural}</Link></li>)}</ul></nav>
        </div>
        <div className="bg-secondary rounded-2xl border border-border p-6 sm:p-8 h-fit"><h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-3">Get your exact price</h2>
          <p className="text-grey-text mb-4">Choose the model, storage and condition and the estimator shows today&apos;s price from our table.</p><Link data-bm="primary" href="/#estimator" className="inline-block bg-amber text-navy font-semibold px-6 py-3 rounded-lg">Get my quote</Link>
          <p className="text-sm text-grey-text mt-4">Selling ten or more for a business? <Link className="underline" href={`/business/${d.place.slug}`}>Business sales in {d.place.name}</Link>.</p></div>
      </div>
      <JsonLd trail={trail} path={path} nodes={[service(SITE, { name: `${d.type.name} buyback in ${d.place.name}`, path, serviceType: `Used ${d.type.name} buyback`, areaServed: [d.place.name] })]} />
    </Page>
  );
}
