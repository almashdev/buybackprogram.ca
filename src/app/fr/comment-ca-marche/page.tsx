import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { JsonLd, Page } from '@/components/Chrome';
import { FR } from '@/features/i18n/fr';
import { pageMeta } from '@almash/kit/seo';
import { ORIGIN, SITE } from '@/lib/site-seo';
import { siteFacts } from '@/server/site';

export const dynamic = 'force-dynamic';
const base = pageMeta(SITE, { title: 'Comment vendre votre appareil | BuyBack Program', rawTitle: true, path: '/fr/comment-ca-marche',
  description: 'Les étapes pour vendre un téléphone, une tablette ou un portable usagé: offre instantanée, étiquette prépayée, inspection, offre finale et paiement.' }) as Metadata;
export const metadata: Metadata = { ...base, alternates: { canonical: `${ORIGIN}/fr/comment-ca-marche`, languages: { 'fr-CA': `${ORIGIN}/fr/comment-ca-marche`, 'en-CA': `${ORIGIN}/how-it-works`, 'x-default': `${ORIGIN}/how-it-works` } }, openGraph: { ...base.openGraph, locale: 'fr_CA' } };

// REQ-068: the French pair of /how-it-works, with hreflang both ways.
export default async function CommentCaMarche() {
  const s = await siteFacts();
  if (!s.lang_fr_on) notFound();
  const trail = [['Accueil', '/fr'], ['Comment ça marche']] as const;
  return (
    <div lang="fr-CA">
      <Page offers="fr" title="Comment vendre votre appareil" lead="Quatre étapes, d’une offre en quelques secondes jusqu’au paiement." trail={trail}>
        <ol className="space-y-5 max-w-[47.5rem]">{FR.steps.map(([t, d], i) => <li key={t} className="border border-border rounded-xl p-6 bg-card"><span className="text-amber-ink text-xs font-semibold uppercase tracking-wider">Étape {i + 1}</span><h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold mt-2 mb-2">{t}</h2><p className="text-grey-text">{d}</p></li>)}</ol>
        <p className="text-grey-text my-6">{FR.noteEnglish}</p>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-3"><Link data-bm="primary" className="inline-block bg-amber text-navy font-semibold px-5 py-2.5 rounded-md btn--sm" href="/#estimator">{FR.ctaQuote}</Link><Link className="underline text-navy" href="/how-it-works" hrefLang="en-CA">English</Link></p>
      </Page>
      <JsonLd trail={trail} path="/fr/comment-ca-marche" />
    </div>
  );
}
