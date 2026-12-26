import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { faq as faqLd, pageMeta, placeTitle, product } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { Estimator } from '@/features/home/Estimator';
import { PriceWatch } from '@/features/quote/PriceWatch';
import { SITE } from '@/lib/site-seo';
import { catalogue, dollars, longDate, siteFacts, type SiteFacts } from '@/server/site';
import { VizBoard, VizFaq, type VizLink, type VizSection } from '@almash/kit/seo-viz';
import { linksSection, placeSection, priceSection } from './viz';
import { an, noPriceText } from '@/features/home/content';
import { seoPage, type SeoPage } from './data';
import { ontario, sellTwin, shortModel, specTitle } from '@/lib/seo/grid';
import { typeCrumb } from './type-hub';
import { priceGaps } from './price-gaps';
import { publicReviews } from '@/server/reviews';
import { ShareButton } from '@/features/app-shell/ShareButton';

// The "what is it worth" and "sell a model in a place" pages. Every number comes from the price table or a setting;
// a missing fact drops its sentence. Every page is offered to search (almash REQ-134).
export interface OfferArgs { family: 'worth' | 'sell'; model: string; place?: string; storage?: string; condition?: string }
const pathOf = (a: OfferArgs) => a.family === 'worth' ? `/worth/${a.model}${a.storage ? `/${a.storage}/${a.condition}` : ''}` : `/sell/${a.model}/${a.place}`;
async function load(a: OfferArgs): Promise<SeoPage> {
  const d = await seoPage(a.family, a.model, a.place ?? null, a.storage ?? null, a.condition ?? null);
  if (d.status === 'redirect' && d.to) permanentRedirect(sellTwin(d.to) ?? d.to);
  if (d.status !== 'ok' || !d.model) notFound();
  const twin = sellTwin(pathOf(a)); if (twin) permanentRedirect(twin);
  return d;
}
const words = (a: OfferArgs, d: SeoPage) => {
  const name = d.model!.name;
  const one = d.one_price_cents ? d.prices.find((p) => p.storage.toLowerCase() === a.storage && p.condition === a.condition) : null;
  const spec = specTitle(a.storage ?? null, a.condition ?? null), short = shortModel(name);
  const heading = a.place ? `Sell your ${name} in ${d.place!.name}` : spec ? `${name}${spec}: what it is worth` : `What is my ${name} worth?`;
  const title = a.place ? placeTitle([`Sell Your ${name}`, `Sell ${name}`, `Sell ${short}`], ontario(d.place!), '') : placeTitle(spec ? [`${name}${spec}: What It Is Worth`, `${name}${spec}: Its Worth`, `${short}${spec}: Its Worth`] : [`What Is My ${name} Worth?`, `What Is My ${short} Worth?`], null, '');
  const description = d.top_price_cents
    ? a.place ? `Sell your ${name} from ${d.place!.name}, Ontario. Our current offer is ${dollars(d.low_price_cents)} to ${dollars(d.top_price_cents)} by storage and condition. Mail it in with a prepaid label.`
      : one ? `Our current offer for ${an(name)} ${name} with ${one.storage} in ${one.label.toLowerCase()} condition is ${dollars(one.price_cents)}. See the full price table and get a quote.`
      : `Our current offer for a used ${name} is ${dollars(d.low_price_cents)} to ${dollars(d.top_price_cents)} by storage and condition. See the full table and get a quote.`
    : `${spec ? `${name}${spec}. ` : ''}${noPriceText(name)}`;
  return { title, heading, description, one };
};
export async function offerMetadata(a: OfferArgs): Promise<Metadata> {
  const [d, s] = await Promise.all([load(a), siteFacts()]);
  const w = words(a, d);
  // the model's value page has a French twin (/fr/valeur/<model>); hreflang both ways
  const fr = a.family === 'worth' && !a.storage && s.lang_fr_on ? { 'fr-CA': `/fr/valeur/${d.model!.slug}` } : undefined;
  return pageMeta(SITE, { title: w.title, description: w.description.slice(0, 160), path: pathOf(a), noindex: !d.index, languages: fr }) as Metadata;
}

