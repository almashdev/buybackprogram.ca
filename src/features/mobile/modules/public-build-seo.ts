import { WATCH_CONSENT } from '@/lib/quote-list';
import 'server-only';
import type { VizLink, VizSection, VizStat } from '@almash/kit/seo-viz';
import { catalogue, dollars, longDate, siteFacts } from '@/server/site';
import { callsOpen } from '@/server/calls';
import { publicReviews } from '@/server/reviews';
import { an, businessBenefits, howItWorks, noPriceText, payoutShort } from '@/features/home/content';
import { priceNote, typeTitle } from '@/features/models/groups';
import { hubCities, typeCrumb, typeHub, TYPE_IDS } from '@/features/seo/type-hub';
import { industries, industryPage, localFacts, seoPage, typePage, typePlace, TYPES, type PriceRow, type SeoPage } from '@/features/seo/data';
import { moved, parse as parseGrid, pathOf as gridPath, sellTwin, specTitle, ucBySlug, USE_CASES, words, type Addr } from '@/lib/seo/grid';
import { sellBoard } from '@/lib/seo/data-blocks';
import { placeBySlug, placeIndex, placeLabel, served, type Place } from '@/lib/seo/world';
import type { Block } from '../doc';
import { buy } from './public-buy';
import { vizAll, leadForm, page, type PageAnswer, type Route, type Trail } from './public-doc';

// The programmatic page families (sell, worth, offer, type, business, in, buy). Never listed: each page is built when it
// is asked for, from the same price table, place set and settings the site page reads.
const nonEmpty = <T,>(x: T | null | undefined | false): x is T => !!x;
const links = (id: string, heading: string, l: VizLink[], icon = 'route'): VizSection | null => (l.length ? { id, heading, icon, paras: [], links: l } : null);

function priceSection(i: { name: string; prices: PriceRow[]; storages: string[]; conds: Array<{ id: string; label: string }>; one: PriceRow | null; low: number | null; top: number | null; updated: string | null; history?: SeoPage['history']; paras: string[]; links?: VizLink[] }): VizSection {
  const short = (d: string) => longDate(d).replace(/^([A-Z][a-z]{2})[a-z]+/, '$1');
  const stats: VizStat[] = [i.top ? { value: dollars(i.top), label: 'Top offer' } : null, i.low ? { value: dollars(i.low), label: 'Lowest offer' } : null, i.one ? { value: dollars(i.one.price_cents), label: `${i.one.storage}, ${i.one.label}` } : null,
    i.prices.length ? { value: String(i.prices.length), label: 'Prices in the table' } : null, i.updated ? { value: short(i.updated), label: 'Price table last set' } : null,
    i.history && i.history.changes > i.prices.length && i.history.min_cents !== null && i.history.max_cents !== null ? { value: `${dollars(i.history.min_cents)} to ${dollars(i.history.max_cents)}`, label: 'Offer range, last 90 days' } : null].filter(nonEmpty);
  const bars = i.storages.map((st) => ({ st, v: Math.max(0, ...i.prices.filter((p) => p.storage === st).map((p) => p.price_cents)) })).filter((b) => b.v > 0);
  return { id: 'prices', heading: `What we pay for ${an(i.name)} ${i.name}`, paras: i.paras, stats, chart: bars.length >= 2 ? { caption: 'Top offer by storage', bars: bars.map((b) => ({ label: b.st, value: b.v, text: dollars(b.v) })) } : undefined,
    table: i.prices.length ? { head: ['Storage', ...i.conds.map((c) => c.label)], rows: i.storages.map((st) => [st, ...i.conds.map((c) => { const p = i.prices.find((x) => x.storage === st && x.condition === c.id); return p ? dollars(p.price_cents) : 'Ask us'; })]) } : undefined, links: i.links };
}
function placeSection(i: { heading: string; paras: string[]; population?: number | null; place: string; daysMin?: number; daysMax?: number; estimate?: boolean; payout?: string; sellers?: number; served: boolean; links?: VizLink[] }): VizSection {
  const paid = i.payout ? payoutShort(i.payout) : null;
  const stats: VizStat[] = [i.population ? { value: i.population.toLocaleString('en-CA'), label: `People in ${i.place}` } : null,
    i.served && i.daysMin !== undefined && i.daysMax !== undefined ? { value: `${i.daysMin} to ${i.daysMax}`, unit: 'business days', label: `Parcel from ${i.place}${i.estimate ? ' (estimate)' : ''}` } : null,
    i.served && paid ? { value: paid, label: 'Payout' } : null, i.sellers && i.sellers >= 3 ? { value: String(i.sellers), label: `Sellers paid from ${i.place}, last 12 months` } : null,
    i.served ? null : { value: 'Coming soon', label: `Buying from ${i.place}` }].filter(nonEmpty);
  return { id: 'place', heading: i.heading, paras: i.paras, stats, links: i.links };
}
const faqBlock = (title: string, qa: Array<{ question: string; answer: string }>): Block[] => (qa.length ? [{ t: 'h2', text: title }, { t: 'faq', items: qa.map((f) => ({ q: f.question, a: f.answer })) }] : []);
const noPrice = (name: string): Block[] => [{ t: 'note', kind: 'warn', text: noPriceText(name) }, leadForm('ask_us', { modelName: name })];

