import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { redirectIfRetired } from '@almash/kit/src/seo/removed-pages-next.ts';
import { retiredSlug } from '@/lib/seo/retired';
import { faq as faqLd, pageMeta, product } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { an, noPriceText } from '@/features/home/content';
import { Estimator } from '@/features/home/Estimator';
import { SITE } from '@/lib/site-seo';
import { catalogue, dollars, longDate, siteFacts } from '@/server/site';
import { earned } from '@/server/earned';
import { localFacts, seoPage, typePlace, TYPES } from './data';
import { typeCrumb } from './type-hub';
import { indexable, parse, pathOf, ucBySlug, USE_CASES, VERBS, type Addr } from '@/lib/seo/grid';
import { VizBoard, VizFaq, type VizLink, type VizSection } from '@almash/kit/seo-viz';
import { linksSection, placeSection, priceSection } from './viz';
import { sellBoard } from '@/lib/seo/data-blocks';
import { placeBySlug, placeIndex, placeLabel, served, type Place } from '@/lib/seo/world';

// The grid pages (almash REQ-071): a model, or a model with a storage and a condition, for a use case and/or in a place.
// Every number comes from the price table; a place says only what the place set holds; a place we do not buy from yet says coming soon.
const cut = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 3).trimEnd()}...`);
const pop = (n: number) => n.toLocaleString('en-CA');
const h2 = 'font-[var(--font-clash)] text-navy text-2xl font-semibold mb-3';

async function load(a: Addr) {
  const place = a.place ? placeBySlug(a.place) : null;
  if (a.place && !place) { redirectIfRetired(pathOf(a), retiredSlug); notFound(); }
  const d = await seoPage('worth', a.model, null, a.storage, a.condition);
  if (d.status === 'redirect' && d.to) permanentRedirect(d.to);
  if (d.status !== 'ok' || !d.model) notFound();
  const one = a.storage ? d.prices.find((p) => p.storage.toLowerCase() === a.storage && p.condition === a.condition) ?? null : null;
  if (a.storage && !one) notFound();
  return { d, place, one, use: a.use ? ucBySlug(a.use) : null, index: indexable(a, !!d.top_price_cents && d.index, place) };
}
function words(a: Addr, name: string, one: { storage: string; label: string } | null, place: Place | null, use: ReturnType<typeof ucBySlug>) {
  const spec = one ? ` ${one.storage} ${one.label}` : '';
  const core = `${VERBS[a.verb]} ${name}${spec}`;
  const tail = use ? ` for ${use.name}` : '';
  const loc = place ? ` in ${place.name}` : '';
  const title = [`${core}${tail}${loc}`, `${core}${loc}`, `${VERBS[a.verb]} ${name}${loc}`, `${VERBS[a.verb]} ${name}`].find((t) => t.length <= 60 && t.length >= 20) ?? cut(`${VERBS[a.verb]} ${name}${loc}`, 60);
  return { core, title };
}

export async function gridMetadata(verb: string, parts: string[]): Promise<Metadata> {
  const a = parse(verb, parts); if (!a) return { title: 'Page not found', robots: { index: false, follow: false } };
  const { d, place, one, use, index } = await load(a); const name = d.model!.name; const w = words(a, name, one, place, use);
  const price = d.top_price_cents ? `Our current offer is ${dollars(one ? one.price_cents : d.low_price_cents)}${one ? '' : ` to ${dollars(d.top_price_cents)}`}.` : 'Ask us for an offer.';
  const where = place ? (served(place) ? ` Mail it in from ${place.name} with a prepaid label.` : ` Buying from ${place.country} is coming soon.`) : '';
  const description = cut(`${w.core}${use ? ` for ${use.audience}` : ''}${place ? ` in ${placeLabel(place)}` : ''}. ${price}${where}`, 160);
  return pageMeta(SITE, { title: w.title, description: description.length < 70 ? `${description} Price table set by us, checked daily.` : description, path: pathOf(a), noindex: !index && !(await earned.has(pathOf(a))) }) as Metadata;
}

export async function GridPage({ verb, parts }: { verb: string; parts: string[] }) {
  const a = parse(verb, parts); if (!a) notFound();
  const [{ d, place, one, use }, s, cat] = await Promise.all([load(a), siteFacts(), catalogue()]);
  const m = d.model!; const name = m.name; const w = words(a, name, one, place, use); const path = pathOf(a);
  const local = place ? await localFacts(m.slug, place.slug) : null;
  const idx = placeIndex(); const near = place ? idx.nearby(place, 8) : [];
  const ok = place ? served(place) : true;
  const around = place ? idx.around(place, 12).filter((a) => a.km <= 40) : [];
  const worth = `/worth/${m.slug}${a.storage ? `/${a.storage}/${a.condition}` : ''}`;
  const trail = [['Home', '/'], typeCrumb(m), [name, worth], ...(use ? [[use.name, `/offer/${m.slug}${a.storage ? `/${a.storage}/${a.condition}` : ''}/for/${use.slug}`] as const] : []), ...(place ? [[place.name]] : [[w.core]])] as Array<readonly [string, string?]>;
  const conds = cat.conditions.filter((c) => d.prices.some((p) => p.condition === c.id)); const storages = [...new Set(d.prices.map((p) => p.storage))];
  const qa: Array<{ question: string; answer: string }> = [];
  if (d.top_price_cents) qa.push({ question: `How much is ${an(name)} ${name} worth?`, answer: `Our current offer for ${an(name)} ${name} is ${dollars(d.low_price_cents)} to ${dollars(d.top_price_cents)}, by storage and condition. The price table was last set on ${longDate(d.updated_on)}.` });
  if (one) qa.push({ question: `What do you pay for ${an(name)} ${name} with ${one.storage} in ${one.label.toLowerCase()} condition?`, answer: `${dollars(one.price_cents)}, set on ${longDate(one.set_on)}.` });
  if (place) qa.push({ question: `Can I sell my ${name} from ${place.name}?`, answer: ok ? `Yes. We email a prepaid label and buy by mail from anywhere in Canada, including ${placeLabel(place)}.` : `Not yet. Buying from ${place.country} is coming soon; today we buy by mail from Canada.` });
  const lead = d.top_price_cents ? `Current offer: ${one ? dollars(one.price_cents) : `${dollars(d.low_price_cents)} to ${dollars(d.top_price_cents)}`}. Price table last set on ${longDate(d.updated_on)}.` : undefined;
  const typeOk = (TYPES as readonly string[]).includes(m.type);
  const ref = (p: Place) => ({ slug: p.slug, name: p.name, lat: p.lat, lng: p.lng, kind: p.kind, parent: null });
  const board = sellBoard({ name, prices: d.prices, one: one ? { storage: one.storage, condition: one.condition } : null, updatedOn: d.updated_on ? longDate(d.updated_on) : null, history: d.history, conditions: cat.conditions,
    site: s, place: local && ok ? { name: place!.name, days_min: local.days_min, days_max: local.days_max, carrier_confirmed: local.carrier_confirmed } : null }, place ? ref(place) : null, near.map(ref), place ? null : a.use);
  const more: VizLink[] = [
    { href: worth, label: `${name} price page` },
    ...(place ? [{ href: `/in/${place.slug}`, label: `Sell a device in ${place.name}` }] : []),
    ...(typeOk && place && typePlace(place.slug) ? [{ href: `/sell-${m.type}/${typePlace(place.slug)}`, label: `Every ${m.type_name} we buy in ${place.name}` }] : []),
    ...(place ? near.map((q) => ({ href: `${path.replace(/\/in\/[^/]+$/, '')}/in/${q.slug}`, label: `${VERBS[a.verb]} ${name} in ${q.name}` })) : []),
    ...USE_CASES.filter((u) => u.slug !== a.use).map((u) => ({ href: `/offer/${m.slug}${a.storage ? `/${a.storage}/${a.condition}` : ''}/for/${u.slug}${a.place ? `/in/${a.place}` : ''}`, label: `${name} for ${u.name.toLowerCase()}` })),
  ];
  const sections = [
    use ? { id: 'plan', heading: `Selling for ${use.audience}`, icon: 'users', paras: [use.plan, ...use.tips, ...(use.business ? [`Selling ${s.bulk_min_devices} devices or more? Ask for a business quote.`] : [])],
      stats: use.business ? [{ value: String(s.bulk_min_devices), unit: 'devices', label: 'Bulk quote starts at', icon: 'fleet', key: true }] : undefined, links: use.business ? [{ href: '/business', label: 'Ask for a business quote' }] : undefined } : null,
    d.prices.length ? priceSection({ name, an: an(name), prices: d.prices, storages, conds, one, low: d.low_price_cents, top: d.top_price_cents, updated: d.updated_on, paras: ['The same offer wherever you mail it from.'], links: [{ href: worth, label: `See the full ${name} price page` }] }) : null,
    place ? placeSection({ heading: `${ok ? 'Selling from' : 'About'} ${place.name}`, place: place.name, served: ok, population: place.population, payout: s.payout_time_text, sellers: local?.sellers_paid, paras: [
      `${place.name} is ${place.kind === 'country' ? 'a country' : place.kind === 'region' ? `in ${place.country}` : `in ${place.region || place.country}`}${place.population ? `, with a population of about ${pop(place.population)} (GeoNames)` : ''}.`,
      ...(ok ? [`Mail it in: we email a prepaid label, so you send it from ${place.name} without a trip.`, `Paid by ${s.payout_methods_text}, ${s.payout_time_text}.`, ...(s.dropoff_enabled ? [`Drop-off: ${s.dropoff_area_text}.`] : [])]
        : [`We do not buy from ${place.country} yet. Buying here is coming soon, and the offer above is for devices mailed from Canada.`])] }) : null,
    ...board.sections,
    place && around.length ? { id: 'around', heading: `Other areas close to ${place.name}`, icon: 'globe', paras: [`These neighbourhoods have no page of their own; the offer above is the same for all of them, because we buy by mail: ${around.map((a) => `${a.name} (${a.km < 1 ? 'under 1 km' : `${Math.round(a.km)} km`})`).join(', ')}.`] } : null,
    linksSection('more', 'More pages', more),
  ].filter((x): x is VizSection => !!x);
  return (
    <Page title={w.title} trail={trail} lead={lead}>
      <VizBoard sections={sections} />
      {d.prices.length ? null : <p className="rounded-lg border border-amber bg-amber/5 p-5 text-navy mb-10">{noPriceText(name)}</p>}
      {ok ? <aside aria-labelledby="quote" className="mb-12 max-w-[45rem]"><h2 id="quote" className={h2}>Get your {name} quote</h2><Estimator cat={cat} dropoff={s.dropoff_enabled} phoneBox={s.phone_box_on} preset={{ type: m.type, model: m.slug, storage: one?.storage, condition: one?.condition }} /></aside> : null}
      <VizFaq items={qa} title={`${name} questions`} />
      {board.sources.length ? <p className="text-grey-text text-xs mb-12 max-w-[47.5rem]">Sources: {board.sources.map((x) => x.name).join('; ')}.</p> : null}
      <JsonLd trail={trail} path={path} nodes={[
        d.top_price_cents && ok ? product(SITE, { name: `Used ${name}`, path, brand: m.brand ?? undefined, description: `${w.core}: current offer ${dollars(one?.price_cents ?? d.top_price_cents)}`, priceCents: one?.price_cents ?? d.top_price_cents, currency: 'CAD', inStock: true }) : null,
        qa.length >= 3 ? faqLd(qa) : null]} />
    </Page>
  );
}
