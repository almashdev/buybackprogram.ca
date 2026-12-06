import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { faq as faqLd, pageMeta, product } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { Estimator } from '@/features/home/Estimator';
import { SITE } from '@/lib/site-seo';
import { catalogue, dollars, longDate, siteFacts } from '@/server/site';
import { seoPage, TYPES } from './data';
import { indexable, parse, pathOf, ucBySlug, USE_CASES, VERBS, type Addr } from '@/lib/seo/grid';
import '@almash/kit/seo-viz/viz.css';
import { VizBoard } from '@almash/kit/seo-viz';
import { sellBoard } from '@/lib/seo/data-blocks';
import { placeBySlug, placeIndex, placeLabel, served, type Place } from '@/lib/seo/world';

// The grid pages (almash REQ-071): a model, or a model with a storage and a condition, for a use case and/or in a place.
// Every number comes from the price table; a place says only what the place set holds; a place we do not buy from yet says coming soon.
const cut = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 3).trimEnd()}...`);
const an = (name: string) => (/^(i[A-Z]|[aeiouAEIOU]|8|11|18)/.test(name) ? 'an' : 'a');
const pop = (n: number) => n.toLocaleString('en-CA');
const link = 'inline-flex px-4 py-2 rounded-full border border-border text-navy text-sm hover:border-amber';
const h2 = 'font-[var(--font-clash)] text-navy text-2xl font-semibold mb-3';

async function load(a: Addr) {
  const place = a.place ? placeBySlug(a.place) : null;
  if (a.place && !place) notFound();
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
  return pageMeta(SITE, { title: w.title, description: description.length < 70 ? `${description} Price table set by us, checked daily.` : description, path: pathOf(a), noindex: !index }) as Metadata;
}

export async function GridPage({ verb, parts }: { verb: string; parts: string[] }) {
  const a = parse(verb, parts); if (!a) notFound();
  const [{ d, place, one, use }, s, cat] = await Promise.all([load(a), siteFacts(), catalogue()]);
  const m = d.model!; const name = m.name; const w = words(a, name, one, place, use); const path = pathOf(a);
  const idx = placeIndex(); const near = place ? idx.nearby(place, 8) : [];
  const ok = place ? served(place) : true;
  const worth = `/worth/${m.slug}${a.storage ? `/${a.storage}/${a.condition}` : ''}`;
  const trail = [['Home', '/'], ['Devices we buy', '/devices'], [name, worth], ...(use ? [[use.name, `/offer/${m.slug}${a.storage ? `/${a.storage}/${a.condition}` : ''}/for/${use.slug}`] as const] : []), ...(place ? [[place.name]] : [[w.core]])] as Array<readonly [string, string?]>;
  const conds = cat.conditions.filter((c) => d.prices.some((p) => p.condition === c.id)); const storages = [...new Set(d.prices.map((p) => p.storage))];
  const qa: Array<{ question: string; answer: string }> = [];
  if (d.top_price_cents) qa.push({ question: `How much is ${an(name)} ${name} worth?`, answer: `Our current offer for ${an(name)} ${name} is ${dollars(d.low_price_cents)} to ${dollars(d.top_price_cents)}, by storage and condition. The price table was last set on ${longDate(d.updated_on)}.` });
  if (one) qa.push({ question: `What do you pay for ${an(name)} ${name} with ${one.storage} in ${one.label.toLowerCase()} condition?`, answer: `${dollars(one.price_cents)}, set on ${longDate(one.set_on)}.` });
  if (place) qa.push({ question: `Can I sell my ${name} from ${place.name}?`, answer: ok ? `Yes. We email a prepaid label and buy by mail from anywhere in Canada, including ${placeLabel(place)}. We pay by ${s.payout_methods_text}, ${s.payout_time_text}.` : `Not yet. Buying from ${place.country} is coming soon; today we buy by mail from Canada.` });
  if (use) qa.push({ question: `Is this a good fit for ${use.audience}?`, answer: use.plan });
  const lead = d.top_price_cents ? `Current offer: ${one ? dollars(one.price_cents) : `${dollars(d.low_price_cents)} to ${dollars(d.top_price_cents)}`}. Price table last set on ${longDate(d.updated_on)}.` : undefined;
  const ref = (p: Place) => ({ slug: p.slug, name: p.name, lat: p.lat, lng: p.lng, kind: p.kind, parent: null });
  const board = sellBoard({ name, prices: d.prices, one: one ? { storage: one.storage, condition: one.condition } : null, updatedOn: d.updated_on ? longDate(d.updated_on) : null, history: d.history, conditions: cat.conditions,
    site: s, place: d.place && ok ? { name: place!.name, days_min: d.place.days_min, days_max: d.place.days_max, carrier_confirmed: d.place.carrier_confirmed } : null }, place ? ref(place) : null, near.map(ref));
  const typeOk = (TYPES as readonly string[]).includes(m.type);
  return (
    <Page title={w.title} trail={trail} lead={lead}>
      {use ? <section aria-labelledby="plan" className="mb-12 max-w-[760px]"><h2 id="plan" className={h2}>Selling for {use.audience}</h2><p className="text-grey-text mb-3">{use.plan}</p>
        <ul className="list-disc pl-6 text-grey-text space-y-2">{use.tips.map((t) => <li key={t}>{t}</li>)}</ul>
        {use.business ? <p className="mt-3 text-grey-text">Selling {s.bulk_min_devices} devices or more? <Link className="underline text-navy" href="/business">Ask for a business quote</Link>.</p> : null}</section> : null}
      {d.prices.length ? (
        <section aria-labelledby="prices" className="mb-12"><h2 id="prices" className={h2}>What we pay for {an(name)} {name}</h2>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-labelledby="prices"><table className="w-full text-left border border-border rounded-lg text-sm"><caption className="sr-only">{name} offer prices in Canadian dollars</caption>
            <thead className="bg-secondary text-navy"><tr><th scope="col" className="p-3">Storage</th>{conds.map((c) => <th scope="col" key={c.id} className="p-3">{c.label}</th>)}</tr></thead>
            <tbody>{storages.map((st) => <tr key={st} className="border-t border-border"><th scope="row" className="p-3 font-semibold text-navy">{st}</th>{conds.map((c) => { const p = d.prices.find((x) => x.storage === st && x.condition === c.id); const on = !!one && one.storage === st && one.condition === c.id; return <td key={c.id} className={`p-3 ${on ? 'bg-amber/15 font-bold text-navy' : 'text-grey-text'}`}>{p ? dollars(p.price_cents) : 'Ask us'}</td>; })}</tr>)}</tbody></table></div>
          <p className="text-grey-text text-sm mt-3">The same offer wherever you mail it from. <Link className="underline text-navy" href={worth}>See the full {name} price page</Link>.</p></section>
      ) : <p className="rounded-lg border border-amber bg-amber/5 p-5 text-navy mb-10">We are not buying the {name} online right now. Use the form below and a person replies with an offer.</p>}
      {place ? (
        <section aria-labelledby="local" className="mb-12 max-w-[760px]"><h2 id="local" className={h2}>{ok ? 'Selling from' : 'About'} {place.name}</h2>
          <ul className="list-disc pl-6 text-grey-text space-y-2">
            <li>{place.name} is {place.kind === 'country' ? 'a country' : place.kind === 'region' ? `in ${place.country}` : `in ${place.region || place.country}`}{place.population ? `, with a population of about ${pop(place.population)} (GeoNames)` : ''}.</li>
            {ok ? <><li>Mail it in: we email a prepaid label, so you send it from {place.name} without a trip.</li><li>Paid by {s.payout_methods_text}, {s.payout_time_text}.</li>{s.dropoff_enabled ? <li>Drop-off: {s.dropoff_area_text}.</li> : null}</>
              : <li>We do not buy from {place.country} yet. Buying here is coming soon, and the offer above is for devices mailed from Canada.</li>}
          </ul></section>
      ) : null}
      {ok ? <aside aria-labelledby="quote" className="mb-12 max-w-[720px]"><h2 id="quote" className={h2}>Get your {name} quote</h2><Estimator cat={cat} dropoff={s.dropoff_enabled} phoneBox={s.phone_box_on} preset={{ type: m.type, model: m.slug }} /></aside> : null}
      <VizBoard sections={board.sections} />
      {board.sources.length ? <p className="text-grey-text text-xs mb-12 max-w-[760px]">Sources: {board.sources.map((x) => x.name).join('; ')}.</p> : null}
      {qa.length ? <section aria-labelledby="faq" className="mb-12 max-w-[760px]"><h2 id="faq" className={h2}>{name} questions</h2><dl className="space-y-4">{qa.map((q) => <div key={q.question}><dt className="font-semibold text-navy">{q.question}</dt><dd className="text-grey-text">{q.answer}</dd></div>)}</dl></section> : null}
      <nav aria-labelledby="related" className="border-t border-border pt-8"><h2 id="related" className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-3">More pages</h2>
        <ul className="flex flex-wrap gap-3">
          <li><Link className={link} href={worth}>{name} price page</Link></li>
          {place ? <li><Link className={link} href={`/in/${place.slug}`}>Sell a device in {place.name}</Link></li> : null}
          {typeOk && place ? <li><Link className={link} href={`/sell-${m.type}/${place.slug}`}>Every {m.type_name} we buy in {place.name}</Link></li> : null}
          {place ? near.map((q) => <li key={q.slug}><Link className={link} href={`${path.replace(/\/in\/[^/]+$/, '')}/in/${q.slug}`}>{VERBS[a.verb]} {name} in {q.name}</Link></li>) : null}
          {USE_CASES.filter((u) => u.slug !== a.use).map((u) => <li key={u.slug}><Link className={link} href={`/offer/${m.slug}${a.storage ? `/${a.storage}/${a.condition}` : ''}/for/${u.slug}${a.place ? `/in/${a.place}` : ''}`}>{name} for {u.name.toLowerCase()}</Link></li>)}
        </ul></nav>
      <JsonLd trail={trail} path={path} nodes={[
        d.top_price_cents && ok ? product(SITE, { name: `Used ${name}`, path, brand: m.brand ?? undefined, description: `${w.core}: current offer ${dollars(one?.price_cents ?? d.top_price_cents)}`, priceCents: one?.price_cents ?? d.top_price_cents, currency: 'CAD', inStock: true }) : null,
        qa.length >= 3 ? faqLd(qa) : null]} />
    </Page>
  );
}
