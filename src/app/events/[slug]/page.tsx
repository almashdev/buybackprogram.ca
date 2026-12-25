import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { pageMeta } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { SITE, ORIGIN } from '@/lib/site-seo';
import { publicRead, rpc } from '@/server/db';
import { longDate } from '@/server/site';

export const dynamic = 'force-dynamic';
type P = { params: Promise<{ slug: string }> };
interface Ev { slug: string; title: string; summary: string; body: string; starts_at: string; ends_at: string; place_name: string; address: string; town: string; over: boolean }
const load = async (slug: string) => { if (!/^[a-z0-9][a-z0-9-]{2,60}$/.test(slug)) notFound(); const e = await publicRead(`event:${slug}`, () => rpc<Ev | null>('event_public', { p_slug: slug })); if (!e) notFound(); return e; };
const time = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const e = await load((await params).slug);
  return pageMeta(SITE, { title: `${e.title}, ${e.town}`.slice(0, 60), description: e.summary.length >= 70 ? e.summary.slice(0, 160) : `${e.summary} ${longDate(e.starts_at)} at ${e.place_name}, ${e.town}.`.slice(0, 160), path: `/events/${e.slug}`, noindex: e.over }) as Metadata;
}
// One event: when and where, what to bring, and the Event structured data.
export default async function EventPage({ params }: P) {
  const e = await load((await params).slug);
  const trail = [['Home', '/'], ['Events', '/events'], [e.title]] as const;
  const ld = { '@type': 'Event', name: e.title, description: e.summary, startDate: e.starts_at, endDate: e.ends_at, eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: { '@type': 'Place', name: e.place_name, address: { '@type': 'PostalAddress', streetAddress: e.address, addressLocality: e.town, addressCountry: 'CA' } }, organizer: { '@type': 'Organization', name: 'BuyBack Program', url: ORIGIN }, url: `${ORIGIN}/events/${e.slug}` };
  return (
    <Page title={e.title} lead={e.summary} trail={trail}>
      <div className="max-w-[47.5rem]">
        {e.over ? <p className="text-grey-text mb-4">This event has ended. See <Link className="underline text-navy" href="/events">what is coming up</Link>, or get a quote online any day.</p> : null}
        <p className="text-navy font-semibold">{longDate(e.starts_at)}, {time(e.starts_at)} to {time(e.ends_at)}</p>
        <p className="text-grey-text mb-4">{e.place_name}, {e.address}, {e.town}</p>
        {e.body ? e.body.split(/\n{2,}/).map((para) => <p key={para.slice(0, 40)} className="text-grey-text mb-4">{para}</p>) : null}
        <p className="text-grey-text mb-4">Bring each device with its charger if you have it, signed out of iCloud or Google. We check it, wipe it and pay you by e-Transfer.</p>
        <p><Link data-bm="primary" className="inline-block bg-amber text-navy font-semibold px-5 py-2.5 rounded-md btn--sm" href="/#estimator">See what your device is worth</Link></p>
      </div>
      <JsonLd nodes={[ld]} trail={trail} path={`/events/${e.slug}`} />
    </Page>
  );
}
