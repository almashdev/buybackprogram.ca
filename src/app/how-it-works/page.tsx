import Link from 'next/link';
import type { Metadata } from 'next';
import { pageMeta } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { howItWorks } from '@/features/home/content';
import { ORIGIN, SITE } from '@/lib/site-seo';
import { siteFacts } from '@/server/site';

export const dynamic = 'force-dynamic';
const base = pageMeta(SITE, { title: 'How Selling Your Device Works | BuyBack Program', rawTitle: true, path: '/how-it-works',
  description: 'See every step of selling a used phone, tablet or laptop to BuyBack Program: instant quote, prepaid label, inspection, final offer and payment.' }) as Metadata;
export const metadata: Metadata = { ...base, alternates: { canonical: `${ORIGIN}/how-it-works`, languages: { 'en-CA': `${ORIGIN}/how-it-works`, 'fr-CA': `${ORIGIN}/fr/comment-ca-marche`, 'x-default': `${ORIGIN}/how-it-works` } } };

// REQ-068 (from CarmaCars how-it-works): the four steps in full, what happens after the device arrives, and where to go next.
export default async function HowItWorks() {
  const s = await siteFacts();
  const trail = [['Home', '/'], ['How it works']] as const;
  const link = 'underline text-navy';
  return (
    <Page title="How selling your device works" lead="Four steps, from a quote in seconds to money in your account." trail={trail}>
      <div className="max-w-[47.5rem]">
        <ol className="space-y-5">{howItWorks(s).map((st, i) => <li key={st.title} className="border border-border rounded-xl p-6 bg-card"><span className="text-amber-ink text-xs font-semibold uppercase tracking-wider">Step {i + 1}</span><h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold mt-2 mb-2">{st.title}</h2><p className="text-grey-text">{st.text}</p></li>)}</ol>
        <h2 className="font-[var(--font-clash)] text-navy text-2xl font-semibold mt-10 mb-3">What happens after we get your device</h2>
        <p className="text-grey-text mb-4">A person checks the device against the condition you chose and tests it, then we wipe it. If it matches, the offer stands. If it differs, we send a new offer before anything changes, and you can have the device back at no cost.</p>
        <h2 className="font-[var(--font-clash)] text-navy text-2xl font-semibold mt-10 mb-3">Selling many devices</h2>
        <p className="text-grey-text mb-4">Offices, schools and shops get one offer for the lot, collection and one payment with a statement. See <Link className={link} href="/business">selling for a business</Link>.</p>
        <p className="text-grey-text mb-4">Ready? <Link className={link} href="/">Get an instant quote</Link>, browse <Link className={link} href="/devices">the devices we buy</Link> or read the <Link className={link} href="/faq">questions and answers</Link>.</p>
      </div>
      <JsonLd trail={trail} path="/how-it-works" />
    </Page>
  );
}
