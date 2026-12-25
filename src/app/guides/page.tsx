import Link from 'next/link';
import type { Metadata } from 'next';
import { pageMeta } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { SITE } from '@/lib/site-seo';
import { howtos } from '@/server/howto';

export const dynamic = 'force-dynamic';
export const metadata = pageMeta(SITE, { title: 'Guides: Get Your Device Ready to Sell', path: '/guides', description: 'Step by step: back up, sign out, turn off the lock, find the IMEI and reset your phone, tablet or laptop before you sell it.' }) as Metadata;
const trail = [['Home', '/'], ['Guides']] as const;
const FAMILY: Record<string, string> = { iphone: 'iPhone and iPad', ipad: 'iPad', mac: 'MacBook', android: 'Android', any: 'Every device' };
export default async function Guides() {
  const g = await howtos();
  return (
    <Page title="Get your device ready to sell" lead="Short, tested steps. Most take less than fifteen minutes." trail={trail}>
      <ul className="grid sm:grid-cols-2 gap-4 max-w-[56.25rem]">{g.map((x) => <li key={x.slug}><Link href={`/guides/${x.slug}`} className="block h-full rounded-xl border border-border bg-card p-5 hover:border-amber">
        <span className="text-xs uppercase tracking-wider text-grey-text">{FAMILY[x.family] ?? x.family}, {x.minutes} minutes</span><span className="block font-semibold text-navy text-lg mt-1">{x.title}</span><span className="block text-sm text-grey-text mt-2">{x.summary}</span></Link></li>)}</ul>
      <p className="text-grey-text mt-8">Ready? <Link className="underline" href="/#estimator">Get your quote</Link> in a few seconds.</p>
      <JsonLd trail={trail} path="/guides" />
    </Page>
  );
}
