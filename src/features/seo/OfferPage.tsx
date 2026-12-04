import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { faq as faqLd, pageMeta, product } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { Estimator } from '@/features/home/Estimator';
import { SITE } from '@/lib/site-seo';
import { catalogue, dollars, longDate, siteFacts, type SiteFacts } from '@/server/site';
import { seoPage, type SeoPage } from './data';
import { publicReviews } from '@/server/reviews';
import { ShareButton } from '@/features/app-shell/ShareButton';

// The "what is it worth" and "sell a model in a place" pages. Every number comes from the price table or a setting;
// a missing fact drops its sentence. A page below the quality gate is still useful to a person but is not indexed.
export interface OfferArgs { family: 'worth' | 'sell'; model: string; place?: string; storage?: string; condition?: string }
/** "a" or "an" before a model name (an iPad, an iPhone, a Galaxy, an 11th gen). */
const an = (name: string) => (/^(i[A-Z]|[aeiouAEIOU]|8|11|18)/.test(name) ? 'an' : 'a');
const pathOf = (a: OfferArgs) => a.family === 'worth' ? `/worth/${a.model}${a.storage ? `/${a.storage}/${a.condition}` : ''}` : `/sell/${a.model}/${a.place}`;
async function load(a: OfferArgs): Promise<SeoPage> {
  const d = await seoPage(a.family, a.model, a.place ?? null, a.storage ?? null, a.condition ?? null);
  if (d.status === 'redirect' && d.to) permanentRedirect(d.to);
  if (d.status !== 'ok' || !d.model) notFound();
  return d;
}
const words = (a: OfferArgs, d: SeoPage) => {
  const name = d.model!.name;
  const one = d.one_price_cents ? d.prices.find((p) => p.storage.toLowerCase() === a.storage && p.condition === a.condition) : null;
  const title = a.place ? `Sell Your ${name} in ${d.place!.name}` : one ? `${name} ${one.storage} ${one.label}: What It Is Worth` : `What Is My ${name} Worth?`;
  const description = d.top_price_cents
    ? a.place ? `Sell your ${name} from ${d.place!.name}, Ontario. Our current offer is ${dollars(d.low_price_cents)} to ${dollars(d.top_price_cents)} by storage and condition. Mail it in with a prepaid label.`
      : one ? `Our current offer for an ${name} with ${one.storage} in ${one.label.toLowerCase()} condition is ${dollars(one.price_cents)}. See the full price table and get a quote.`
      : `Our current offer for a used ${name} is ${dollars(d.low_price_cents)} to ${dollars(d.top_price_cents)} by storage and condition. See the full table and get a quote.`
    : `We are not buying the ${name} online right now. Send us the details and a person replies with an offer.`;
  return { title, description, one };
};
export async function offerMetadata(a: OfferArgs): Promise<Metadata> {
  const [d, s] = await Promise.all([load(a), siteFacts()]);
  const w = words(a, d);
  // the model's value page has a French twin (/fr/valeur/<model>); hreflang both ways
  const fr = a.family === 'worth' && !a.storage && s.lang_fr_on ? { 'fr-CA': `/fr/valeur/${d.model!.slug}` } : undefined;
  return pageMeta(SITE, { title: w.title.length > 60 ? w.title.slice(0, 57) + '...' : w.title, description: w.description.slice(0, 160), path: pathOf(a), noindex: !d.index, languages: fr }) as Metadata;
}

function faqFor(a: OfferArgs, d: SeoPage, s: SiteFacts) {
  const name = d.model!.name; const out: Array<{ question: string; answer: string }> = [];
  if (d.top_price_cents) out.push({ question: `How much is a used ${name} worth?`, answer: `Our current offer for ${an(name)} ${name} is ${dollars(d.low_price_cents)} to ${dollars(d.top_price_cents)}, by storage and condition. The price table was last set on ${longDate(d.updated_on)}.` });
  const top = d.prices.reduce<SeoPage['prices'][number] | null>((b, p) => (!b || p.price_cents > b.price_cents ? p : b), null);
  if (top) out.push({ question: `What is the most you pay for ${an(name)} ${name}?`, answer: `${dollars(top.price_cents)}, for the ${top.storage} in ${top.label.toLowerCase()} condition, set on ${longDate(top.set_on)}.` });
  const broken = d.prices.filter((p) => p.condition === 'broken');
  if (broken.length) out.push({ question: `Do you buy a broken or cracked ${name}?`, answer: `Yes. Our current offer for a broken or cracked ${name} is ${dollars(Math.min(...broken.map((p) => p.price_cents)))} to ${dollars(Math.max(...broken.map((p) => p.price_cents)))} by storage.` });
  if (a.place && d.place) out.push({ question: `How do I send my ${name} from ${d.place.name}?`, answer: `Mail it with the prepaid label we email you. A parcel from ${d.place.name} usually takes ${d.place.days_min} to ${d.place.days_max} business days to reach us.` });
  void s;
  return out;
}

