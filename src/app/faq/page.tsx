import Link from 'next/link';
import type { Metadata } from 'next';
import { faq as faqLd, pageMeta } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { faqPage } from '@/features/home/content';
import { ORIGIN, SITE } from '@/lib/site-seo';
import { siteFacts } from '@/server/site';

export const dynamic = 'force-dynamic';
const base = pageMeta(SITE, { title: 'Questions About Selling Your Device | BuyBack Program', rawTitle: true, path: '/faq',
  description: 'How quotes, offers, inspection and payment work when you sell a used phone, tablet or laptop to BuyBack Program, and what we buy in any condition.' }) as Metadata;
export const metadata: Metadata = { ...base, alternates: { canonical: `${ORIGIN}/faq`, languages: { 'en-CA': `${ORIGIN}/faq`, 'fr-CA': `${ORIGIN}/fr/faq`, 'x-default': `${ORIGIN}/faq` } } };

export default async function Faq() {
  const s = await siteFacts();
  const qa = faqPage(s);
  const trail = [['Home', '/'], ['FAQ']] as const;
  return (
    <Page title="Questions and answers" lead="Quotes, offers, inspection, payment and what we buy, in plain words." trail={trail}>
      <div className="max-w-[47.5rem] divide-y divide-border bg-card rounded-2xl border border-border px-6">
        {qa.map((f) => (<section key={f.question} className="py-5"><h2 className="font-semibold text-navy text-lg">{f.question}</h2><p className="text-grey-text mt-2">{f.answer}</p></section>))}
      </div>
      <p className="mt-8 text-grey-text">Still unsure? <Link className="underline text-navy" href="/contact">Ask us</Link>, see <Link className="underline text-navy" href="/devices">the devices we buy</Link> or <Link className="underline text-navy" href="/#estimator">get a quote now</Link>.</p>
      <JsonLd trail={trail} path="/faq" nodes={[faqLd(qa)]} />
    </Page>
  );
}
