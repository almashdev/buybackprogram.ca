import Link from 'next/link';
import type { Metadata } from 'next';
import { pageMeta } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { COMPANY } from '@/lib/company';
import { SITE } from '@/lib/site-seo';
import { siteFacts } from '@/server/site';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = pageMeta(SITE, { title: 'About BuyBack Program | Used Device Buyback in Canada', rawTitle: true, path: '/about',
  description: 'BuyBack Program buys used phones, tablets and laptops for a fair price, with instant quotes, a careful inspection, a data wipe and fast payment.' }) as Metadata;

export default async function About() {
  const s = await siteFacts();
  const trail = [['Home', '/'], ['About']] as const;
  const p = 'text-grey-text mb-4';
  const h = 'font-[var(--font-clash)] text-navy text-2xl font-semibold mt-10 mb-3';
  return (
    <Page title="About BuyBack Program" lead="We buy used phones, tablets and laptops for a fair price, so they get a second life instead of a drawer." trail={trail}>
      <div className="max-w-[47.5rem]">
        <h2 className={h}>What we do</h2>
        <p className={p}>BuyBack Program buys iPhones, Samsung Galaxy and Google Pixel phones, iPads and MacBooks, in any condition. You see a real quote in seconds from our price table, which we review every week against current resale values. Then you ship your device with a prepaid label{s.dropoff_enabled ? ' or drop it off' : ''}, we inspect it and you get paid by {s.payout_methods_text}, {s.payout_time_text}.</p>
        <h2 className={h}>Where we work</h2>
        <p className={p}>{s.site_area} gets local service. Anywhere else in Canada, you mail your device in with a prepaid label and follow every step online.</p>
        <h2 className={h}>How we treat your device and your data</h2>
        <p className={p}>Every device is checked by a person, and every device is wiped before it is resold. You get a bill of sale for every device you sell. If the condition differs from what you chose, we send a new offer before anything changes, and you can have the device back at no cost.</p>
        <h2 className={h}>For businesses</h2>
        <p className={p}>Offices, schools, clinics and retailers sell their old devices to us in bulk: one offer for the lot, collection arranged, one payment and one statement. See <Link className="underline text-navy" href="/business">selling for a business</Link>.</p>
        <h2 className={h}>Who we are</h2>
        <p className={p}>BuyBack Program is part of {COMPANY.name}, a {COMPANY.city} company. Questions? Read the <Link className="underline text-navy" href="/faq">FAQ</Link> or <Link className="underline text-navy" href="/contact">contact us</Link>.</p>
      </div>
      <JsonLd trail={trail} path="/about" />
    </Page>
  );
}