// ---- /worth and /sell/<model>/<place> --------------------------------------------------------------------------------
async function offer(a: { family: 'worth' | 'sell'; model: string; place?: string; storage?: string; condition?: string }): Promise<PageAnswer | null> {
  const [d, s, cat] = await Promise.all([seoPage(a.family, a.model, a.place ?? null, a.storage ?? null, a.condition ?? null), siteFacts(), catalogue()]);
  if (d.status === 'redirect' && d.to) return { redirect: sellTwin(d.to) ?? d.to };
  if (d.status !== 'ok' || !d.model) return null;
  const twin = a.place ? sellTwin(`/sell/${a.model}/${a.place}`) : null; if (twin) return { redirect: twin };
  const m = d.model; const rv = await publicReviews(a.model, 6);
  const one = d.one_price_cents ? d.prices.find((p) => p.storage.toLowerCase() === a.storage && p.condition === a.condition) ?? null : null;
  const spec = specTitle(a.storage ?? null, a.condition ?? null).trim();
  const title = a.place ? `Sell your ${m.name} in ${d.place!.name}` : spec ? `${m.name} ${spec}: what it is worth` : `What is my ${m.name} worth?`;
  const path = a.family === 'worth' ? `/worth/${a.model}${a.storage ? `/${a.storage}/${a.condition}` : ''}` : `/sell/${a.model}/${a.place}`;
  const trail: Trail = [['Home', '/'], typeCrumb(m), ...(a.place || a.storage ? [[m.name, `/worth/${m.slug}`] as const] : []), [a.place ? d.place!.name : spec || m.name]];
  const storages = [...new Set(d.prices.map((p) => p.storage))]; const conds = cat.conditions.filter((c) => d.prices.some((p) => p.condition === c.id));
  const qa: Array<{ question: string; answer: string }> = [];
  if (d.top_price_cents) qa.push({ question: `How much is a used ${m.name} worth?`, answer: `Our current offer for ${an(m.name)} ${m.name} is ${dollars(d.low_price_cents)} to ${dollars(d.top_price_cents)}, by storage and condition. The price table was last set on ${longDate(d.updated_on)}.` });
  const top = d.prices.reduce<PriceRow | null>((b, p) => (!b || p.price_cents > b.price_cents ? p : b), null);
  if (top) qa.push({ question: `What is the most you pay for ${an(m.name)} ${m.name}?`, answer: `${dollars(top.price_cents)}, for the ${top.storage} in ${top.label.toLowerCase()} condition, set on ${longDate(top.set_on)}.` });
  const broken = d.prices.filter((p) => p.condition === 'broken');
  if (broken.length) qa.push({ question: `Do you buy a broken or cracked ${m.name}?`, answer: `Yes. Our current offer for a broken or cracked ${m.name} is ${dollars(Math.min(...broken.map((p) => p.price_cents)))} to ${dollars(Math.max(...broken.map((p) => p.price_cents)))} by storage.` });
  if (a.place && d.place) qa.push({ question: `How do I send my ${m.name} from ${d.place.name}?`, answer: `Mail it with the prepaid label we email you. A parcel from ${d.place.name} usually takes ${d.place.days_min} to ${d.place.days_max} business days to reach us.` });
  const at = (x: string, y: string) => `/worth/${m.slug}/${x.toLowerCase()}/${y}`;
  const priceLinks: VizLink[] = a.family === 'worth' && !a.storage && !a.place ? d.prices.map((p) => ({ href: at(p.storage, p.condition), label: `${p.storage}, ${p.label}: ${dollars(p.price_cents)}` })) : [];
  const more: VizLink[] = [...d.related.map((r) => ({ href: `/worth/${r.slug}`, label: `What is my ${r.name} worth?` })),
    ...(!a.place && !a.storage && d.top_price_cents ? [{ href: `/compare/sell-vs-trade-in/${m.slug}`, label: `${m.name}: sell or trade it in?` }, { href: `/compare/sell-vs-private-sale/${m.slug}`, label: `${m.name}: sell to us or sell it yourself?` }] : []),
    ...(a.place || a.storage ? [{ href: `/worth/${m.slug}`, label: `${m.name} price table` }] : []), ...d.places.map((p) => ({ href: sellTwin(`/sell/${m.slug}/${p.slug}`) ?? `/sell/${m.slug}/${p.slug}`, label: `Sell my ${m.name} in ${p.name}` }))];
  const sections = [
    d.prices.length ? priceSection({ name: m.name, prices: d.prices, storages, conds, one, low: d.low_price_cents, top: d.top_price_cents, updated: d.updated_on, history: a.place ? null : d.history,
      paras: a.place ? [`From ${dollars(d.low_price_cents)} to ${dollars(d.top_price_cents)}, by storage and condition, the same offer wherever you mail it from.`] : [`These are the prices we pay today for an unlocked ${m.name}. A carrier-locked device is offered a little less.`],
      links: [...(a.place ? [{ href: `/worth/${m.slug}`, label: `See the ${m.name} price table` }] : [{ href: '/devices#conditions', label: 'How we grade condition' }]), ...priceLinks] }) : null,
    d.place ? placeSection({ heading: `Selling from ${d.place.name}`, place: d.place.name, served: true, population: d.place.population, daysMin: d.place.days_min, daysMax: d.place.days_max, estimate: !d.place.carrier_confirmed, payout: s.payout_time_text, sellers: d.place.sellers_paid, paras: [
      ...(d.place.area && d.place.area !== d.place.name ? [`${d.place.name} is in ${d.place.area}, Ontario. We buy by mail from anywhere in the province.`] : []),
      `Mail it in: we email a prepaid label. A parcel from ${d.place.name} usually takes ${d.place.days_min} to ${d.place.days_max} business days${d.place.carrier_confirmed ? '' : ' (an estimate)'}.`,
      ...(s.dropoff_enabled ? [`Drop-off: ${s.dropoff_area_text}.`] : []), `Paid by ${s.payout_methods_text}, ${s.payout_time_text}.`], links: [{ href: `/sell-${m.type}/${d.place.slug}`, label: `Every ${m.type_name} model we buy in ${d.place.name}` }] }) : null,
    links('more', `Related ${m.type_name} offers`, more)].filter(nonEmpty);
  return page(path, title, d.top_price_cents ? `Current offer: ${one ? dollars(one.price_cents) : `${dollars(d.low_price_cents)} to ${dollars(d.top_price_cents)}`}. Price table last set on ${longDate(d.updated_on)}.` : undefined, trail, [
    ...(d.prices.length ? [] : noPrice(m.name)), ...vizAll(sections), { t: 'h2', text: `Get your ${m.name} quote` }, { t: 'estimator' },
    ...(d.prices.length ? [{ t: 'price_watch', title: 'Tell me when this price goes up', text: `Not ready to sell your ${m.name}? We email you when we pay more for it.`, model: m.slug, name: m.name, storages, conditions: conds.map((c) => ({ id: c.id, label: c.label })), agree: WATCH_CONSENT } as Block] : []),
    ...faqBlock(`${m.name} questions`, qa),
    ...(rv.rows.length ? [{ t: 'h2', text: 'What sellers say' } as Block, { t: 'p', text: `Written by people we paid, published as written. ${rv.average !== null ? `${rv.average} out of 5 from ${rv.count} reviews.` : ''}`.trim() } as Block,
      { t: 'cards', items: rv.rows.map((r) => ({ title: `${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}`, text: `${r.body} ${r.name}${r.province ? `, ${r.province}` : ''}${r.model ? `, sold a ${r.model}` : ''}`.trim() })) } as Block] : [])]);
}