function faqFor(a: OfferArgs, d: SeoPage, s: SiteFacts) {
  const name = d.model!.name; const out: Array<{ question: string; answer: string }> = [];
  if (d.top_price_cents) out.push({ question: `How much is a used ${name} worth?`, answer: `Our current offer for ${an(name)} ${name} is ${dollars(d.low_price_cents)} to ${dollars(d.top_price_cents)}, by storage and condition. The ${name} price table was last set on ${longDate(d.updated_on)}.` });
  const top = d.prices.reduce<SeoPage['prices'][number] | null>((b, p) => (!b || p.price_cents > b.price_cents ? p : b), null);
  if (top) out.push({ question: `What is the most you pay for ${an(name)} ${name}?`, answer: `${dollars(top.price_cents)}, for the ${top.storage} in ${top.label.toLowerCase()} condition. That ${name} price was set on ${longDate(top.set_on)}.` });
  out.push(...priceGaps(name, an(name), d.prices));
  const broken = d.prices.filter((p) => p.condition === 'broken');
  if (broken.length) out.push({ question: `Do you buy a broken or cracked ${name}?`, answer: `Yes. Our current offer for a broken or cracked ${name} is ${dollars(Math.min(...broken.map((p) => p.price_cents)))} to ${dollars(Math.max(...broken.map((p) => p.price_cents)))} by storage.` });
  if (a.place && d.place) out.push({ question: `How do I send my ${name} from ${d.place.name}?`, answer: `Mail it with the prepaid label we email you. A parcel from ${d.place.name} usually takes ${d.place.days_min} to ${d.place.days_max} business days to reach us.` });
  void s;
  return out;
}