export async function OfferPage(a: OfferArgs) {
  const [d, s, cat, rv] = await Promise.all([load(a), siteFacts(), catalogue(), publicReviews(a.model, 6)]);
  const m = d.model!; const w = words(a, d); const path = pathOf(a);
  const trail = [['Home', '/'], ['Devices we buy', '/devices'], ...(a.place || a.storage ? [[m.name, `/worth/${m.slug}`] as const] : []), [a.place ? d.place!.name : w.one ? `${w.one.storage}, ${w.one.label}` : m.name]] as Array<readonly [string, string?]>;
  const storages = [...new Set(d.prices.map((p) => p.storage))];
  const conds = cat.conditions.filter((c) => d.prices.some((p) => p.condition === c.id));
  const qa = faqFor(a, d, s);
  const dataFaqs = qa.filter((q) => /\$\d/.test(q.answer) || /\d+ (to|days)/.test(q.answer));
  return (
    <Page title={w.title} trail={trail} lead={d.top_price_cents ? `Current offer: ${w.one ? dollars(w.one.price_cents) : `${dollars(d.low_price_cents)} to ${dollars(d.top_price_cents)}`}. Price table last set on ${longDate(d.updated_on)}.` : undefined}>
      <div className="mb-6"><ShareButton title={w.title} path={path} /></div>
      {m.intro && !a.place && !a.storage ? <p className="text-lg text-grey-text mb-8 max-w-[720px]">{m.intro}</p> : null}
      {d.prices.length && a.place ? (
        <section aria-labelledby="prices" className="mb-12">
          <h2 id="prices" className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-2">What we pay for {an(m.name)} {m.name}</h2>
          <p className="text-grey-text">From {dollars(d.low_price_cents)} to {dollars(d.top_price_cents)}, by storage and condition, the same offer wherever you mail it from. <Link className="underline text-navy" href={`/worth/${m.slug}`}>See the {m.name} price table</Link>.</p>
        </section>
      ) : d.prices.length ? (
        <section aria-labelledby="prices" className="mb-12">
          <h2 id="prices" className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-2">{m.name} offer by storage and condition</h2>
          <p className="text-grey-text mb-5">These are the prices we pay today for an unlocked {m.name}. A carrier-locked device is offered a little less. {m.synonyms.length ? `Also searched as: ${m.synonyms.join(', ')}. ` : ''}<Link className="underline text-navy" href="/devices#conditions">How we grade condition</Link>.</p>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-labelledby="prices"><table className="w-full text-left border border-border rounded-lg text-sm">
            <caption className="sr-only">{m.name} offer prices in Canadian dollars</caption>
            <thead className="bg-secondary text-navy"><tr><th scope="col" className="p-3">Storage</th>{conds.map((c) => <th scope="col" key={c.id} className="p-3">{c.label}</th>)}</tr></thead>
            <tbody>{storages.map((st) => <tr key={st} className="border-t border-border"><th scope="row" className="p-3 font-semibold text-navy">{st}</th>{conds.map((c) => { const p = d.prices.find((x) => x.storage === st && x.condition === c.id); const on = w.one === p && !!p;
              return <td key={c.id} className={`p-3 ${on ? 'bg-amber/15 font-bold text-navy' : 'text-grey-text'}`}>{p ? (a.family === 'worth' && !a.storage ? <Link className="underline" href={`/worth/${m.slug}/${st.toLowerCase()}/${c.id}`}>{dollars(p.price_cents)}</Link> : dollars(p.price_cents)) : 'Ask us'}</td>; })}</tr>)}</tbody>
          </table></div>
          {d.history && d.history.changes > d.prices.length ? <p className="text-grey-text text-sm mt-3">In the last 90 days our {m.name} offers have ranged from {dollars(d.history.min_cents)} to {dollars(d.history.max_cents)}.</p> : null}
        </section>
      ) : <p className="rounded-lg border border-amber bg-amber/5 p-5 text-navy mb-10">We are not buying the {m.name} online right now. Use the form below and a person replies with an offer.</p>}

      {d.place ? (
        <section aria-labelledby="local" className="mb-12"><h2 id="local" className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-3">Selling from {d.place.name}</h2>
          <ul className="list-disc pl-6 text-grey-text space-y-2">
            {d.place.area && d.place.area !== d.place.name ? <li>{d.place.name} is in {d.place.area}, Ontario. We buy by mail from anywhere in the province.</li> : null}
            <li>Mail it in: we email a prepaid label. A parcel from {d.place.name} usually takes {d.place.days_min} to {d.place.days_max} business days{d.place.carrier_confirmed ? '' : ' (an estimate)'}.</li>
            {s.dropoff_enabled ? <li>Drop-off: {s.dropoff_area_text}.</li> : null}
            <li>Paid by {s.payout_methods_text}, {s.payout_time_text}.</li>
            <li><Link className="underline" href={`/sell-${m.type}/${d.place.slug}`}>Every {m.type_name} model we buy in {d.place.name}</Link>, with today&apos;s top prices.</li>
            {d.place.sellers_paid && d.place.sellers_paid >= 3 ? <li>We paid {d.place.sellers_paid} sellers from {d.place.name} in the last 12 months.</li> : null}
          </ul></section>
      ) : null}

      <aside aria-labelledby="quote" className="mb-12 max-w-[720px]"><h2 id="quote" className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-4">Get your {m.name} quote</h2>
        <Estimator cat={cat} dropoff={s.dropoff_enabled} phoneBox={s.phone_box_on} preset={{ type: m.type, model: m.slug }} /></aside>

      <section aria-labelledby="faq" className="mb-12 max-w-[760px]"><h2 id="faq" className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-4">{m.name} questions</h2>
        <dl className="space-y-4">{qa.map((q) => <div key={q.question}><dt className="font-semibold text-navy">{q.question}</dt><dd className="text-grey-text">{q.answer}</dd></div>)}</dl></section>

      {rv.rows.length ? <section aria-labelledby="reviews" className="mb-12 max-w-[760px]"><h2 id="reviews" className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-1">What sellers say</h2>
        <p className="text-sm text-grey-text mb-4">Written by people we paid, published as written. {rv.average !== null ? `${rv.average} out of 5 from ${rv.count} reviews.` : ''}</p>
        <ul className="space-y-4">{rv.rows.map((r) => <li key={r.name + r.date} className="rounded-xl border border-border bg-card p-4"><p className="text-amber" aria-label={`${r.rating} out of 5 stars`}>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</p>
          <p className="text-navy mt-1">{r.body}</p><p className="text-xs text-grey-text mt-2">{r.name}{r.province ? `, ${r.province}` : ''}{r.model ? `, sold a ${r.model}` : ''}</p></li>)}</ul></section> : null}

      <nav aria-labelledby="related" className="border-t border-border pt-8"><h2 id="related" className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-3">Related {m.type_name} offers</h2>
        <ul className="flex flex-wrap gap-3">{d.related.map((r) => <li key={r.slug}><Link className="inline-flex px-4 py-2 rounded-full border border-border text-navy text-sm hover:border-amber" href={`/worth/${r.slug}`}>What is my {r.name} worth?</Link></li>)}
          {!a.place && !a.storage && d.top_price_cents ? <><li><Link className="inline-flex px-4 py-2 rounded-full border border-border text-navy text-sm hover:border-amber" href={`/compare/sell-vs-trade-in/${m.slug}`}>{m.name}: sell or trade it in?</Link></li>
            <li><Link className="inline-flex px-4 py-2 rounded-full border border-border text-navy text-sm hover:border-amber" href={`/compare/sell-vs-private-sale/${m.slug}`}>{m.name}: sell to us or sell it yourself?</Link></li></> : null}
          {a.place || a.storage ? <li><Link className="inline-flex px-4 py-2 rounded-full border border-border text-navy text-sm hover:border-amber" href={`/worth/${m.slug}`}>{m.name} price table</Link></li> : null}
          {d.places.map((p) => <li key={p.slug}><Link className="inline-flex px-4 py-2 rounded-full border border-border text-navy text-sm hover:border-amber" href={`/sell/${m.slug}/${p.slug}`}>Sell my {m.name} in {p.name}</Link></li>)}</ul></nav>

      <JsonLd trail={trail} path={path} nodes={[
        d.top_price_cents ? product(SITE, { name: `Used ${m.name}`, path, brand: m.brand ?? undefined, description: w.description, priceCents: w.one?.price_cents ?? d.top_price_cents, currency: 'CAD', inStock: true, rating: rv.average !== null ? { average: rv.average, count: rv.count } : undefined }) : null,
        dataFaqs.length >= 3 ? faqLd(qa) : null]} />
    </Page>
  );
}