// ---- /offer (/trade-in and /cash-for move to it) ------------------------------------------------------------------------------------
async function grid(verb: string, parts: string[]): Promise<PageAnswer | null> {
  const a: Addr | null = parseGrid(verb, parts); if (!a) return null;
  const place = a.place ? placeBySlug(a.place) : null; if (a.place && !place) return null;
  const home = moved(a); if (home) return { redirect: home };
  const [d, s, cat] = await Promise.all([seoPage('worth', a.model, null, a.storage, a.condition), siteFacts(), catalogue()]);
  if (d.status === 'redirect' && d.to) return { redirect: gridPath({ ...a, model: d.to.split('/')[2]! }) };
  if (d.status !== 'ok' || !d.model) return null;
  const one = a.storage ? d.prices.find((p) => p.storage.toLowerCase() === a.storage && p.condition === a.condition) ?? null : null;
  const use = a.use ? ucBySlug(a.use) : null; const m = d.model; const name = m.name; const path = gridPath(a);
  const { core, heading: title } = words(a, name, place);
  const idx = placeIndex(); const near = place ? idx.nearby(place, 8) : []; const ok = place ? served(place) : true;
  const around = place ? idx.around(place, 12).filter((x) => x.km <= 40) : [];
  const worth = `/worth/${m.slug}${a.storage ? `/${a.storage}/${a.condition}` : ''}`;
  const trail: Trail = [['Home', '/'], typeCrumb(m), [name, worth], ...(use ? [[use.name, `/offer/${m.slug}${a.storage ? `/${a.storage}/${a.condition}` : ''}/for/${use.slug}`] as const] : []), ...(place ? [[place.name] as const] : [[core] as const])];
  const conds = cat.conditions.filter((c) => d.prices.some((p) => p.condition === c.id)); const storages = [...new Set(d.prices.map((p) => p.storage))];
  const qa: Array<{ question: string; answer: string }> = [];
  if (d.top_price_cents) qa.push({ question: `How much is ${an(name)} ${name} worth?`, answer: `Our current offer for ${an(name)} ${name} is ${dollars(d.low_price_cents)} to ${dollars(d.top_price_cents)}, by storage and condition. The price table was last set on ${longDate(d.updated_on)}.` });
  if (one) qa.push({ question: `What do you pay for ${an(name)} ${name} with ${one.storage} in ${one.label.toLowerCase()} condition?`, answer: `${dollars(one.price_cents)}, set on ${longDate(one.set_on)}.` });
  if (place) qa.push({ question: `Can I sell my ${name} from ${place.name}?`, answer: ok ? `Yes. We email a prepaid label and buy by mail from anywhere in Canada${place.kind === 'country' ? '' : `, including ${placeLabel(place)}`}.` : `Not yet. Buying from ${place.country} is coming soon; today we buy by mail from Canada.` });
  const local = place ? await localFacts(m.slug, place.slug) : null;
  const typeOk = (TYPES as readonly string[]).includes(m.type);
  const ref = (p: Place) => ({ slug: p.slug, name: p.name, lat: p.lat, lng: p.lng, kind: p.kind, parent: null });
  const board = sellBoard({ name, prices: d.prices, one: one ? { storage: one.storage, condition: one.condition } : null, updatedOn: d.updated_on ? longDate(d.updated_on) : null, history: d.history, conditions: cat.conditions,
    site: s, place: local && ok ? { name: place!.name, days_min: local.days_min, days_max: local.days_max, carrier_confirmed: local.carrier_confirmed } : null }, place ? ref(place) : null, near.map(ref));
  const more: VizLink[] = [{ href: worth, label: `${name} price page` }, ...(place ? [{ href: `/in/${place.slug}`, label: `Sell a device in ${place.name}` }] : []),
    ...(typeOk && place && typePlace(place.slug) ? [{ href: `/sell-${m.type}/${typePlace(place.slug)}`, label: `Every ${m.type_name} we buy in ${place.name}` }] : []),
    ...(place ? near.map((q) => ({ href: `${path.replace(/\/in\/[^/]+$/, '')}/in/${q.slug}`, label: `Sell my ${name} in ${q.name}` })) : []),
    ...USE_CASES.filter((u) => u.slug !== a.use).map((u) => ({ href: `/offer/${m.slug}${a.storage ? `/${a.storage}/${a.condition}` : ''}/for/${u.slug}${a.place ? `/in/${a.place}` : ''}`, label: `${name} for ${u.name.toLowerCase()}` }))];
  const pop = (n: number) => n.toLocaleString('en-CA');
  const sections = [
    use ? { id: 'plan', heading: `Selling for ${use.audience}`, paras: [use.plan, ...use.tips, ...(use.business ? [`Selling ${s.bulk_min_devices} devices or more? Ask for a business quote.`] : [])], stats: use.business ? [{ value: String(s.bulk_min_devices), unit: 'devices', label: 'Bulk quote starts at' }] : undefined, links: use.business ? [{ href: '/business', label: 'Ask for a business quote' }] : undefined } : null,
    d.prices.length ? priceSection({ name, prices: d.prices, storages, conds, one, low: d.low_price_cents, top: d.top_price_cents, updated: d.updated_on, paras: ['The same offer wherever you mail it from.', `Also searched as: trade in my ${name}, get cash for my ${name}.`], links: [{ href: worth, label: `See the full ${name} price page` }] }) : null,
    place ? placeSection({ heading: `${ok ? 'Selling from' : 'About'} ${place.name}`, place: place.name, served: ok, population: place.population, payout: s.payout_time_text, sellers: local?.sellers_paid, paras: [
      `${place.name} is ${place.kind === 'country' ? 'a country' : place.kind === 'region' ? `in ${place.country}` : `in ${place.region || place.country}`}${place.population ? `, with a population of about ${pop(place.population)} (GeoNames)` : ''}.`,
      ...(ok ? [`Mail it in: we email a prepaid label, so you send it from ${place.name} without a trip.`, `Paid by ${s.payout_methods_text}, ${s.payout_time_text}.`, ...(s.dropoff_enabled ? [`Drop-off: ${s.dropoff_area_text}.`] : [])] : [`We do not buy from ${place.country} yet. Buying here is coming soon, and the offer above is for devices mailed from Canada.`])] }) : null,
    ...board.sections,
    place && around.length ? { id: 'around', heading: `Other areas close to ${place.name}`, paras: [`These neighbourhoods have no page of their own; the offer above is the same for all of them, because we buy by mail: ${around.map((x) => `${x.name} (${x.km < 1 ? 'under 1 km' : `${Math.round(x.km)} km`})`).join(', ')}.`] } : null,
    links('more', 'More pages', more)].filter(nonEmpty);
  return page(path, title, d.top_price_cents ? `Current offer: ${one ? dollars(one.price_cents) : `${dollars(d.low_price_cents)} to ${dollars(d.top_price_cents)}`}. Price table last set on ${longDate(d.updated_on)}.` : undefined, trail, [
    ...vizAll(sections), ...(d.prices.length ? [] : noPrice(name)), ...(ok ? [{ t: 'h2', text: `Get your ${name} quote` } as Block, { t: 'estimator' } as Block] : []), ...faqBlock(`${name} questions`, qa),
    ...(board.sources.length ? [{ t: 'p', text: `Sources: ${board.sources.map((x) => x.name).join('; ')}.` } as Block] : [])]);
}