export async function OfferPage(a: OfferArgs) {
  const [d, s, cat, rv] = await Promise.all([load(a), siteFacts(), catalogue(), publicReviews(a.model, 6)]);
  const m = d.model!; const w = words(a, d); const path = pathOf(a);
  const trail = [['Home', '/'], typeCrumb(m), ...(a.place || a.storage ? [[m.name, `/worth/${m.slug}`] as const] : []), [a.place ? d.place!.name : a.storage ? specTitle(a.storage, a.condition ?? null).trim() : m.name]] as Array<readonly [string, string?]>;
  const storages = [...new Set(d.prices.map((p) => p.storage))];
  const conds = cat.conditions.filter((c) => d.prices.some((p) => p.condition === c.id));
  const qa = faqFor(a, d, s);
  const dataFaqs = qa.filter((q) => /\$\d/.test(q.answer) || /\d+ (to|days)/.test(q.answer));
  const at = (x: string, y: string) => `/worth/${m.slug}/${x.toLowerCase()}/${y}`;
  const priceLinks: VizLink[] = a.family === 'worth' && !a.storage && !a.place ? d.prices.map((p) => ({ href: at(p.storage, p.condition), label: `${p.storage}, ${p.label}: ${dollars(p.price_cents)}` })) : [];
  const more: VizLink[] = [
    ...d.related.map((r) => ({ href: `/worth/${r.slug}`, label: `What is my ${r.name} worth?` })),
    ...(!a.place && !a.storage && d.top_price_cents ? [{ href: `/compare/sell-vs-trade-in/${m.slug}`, label: `${m.name}: sell or trade it in?` }, { href: `/compare/sell-vs-private-sale/${m.slug}`, label: `${m.name}: sell to us or sell it yourself?` }] : []),
    ...(a.place || a.storage ? [{ href: `/worth/${m.slug}`, label: `${m.name} price table` }] : []),
    ...d.places.map((p) => ({ href: sellTwin(`/sell/${m.slug}/${p.slug}`) ?? `/sell/${m.slug}/${p.slug}`, label: `Sell my ${m.name} in ${p.name}` })),
  ];
  const sections = [
    d.prices.length ? priceSection({ name: m.name, an: an(m.name), prices: d.prices, storages, conds, one: w.one ?? null, low: d.low_price_cents, top: d.top_price_cents, updated: d.updated_on, history: a.place ? null : d.history,
      paras: a.place ? [`From ${dollars(d.low_price_cents)} to ${dollars(d.top_price_cents)}, by storage and condition, the same offer wherever you mail it from.`]
        : [`These are the prices we pay today for an unlocked ${m.name}. A carrier-locked ${m.name} is offered a little less. ${m.synonyms.length ? `Also searched as: ${m.synonyms.join(', ')}.` : ''}`.trim()],
      links: [...(a.place ? [{ href: `/worth/${m.slug}`, label: `See the ${m.name} price table` }] : [{ href: '/devices#conditions', label: 'How we grade condition' }]), ...priceLinks] }) : null,
    d.place ? placeSection({ heading: `Selling from ${d.place.name}`, place: d.place.name, served: true, population: d.place.population, daysMin: d.place.days_min, daysMax: d.place.days_max, estimate: !d.place.carrier_confirmed, payout: s.payout_time_text, sellers: d.place.sellers_paid, paras: [
      ...(d.place.area && d.place.area !== d.place.name ? [`${d.place.name} is in ${d.place.area}, Ontario. We buy by mail from anywhere in the province.`] : []),
      `Mail it in: we email a prepaid label. A parcel from ${d.place.name} usually takes ${d.place.days_min} to ${d.place.days_max} business days${d.place.carrier_confirmed ? '' : ' (an estimate)'}.`,
      ...(s.dropoff_enabled ? [`Drop-off: ${s.dropoff_area_text}.`] : []), `Paid by ${s.payout_methods_text}, ${s.payout_time_text}.`],
      links: [{ href: `/sell-${m.type}/${d.place.slug}`, label: `Every ${m.type_name} model we buy in ${d.place.name}` }] }) : null,
    linksSection('more', `Related ${m.type_name} offers`, more),
  ].filter((x): x is VizSection => !!x);
  return (
    <Page title={w.heading} trail={trail} lead={d.top_price_cents ? `Current offer: ${w.one ? dollars(w.one.price_cents) : `${dollars(d.low_price_cents)} to ${dollars(d.top_price_cents)}`}. Price table last set on ${longDate(d.updated_on)}.` : undefined}>
      <div className="mb-6"><ShareButton title={w.title} path={path} /></div>
      {m.intro && !a.place && !a.storage ? <p className="text-lg text-grey-text mb-8 max-w-[45rem]">{m.intro}</p> : null}
      {d.prices.length ? null : <p className="rounded-lg border border-amber bg-amber/5 p-5 text-navy mb-10">{noPriceText(m.name)}</p>}
      <VizBoard sections={sections} />

      <aside aria-labelledby="quote" className="mb-12 max-w-[45rem]"><h2 id="quote" className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-4">Get your {m.name} quote</h2>
        <Estimator cat={cat} dropoff={s.dropoff_enabled} phoneBox={s.phone_box_on} preset={{ type: m.type, model: m.slug, storage: w.one?.storage, condition: w.one?.condition }} /></aside>
      {d.prices.length ? <aside aria-labelledby="price-alert" className="mb-12 max-w-[45rem] rounded-2xl border border-border bg-card p-6 sm:p-8"><h2 id="price-alert" className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-2">Tell me when this price goes up</h2>
        <p className="text-sm text-grey-text mb-5">Not ready to sell your {m.name}? We email you when we pay more for it.</p>
        <PriceWatch devices={[{ model: m.slug, name: m.name, storages }]} conditions={conds} start={w.one ? { model: m.slug, storage: w.one.storage, condition: w.one.condition } : undefined} /></aside> : null}

      <VizFaq items={qa} title={`${m.name} questions`} />

      {rv.rows.length ? <section aria-labelledby="reviews" className="mb-12 max-w-[47.5rem]"><h2 id="reviews" className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-1">What sellers say</h2>
        <p className="text-sm text-grey-text mb-4">Written by people we paid, published as written. {rv.average !== null ? `${rv.average} out of 5 from ${rv.count} reviews.` : ''}</p>
        <ul className="space-y-4">{rv.rows.map((r) => <li key={r.name + r.date} className="rounded-xl border border-border bg-card p-4"><p className="text-amber" aria-label={`${r.rating} out of 5 stars`}>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</p>
          <p className="text-navy mt-1">{r.body}</p><p className="text-xs text-grey-text mt-2">{r.name}{r.province ? `, ${r.province}` : ''}{r.model ? `, sold a ${r.model}` : ''}</p></li>)}</ul></section> : null}

      <JsonLd trail={trail} path={path} nodes={[
        d.top_price_cents ? product(SITE, { name: `Used ${m.name}`, path, brand: m.brand ?? undefined, description: w.description, priceCents: w.one?.price_cents ?? d.top_price_cents, currency: 'CAD', inStock: true, rating: rv.average !== null ? { average: rv.average, count: rv.count } : undefined }) : null,
        dataFaqs.length >= 3 ? faqLd(qa) : null]} />
    </Page>
  );
}
