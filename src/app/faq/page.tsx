import Link from 'next/link';
import type { Metadata } from 'next';
import { faq as faqLd, pageMeta } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { faqs } from '@/features/home/content';
import { ORIGIN, SITE } from '@/lib/site-seo';
import { siteFacts } from '@/server/site';

export const dynamic = 'force-dynamic';
const base = pageMeta(SITE, { title: 'Questions About Selling Your Device | BuyBack Program', rawTitle: true, path: '/faq',
  description: 'How quotes, offers, inspection and payment work when you sell a used phone, tablet or laptop to BuyBack Program, and what we buy in any condition.' }) as Metadata;
export const metadata: Metadata = { ...base, alternates: { canonical: `${ORIGIN}/faq`, languages: { 'en-CA': `${ORIGIN}/faq`, 'fr-CA': `${ORIGIN}/fr/faq`, 'x-default': `${ORIGIN}/faq` } } };

export default async function Faq() {
  const s = await siteFacts();
  const qa = [...faqs(s),
    { question: 'What if the device is not in the condition I chose?', answer: 'After inspection we confirm the final offer. If the condition differs from what you chose, we send a new offer first. You accept it, or we return the device at no cost to you.' },
    { question: 'Do I need to remove my accounts first?', answer: 'Yes. Turn off Find My (iPhone, iPad, Mac) or remove your Google account (Android), then factory reset. A device with an activation lock still on cannot be bought.' },
    { question: 'How long is my quote held?', answer: `Your quote is held for ${s.quote_valid_days} days from the moment you see it, so you have time to ship or drop the device off.` }];
  const trail = [['Home', '/'], ['FAQ']] as const;
  return (
    <Page title="Questions and answers" lead="Quotes, offers, inspection, payment and what we buy, in plain words." trail={trail}>
      <div className="max-w-[760px] divide-y divide-border bg-card rounded-2xl border border-border px-6">
        {qa.map((f) => (<section key={f.question} className="py-5"><h2 className="font-semibold text-navy text-lg">{f.question}</h2><p className="text-grey-text mt-2">{f.answer}</p></section>))}
      </div>
      <p className="mt-8 text-grey-text">Still unsure? <Link className="underline text-navy" href="/contact">Ask us</Link>, see <Link className="underline text-navy" href="/devices">the devices we buy</Link> or <Link className="underline text-navy" href="/#estimator">get a quote now</Link>.</p>
      <JsonLd trail={trail} path="/faq" nodes={[faqLd(qa)]} />
    </Page>
  );
}