// ---- /sell-<type>/<place> --------------------------------------------------------------------------------------------
async function typePageDoc(type: string, place: string): Promise<PageAnswer | null> {
  const [d, s] = await Promise.all([typePage(type, place), siteFacts()]); if (d.status !== 'ok') return null;
  const sections = [
    { id: 'prices', heading: `Top prices for ${d.type.plural} today`, paras: [], stats: d.models[0] ? [{ value: dollars(d.models[0].top_cents), label: `Top offer: ${d.models[0].name}` }, { value: String(d.models.length), label: `${d.type.plural} we price` }] : undefined,
      chart: d.models.length >= 2 ? { caption: 'Top offer by model', bars: d.models.map((m) => ({ label: m.name, value: m.top_cents, text: `up to ${dollars(m.top_cents)}` })) } : undefined, links: d.models.map((m) => ({ href: `/worth/${m.slug}`, label: m.name })) },
    placeSection({ heading: `Selling from ${d.place.name}`, place: d.place.name, served: true, daysMin: d.place.days_min, daysMax: d.place.days_max, estimate: !d.place.carrier_confirmed, payout: s.payout_time_text, paras: [
      `A free prepaid label by email. Most boxes from ${d.place.name} arrive in ${d.place.days_min} to ${d.place.days_max} business days${d.place.carrier_confirmed ? '' : ' (an estimate)'}.`,
      'We check the device on arrival against the condition you chose. If it differs, you choose the new price or free return shipping.',
      `Paid by ${s.payout_methods_text}, ${s.payout_time_text}. Your quote is held for ${s.quote_valid_days} days.`, ...(s.dropoff_enabled ? [`Drop-off is also open in ${s.dropoff_area_text}.`] : [])] }),
    links('nearby', `Sell your ${d.type.plural} in a nearby place`, d.related.map((r) => ({ href: `/sell-${d.type.id}/${r.slug}`, label: r.name }))),
    links('others', `Other devices in ${d.place.name}`, d.types.map((t) => ({ href: `/sell-${t.id}/${d.place.slug}`, label: t.plural })))].filter(nonEmpty);
  return page(`/sell-${d.type.id}/${d.place.slug}`, `Sell your ${d.type.plural} in ${d.place.name}`, `Get today's price in a minute, mail it free from ${d.place.name} and get paid ${s.payout_time_text}.`, [['Home', '/'], typeCrumb({ type: d.type.id }), [d.place.name]], [
    ...vizAll(sections), { t: 'h2', text: 'Get your exact price' }, { t: 'p', text: "Choose the model, storage and condition and the estimator shows today's price from our table." }, { t: 'estimator' },
    { t: 'p', text: 'Selling ten or more for a business?' }, { t: 'links', items: [{ label: `Business sales in ${d.place.name}`, to: `/business/${d.place.slug}` }] }]);
}

