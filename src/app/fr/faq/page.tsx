import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { faq as faqLd, pageMeta } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { FR, FR_FAQ } from '@/features/i18n/fr';
import { ORIGIN, SITE } from '@/lib/site-seo';
import { siteFacts } from '@/server/site';

export const dynamic = 'force-dynamic';
const base = pageMeta(SITE, { title: 'Questions sur la vente de votre appareil | BuyBack Program', rawTitle: true, path: '/fr/faq',
  description: 'Offres, inspection et paiement quand vous vendez un téléphone, une tablette ou un portable usagé à BuyBack Program, et ce que nous achetons dans tous les états.' }) as Metadata;
export const metadata: Metadata = { ...base, alternates: { canonical: `${ORIGIN}/fr/faq`, languages: { 'fr-CA': `${ORIGIN}/fr/faq`, 'en-CA': `${ORIGIN}/faq`, 'x-default': `${ORIGIN}/faq` } }, openGraph: { ...base.openGraph, locale: 'fr_CA' } };

// REQ-068: the French pair of /faq, with hreflang both ways.
export default async function FaqFr() {
  const s = await siteFacts();
  if (!s.lang_fr_on) notFound();
  const trail = [['Accueil', '/fr'], ['Questions']] as const;
  return (
    <div lang="fr-CA">
      <Page offers="fr" title="Questions et réponses" lead="Offres, inspection, paiement et ce que nous achetons, en mots simples." trail={trail}>
        <div className="max-w-[47.5rem] divide-y divide-border bg-card rounded-2xl border border-border px-6">
          {FR_FAQ.map((f) => (<section key={f.question} className="py-5"><h2 className="font-semibold text-navy text-lg">{f.question}</h2><p className="text-grey-text mt-2">{f.answer}</p></section>))}
        </div>
        <p className="mt-8 text-grey-text">{FR.noteEnglish} <Link className="underline text-navy" href="/fr">Voir les appareils que nous achetons</Link> <Link className="underline text-navy ml-4" href="/faq" hrefLang="en-CA">English</Link></p>
      </Page>
      <JsonLd trail={trail} path="/fr/faq" nodes={[faqLd(FR_FAQ.map((f) => ({ question: f.question, answer: f.answer })))]} />
    </div>
  );
}
