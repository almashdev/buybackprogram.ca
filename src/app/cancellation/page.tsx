import type { Metadata } from 'next';
import Link from 'next/link';
import { pageMeta } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { SITE } from '@/lib/site-seo';
import { siteFacts } from '@/server/site';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = pageMeta(SITE, { title: 'Cancel a Sale or Decline an Offer | BuyBack Program', rawTitle: true, path: '/cancellation',
  description: 'How to say no to a BuyBack Program quote or offer, and how a device comes back to you at no cost when you decline a final offer.' }) as Metadata;

// BuyBack takes no payment from the seller, so there is nothing to refund: the policy is about saying no at each step.
// Every statement here matches the terms of use and the sale flow (sale_decline, the final offer, the free return).
export default async function Cancellation() {
  const s = await siteFacts();
  const trail = [['Home', '/'], ['Cancel a sale']] as const;
  const p = 'text-grey-text mb-4';
  const h = 'font-[var(--font-clash)] text-navy text-2xl font-semibold mt-10 mb-3';
  return (
    <Page title="Cancel a sale or decline an offer" lead="You are never charged by BuyBack Program, and you can say no at every step." trail={trail}>
      <div className="max-w-[47.5rem]">
        <h2 className={h}>A quote</h2>
        <p className={p}>A quote from the estimator is not an offer and commits you to nothing. It is held for {s.quote_valid_days} days, then it ends by itself.</p>
        <h2 className={h}>An offer</h2>
        <p className={p}>You can decline an offer from its page before you accept it. Once you accept, press I changed my mind on your sale page, or tell us at {s.site_email ? <a className="underline" href={`mailto:${s.site_email}`}>{s.site_email}</a> : 'our contact page'} before you send the device, and the sale is cancelled.</p>
        <h2 className={h}>A final offer</h2>
        <p className={p}>If the inspected condition differs from your answers, we send a revised offer. You can accept it, or decline it and have the device returned to you at no cost.</p>
        <h2 className={h}>Getting your device back</h2>
        <p className={p}>A declined device is sent back to you with tracking, at our cost. The return steps and the days it takes are shown on your sale page.</p>
        <h2 className={h}>More</h2>
        <p className={p}>This page sums up the <Link className="underline" href="/terms">terms of use</Link>. If the two ever differ, the terms apply. Questions? <Link className="underline" href="/contact">Contact us</Link>.</p>
      </div>
      <JsonLd trail={trail} path="/cancellation" />
    </Page>
  );
}