/** "Tell me when a price goes up" for a list of models (the site's PriceWatchBox); nothing when none has a price. */
export function priceWatchAny(models: Array<{ slug: string; name: string; storages: string[] }>, conditions: Array<{ id: string; label: string }>): Block[] {
  const devices = models.filter((m) => m.storages.length).map((m) => ({ model: m.slug, name: m.name, storages: m.storages })); const first = devices[0];
  return first ? [{ t: 'price_watch', title: 'Tell me when a price goes up', text: 'Not ready to sell? Pick your device and we email you when we pay more for it.', ...first, devices, conditions: conditions.map((c) => ({ id: c.id, label: c.label })), agree: WATCH_CONSENT }] : [];
}
// ---- /sell-<type> ------------------------------------------------------------------------------------------------------
async function typeHubDoc(type: string): Promise<PageAnswer | null> {
  const [cat, s] = await Promise.all([catalogue(), siteFacts()]); const d = typeHub(cat, s, type); if (!d) return null;
  return page(`/sell-${type}`, d.h1, d.lead, [['Home', '/'], ['Devices we buy', '/devices'], [d.plural]], [
    { t: 'h2', text: 'Get your quote' }, { t: 'estimator' },
    { t: 'h2', text: `${d.plural} we buy` }, { t: 'links', items: d.models.map((m) => ({ label: `${m.name}: ${priceNote(m.top_cents)}`, to: `/worth/${m.slug}` })) },
    ...(d.priced[0] ? [{ t: 'h2', text: `Top prices for ${d.one}s today` } as Block, { t: 'stat', items: [{ label: `Top offer: ${d.priced[0].name}`, value: dollars(d.priced[0].top_cents) }, { label: 'Models with a price', value: String(d.priced.length) }, { label: 'Quote held', value: `${s.quote_valid_days} days` }] } as Block] : []),
    { t: 'h2', text: `How to sell your ${d.one}` }, { t: 'steps', items: howItWorks(s) },
    { t: 'h2', text: 'What each condition means' }, { t: 'list', items: cat.conditions.map((c) => `${c.label}: ${c.summary}`) }, { t: 'links', items: [{ label: 'The full checklist', to: '/devices#conditions' }] },
    { t: 'h2', text: `Sell your ${d.one} from your city` }, { t: 'links', items: [...hubCities(type).map((c) => ({ label: c.label, to: c.href })), { label: 'Every province', to: '/in' }] },
    { t: 'h2', text: 'Other devices we buy' }, { t: 'links', items: TYPE_IDS.filter((x) => x !== type).flatMap((x) => { const o = typeHub(cat, s, x); return o ? [{ label: o.h1, to: `/sell-${x}` }] : []; }) },
    ...priceWatchAny(d.priced, cat.conditions), ...faqBlock(`Questions about selling your ${d.one}`, d.faq)]);
}

