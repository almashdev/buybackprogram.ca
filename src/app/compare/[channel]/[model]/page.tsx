import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { faq as faqLd, pageMeta, placeTitle } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { an } from '@/features/home/content';
import { shortModel } from '@/lib/seo/grid';
import { SITE } from '@/lib/site-seo';
import { comparePage, type Compare } from '@/server/howto';
import { dollars, longDate } from '@/server/site';

// BB7: selling a model to us against a trade-in or a private sale. Our own figures only. The other way is named as
// people search for it, never a company, and nothing is said about what anyone else pays.
export const dynamic = 'force-dynamic';
type P = { params: Promise<{ channel: string; model: string }> };
const WAY = { 'trade-in': { short: 'a trade-in', title: 'trade it in' }, 'private-sale': { short: 'a private sale', title: 'sell it yourself' } } as const;
const channelOf = (c: string) => (c === 'sell-vs-trade-in' ? 'trade-in' : c === 'sell-vs-private-sale' ? 'private-sale' : null);
async function load(p: P): Promise<Compare> {
  const a = await p.params; const ch = channelOf(a.channel);
  const d = ch ? await comparePage(ch, a.model) : null;
  if (!d || d.status !== 'ok') notFound();
  return d;
}
export async function generateMetadata(p: P): Promise<Metadata> {
  const d = await load(p); const w = WAY[d.channel];
  const meta = pageMeta(SITE, { title: placeTitle([`${d.model.name}: Sell or ${w.title}?`, `${shortModel(d.model.name)}: Sell or ${w.title}?`], null, ''), path: `/compare/sell-vs-${d.channel}/${d.model.slug}`,
    description: `Selling your ${d.model.name} to us or ${w.short}: what we pay today${d.top_cents ? ` (up to ${dollars(d.top_cents)})` : ''}, how payment works, and what each way asks of you.`.slice(0, 160) }) as Metadata;
  return d.index ? meta : { ...meta, robots: { index: false, follow: true } };
}
export default async function ComparePage(p: P) {
  const d = await load(p); const w = WAY[d.channel]; const m = d.model;
  const path = `/compare/sell-vs-${d.channel}/${m.slug}`;
  const trail = [['Home', '/'], ['Devices we buy', '/devices'], [`${m.name}: sell or ${w.title}`]] as const;
  const rows: Array<[string, string, string]> = d.channel === 'trade-in' ? [
    ['What you get', d.top_cents ? `Money: ${dollars(d.low_cents)} to ${dollars(d.top_cents)} today, by storage and condition` : 'Money: ask us, a person replies with an offer', 'Usually store credit or a gift card'],
    ['When you can sell', 'Any time, with or without buying something new', 'Depends on the store or carrier: some ask you to buy something new'],
    ['Payment', `${d.payout_methods || 'Interac e-Transfer'}${d.payout_time ? `, ${d.payout_time}` : ''}`, 'Ask when the credit or gift card reaches you'],
    ['If the condition differs', `A revised offer you can accept, or the device back at no cost within ${d.return_days} days`, 'Ask before you hand it over'],
    ['Your data', 'We erase every device we buy', 'Ask how the device is erased']]
    : [
    ['Price', d.top_cents ? `${dollars(d.low_cents)} to ${dollars(d.top_cents)} today, held ${d.quote_valid_days} days once you get your quote` : `Ask us: a person replies with an offer, held ${d.quote_valid_days} days`, 'The price a buyer agrees to, which can be more than we pay'],
    ['Your time', 'A two-minute quote, then a prepaid label or a drop-off', 'Photos, a listing, questions, meeting strangers'],
    ['Payment risk', `We pay you by ${d.payout_methods || 'Interac e-Transfer'}${d.payout_time ? `, ${d.payout_time}` : ''}`, 'Fake payments and returns are your risk'],
    ['If something is wrong', `A revised offer, or the device back at no cost within ${d.return_days} days`, 'Disputes with the buyer are yours to settle'],
    ['Your data', 'We erase every device we buy', 'You erase it yourself before you hand it over']];
  const qa = [
    { question: `How much do you pay for ${an(m.name)} ${m.name}?`, answer: d.top_cents ? `Today we pay ${dollars(d.low_cents)} to ${dollars(d.top_cents)} for ${an(m.name)} ${m.name}, depending on storage and condition. This page lists every price.` : `We have no online price for ${an(m.name)} ${m.name} today. Send us the details and a person replies with an offer.` },
    { question: 'How long is your price held?', answer: `Your quote holds the price for ${d.quote_valid_days} days. We confirm it when we inspect the device.` },
    { question: 'What if my device is in worse condition than I said?', answer: `You get a revised offer. Accept it, or decline and we send the device back at no cost within ${d.return_days} days.` }];
  return (
    <Page title={`${m.name}: sell it to us or ${w.title}?`} lead={`What we pay today and what each way asks of you. Prices checked ${d.updated_on ? longDate(d.updated_on) : 'today'}.`} trail={trail}>
      <div className="max-w-[56.25rem] space-y-10">
        <section aria-labelledby="cmp"><h2 id="cmp" className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-4">Side by side</h2>
          <div className="overflow-x-auto"><table className="w-full text-sm border border-border rounded-lg"><caption className="sr-only">Selling to us compared with {w.short}</caption>
            <thead className="bg-secondary"><tr><td className="p-3" /><th scope="col" className="text-left p-3 text-navy">Selling to BuyBack Program</th><th scope="col" className="text-left p-3 text-navy">{w.short.charAt(0).toUpperCase() + w.short.slice(1)}</th></tr></thead>
            <tbody>{rows.map(([k, us, them]) => <tr key={k} className="border-t border-border"><th scope="row" className="text-left p-3 text-navy font-semibold align-top">{k}</th><td className="p-3 align-top">{us}</td><td className="p-3 align-top text-grey-text">{them}</td></tr>)}</tbody></table></div>
          <p className="text-xs text-grey-text mt-2">BuyBack Program is not affiliated with any store, carrier or marketplace. We only state our own prices and terms.</p></section>
        {d.prices.length ? <section aria-labelledby="prices"><h2 id="prices" className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-4">What we pay for {an(m.name)} {m.name} today</h2>
          <ul className="grid sm:grid-cols-2 gap-2 text-sm">{d.prices.map((x) => <li key={x.storage + x.condition} className="flex justify-between rounded-lg border border-border px-4 py-2"><span>{x.storage}, {x.label}</span><b className="text-navy">{dollars(x.price_cents)}</b></li>)}</ul>
          <p className="mt-4"><Link data-bm="primary" className="inline-block bg-amber text-navy font-semibold px-6 py-3 rounded-lg" href={`/worth/${m.slug}`}>Get my {m.name} quote</Link></p></section> : <p><Link data-bm="primary" className="inline-block bg-amber text-navy font-semibold px-6 py-3 rounded-lg" href={`/worth/${m.slug}`}>Ask for a {m.name} offer</Link></p>}
        <section aria-labelledby="faq"><h2 id="faq" className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-4">Questions</h2>
          <dl className="space-y-4">{qa.map((q) => <div key={q.question}><dt className="font-semibold text-navy">{q.question}</dt><dd className="text-grey-text">{q.answer}</dd></div>)}</dl></section>
        {d.related.length ? <nav aria-labelledby="rel"><h2 id="rel" className="font-semibold text-navy mb-2">Compare other models</h2><ul className="flex flex-wrap gap-2">{d.related.map((r) => <li key={r.slug}><Link className="inline-flex px-4 py-2 rounded-full border border-border text-sm text-navy hover:border-amber" href={`/compare/sell-vs-${d.channel}/${r.slug}`}>{r.name}: sell or {w.title}</Link></li>)}
          <li><Link className="inline-flex px-4 py-2 rounded-full border border-border text-sm text-navy hover:border-amber" href={`/compare/sell-vs-${d.channel === 'trade-in' ? 'private-sale' : 'trade-in'}/${m.slug}`}>{m.name}: sell or {WAY[d.channel === 'trade-in' ? 'private-sale' : 'trade-in'].title}</Link></li></ul></nav> : null}
      </div>
      <JsonLd trail={trail} path={path} nodes={[faqLd(qa)]} />
    </Page>
  );
}
