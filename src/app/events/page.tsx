import Link from 'next/link';
import type { Metadata } from 'next';
import { pageMeta } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { SITE } from '@/lib/site-seo';
import { eventsList } from '@/server/events';
import { longDate } from '@/server/site';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = pageMeta(SITE, { title: 'Trade-in Days and Buyback Events | BuyBack Program', rawTitle: true, path: '/events',
  description: 'Bring your used phones, tablets and laptops to a BuyBack Program trade-in day: a person checks them, wipes them and pays you.' }) as Metadata;

// Published events that have not ended. Between events the page says so and points to the quote.
export default async function Events() {
  const rows = await eventsList();
  const trail = [['Home', '/'], ['Events']] as const;
  return (
    <Page title="Trade-in days and events" lead="Meet us in person: bring your devices, get them checked and wiped, and get paid." trail={trail}>
      {rows.length ? <ul className="grid gap-4 max-w-[47.5rem]">{rows.map((e) => <li key={e.slug} className="bg-card border border-border rounded-lg p-5">
        <h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold"><Link className="underline" href={`/events/${e.slug}`}>{e.title}</Link></h2>
        <p className="text-grey-text text-sm mt-1">{longDate(e.starts_at)}, {e.place_name}, {e.town}</p><p className="text-grey-text mt-2">{e.summary}</p></li>)}</ul>
        : <p className="text-grey-text max-w-[47.5rem]">No event is planned right now. You can sell any day: <Link className="underline text-navy" href="/#estimator">get a quote in seconds</Link> and ship your device with a free prepaid label.</p>}
      <JsonLd trail={trail} path="/events" />
    </Page>
  );
}