/** The way to a call, while there is a time to pick (the site's CallInvite). */
const callLink = async () => (await callsOpen()) ? [{ t: 'cta' as const, label: 'Book a call with our team', to: '/book-a-call', text: 'Many devices, or questions first?' }] : [];
// ---- /business ---------------------------------------------------------------------------------------------------------
async function business(place?: string): Promise<PageAnswer | null> {
  let d: SeoPage | null = null;
  if (place) { d = await seoPage('business', null, place); if (d.status !== 'ok' || !d.place) return null; }
  const [s, inds] = await Promise.all([siteFacts(), place ? Promise.resolve([]) : industries()]);
  const p = d?.place; const path = p ? `/business/${p.slug}` : '/business';
  const steps = ['Send the enquiry with a rough count and the device types.', 'We ask for your device list: model, storage and condition.', 'We price every device from our price table and send one offer for the lot.', 'We collect, count and inspect, then send one payment and a statement that lists every device.'];
  const sections = [
    { id: 'how', heading: 'How a bulk sale works', paras: [], timeline: steps.map((t, n) => ({ when: `Step ${n + 1}`, title: t })) } as VizSection,
    { id: 'terms', heading: 'Bulk terms', paras: [...businessBenefits(s), `Paid by ${s.payout_methods_text}, ${s.payout_time_text}.`, ...(p ? [`Collection from ${p.name}: courier pickup from ${s.bulk_pickup_min_devices} devices; smaller lots ship with prepaid labels, usually ${p.days_min} to ${p.days_max} business days${p.carrier_confirmed ? '' : ' (an estimate)'}.`] : []), 'Companies also call this IT asset recovery: we buy the devices, wipe each one and list it on your statement.', 'Selling one device? Get an instant quote or see the devices we buy.'],
      stats: [{ value: String(s.bulk_pickup_min_devices), unit: 'devices', label: 'Courier pickup from' }, ...(payoutShort(s.payout_time_text) ? [{ value: payoutShort(s.payout_time_text)!, label: 'Payout' }] : []), ...(p ? [{ value: `${p.days_min} to ${p.days_max}`, unit: 'business days', label: `Prepaid label from ${p.name}` }] : [])],
      links: [{ href: '/', label: 'Get an instant quote' }, { href: '/devices', label: 'The devices we buy' }] } as VizSection,
    links('nearby', 'Business sales in other places', (d?.related ?? []).map((r) => ({ href: `/business/${r.slug}`, label: `Bulk device sales in ${r.name}` }))),
    inds.length ? { id: 'industries', heading: 'By business', paras: inds.map((i) => `${i.plural.replace(/\b[a-z]/g, (c) => c.toUpperCase())}: ${i.uses}`), links: inds.flatMap((i) => i.types.map((t) => ({ href: `/business/sell-${t.id}/${i.slug}`, label: `${t.plural} from ${i.plural}` }))) } as VizSection : null].filter(nonEmpty);
  return page(path, `Sell your company's devices in bulk${p ? ` in ${p.name}` : ''}`, 'Phones, tablets and laptops from offices, retail, healthcare, construction and schools.',
    [['Home', '/'], ...(p ? [['Business sales', '/business'] as const, [p.name] as const] : [['Business sales'] as const])], [...vizAll(sections), ...(await callLink()), leadForm('bulk', { title: 'Request a bulk quote' })]);
}
const cap = (s: string) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());
async function industry(type: string, ind: string, place: string | null): Promise<PageAnswer | null> {
  const [d, s] = await Promise.all([industryPage(type, ind, place), siteFacts()]); if (d.status !== 'ok') return null;
  const where = d.place ? ` in ${d.place.name}` : ''; const base = `/business/sell-${d.type.id}/${d.industry.slug}`;
  const sections = [
    { id: 'uses', heading: `What we usually buy from ${d.industry.plural}`, paras: [d.industry.uses] },
    { id: 'prices', heading: `Top prices for ${d.type.plural} today`, paras: [], stats: d.models[0] ? [{ value: dollars(d.models[0].top_cents), label: `Top offer: ${d.models[0].name}` }] : undefined, links: d.models.map((m) => ({ href: `/worth/${m.slug}`, label: m.name })) },
    { id: 'terms', heading: 'Bulk terms', paras: [...businessBenefits(s), `Paid by ${s.payout_methods_text}, ${s.payout_time_text}.`, ...(d.place ? [`From ${d.place.name}: courier pickup from ${s.bulk_pickup_min_devices} devices; smaller lots ship with prepaid labels, usually ${d.place.days_min} to ${d.place.days_max} business days${d.place.carrier_confirmed ? '' : ' (an estimate)'}.`] : [])],
      stats: d.place ? [{ value: `${d.place.days_min} to ${d.place.days_max}`, unit: 'business days', label: `Prepaid label from ${d.place.name}` }] : undefined },
    links('others', `Other devices from ${d.industry.plural}`, d.other_types.map((t) => ({ href: `/business/sell-${t.id}/${d.industry.slug}`, label: t.plural }))),
    links('industries', `Other businesses that sell ${d.type.plural}`, d.related.map((r) => ({ href: `/business/sell-${r.type}/${r.slug}`, label: cap(r.name) })))].filter(nonEmpty) as VizSection[];
  return page(d.place ? `${base}/${d.place.slug}` : base, `Sell your ${d.industry.name}'s ${d.type.plural}${where}`, d.industry.intro,
    [['Home', '/'], ['Business sales', '/business'], ...(d.place ? [[`${d.type.plural} from ${d.industry.plural}`, base] as const, [d.place.name] as const] : [[`${d.type.plural} from ${d.industry.plural}`] as const])], [
    ...vizAll(sections), ...(await callLink()), leadForm('bulk', { title: 'Request a bulk quote' }), ...faqBlock(`Questions ${d.industry.plural} ask`, d.industry.faq.map((f) => ({ question: f.q, answer: f.a })))]);
}

// ---- /in -----------------------------------------------------------------------------------------------------------------
async function inPlace(slug: string): Promise<PageAnswer | null> {
  const p = placeBySlug(slug); if (!p) return null;
  const [cat, s] = await Promise.all([catalogue(), siteFacts()]); const idx = placeIndex(); const ok = served(p);
  const near = idx.nearby(p, 12), kids = idx.children(p, 24);
  const b: Block[] = [];
  if (p.population) b.push({ t: 'p', text: `${p.name} has about ${p.population.toLocaleString('en-CA')} people (GeoNames, CC BY 4.0).` });
  if (ok) for (const [t, models] of cat.types.map((t) => [t, t.models.filter((m) => m.storages.length)] as const)) if (models.length) b.push({ t: 'h2', text: `${typeTitle(t.plural)} we buy in ${p.name}`, id: `t-${t.id}` }, { t: 'links', items: [...models.slice(0, 24).map((m) => ({ label: `Sell my ${m.name}`, to: `/offer/${m.slug}/in/${p.slug}` })), { label: `All ${t.plural} we buy`, to: `/sell-${t.id}` }] });
  if (kids.length) b.push({ t: 'h2', text: p.kind === 'country' ? 'Provinces and states' : 'Biggest places' }, { t: 'links', items: kids.map((q) => ({ label: q.name, to: `/in/${q.slug}` })) });
  if (near.length) b.push({ t: 'h2', text: 'Nearby places' }, { t: 'links', items: near.map((q) => ({ label: q.name, to: `/in/${q.slug}` })) });
  return page(`/in/${p.slug}`, `Sell a used device in ${p.name}`, ok ? `We buy used phones, tablets and laptops by mail from anywhere in Canada${p.kind === 'country' ? '' : `, including ${placeLabel(p)}`}. Paid by ${s.payout_methods_text}, ${s.payout_time_text}.` : `We do not buy from ${p.country} yet. Buying here is coming soon.`, [['Home', '/'], ['Places', '/in'], [p.name]], b);
}
async function inHub(): Promise<PageAnswer> {
  const ca = placeBySlug('canada'); const prov = ca ? placeIndex().children(ca, 20) : [];
  return page('/in', 'Where we buy used devices', 'We buy by mail from anywhere in Canada. Buying from other countries is coming soon.', [['Home', '/'], ['Places']], [{ t: 'links', items: [...(ca ? [{ label: 'All of Canada', to: `/in/${ca.slug}` }] : []), ...prov.map((p) => ({ label: p.name, to: `/in/${p.slug}` }))] }]);
}

export async function buildFamily(r: Route): Promise<PageAnswer | null> {
  const a = r.a;
  switch (r.kind) {
    case 'worth': return offer({ family: 'worth', model: a[0]!, storage: a[1], condition: a[2] });
    case 'sell-place': return offer({ family: 'sell', model: a[0]!, place: a[1] });
    case 'sell-model': { const d = await seoPage('worth', a[0]!, null); if (d.status === 'redirect' && d.to) return { redirect: d.to }; return d.status === 'ok' && d.model ? { redirect: `/worth/${d.model.slug}` } : null; }
    case 'grid': return grid(a[0]!, a.slice(1));
    case 'type-hub': return typeHubDoc(a[0]!);
    case 'type': return typePageDoc(a[0]!, a[1]!);
    case 'business': return business();
    case 'business-place': return business(a[0]);
    case 'industry': return industry(a[0]!, a[1]!, a[2] ?? null);
    case 'in-hub': return inHub();
    case 'in-place': return inPlace(a[0]!);
    case 'buy': return buy(a);
    default: return null;
  }
}
