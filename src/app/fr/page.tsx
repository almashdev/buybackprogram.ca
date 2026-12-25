import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { JsonLd, Page } from '@/components/Chrome';
import { FR } from '@/features/i18n/fr';
import { pageMeta } from '@almash/kit/seo';
import { ORIGIN, SITE } from '@/lib/site-seo';
import { catalogue, siteFacts } from '@/server/site';
import { ModelFinder } from '@/features/models/ModelFinder';
import { frGroups } from '@/features/models/groups';

export const dynamic = 'force-dynamic';
const base = pageMeta(SITE, { title: 'Vendre un téléphone usagé au Canada | BuyBack Program', rawTitle: true, path: '/fr',
  description: 'Vendez votre iPhone, Samsung, Pixel, iPad ou MacBook usagé: une offre en quelques secondes, une étiquette prépayée gratuite et un paiement rapide.' }) as Metadata;
export const metadata: Metadata = { ...base, alternates: { canonical: `${ORIGIN}/fr`, languages: { 'fr-CA': `${ORIGIN}/fr`, 'en-CA': `${ORIGIN}/`, 'x-default': `${ORIGIN}/` } }, openGraph: { ...base.openGraph, locale: 'fr_CA' } };

// The French home: what we buy and how it works, linking every model's French value page.
export default async function Accueil() {
  const [s, cat] = await Promise.all([siteFacts(), catalogue()]);
  if (!s.lang_fr_on) notFound();
  const trail = [['Accueil', '/fr'], ['Vendre un appareil']] as const;
  return (
    <div lang="fr-CA">
      <Page offers="fr" title={FR.homeTitle} lead={FR.homeLead} trail={trail}>
        <h2 className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-4">Comment ça marche</h2>
        <ol className="grid md:grid-cols-2 gap-4 mb-10">{FR.steps.map(([t, d], i) => <li key={t} className="bg-card border border-border rounded-lg p-4"><p className="font-semibold text-navy">{i + 1}. {t}</p><p className="text-grey-text text-sm mt-1">{d}</p></li>)}</ol>
        <h2 className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-4">{FR.devicesTitle}</h2>
        <ModelFinder groups={frGroups(cat)} lang="fr" />
        <p className="mb-4 flex flex-wrap gap-x-6"><Link className="underline text-navy py-1" href="/fr/comment-ca-marche">Comment ça marche, étape par étape</Link><Link className="underline text-navy py-1" href="/fr/faq">Questions et réponses</Link></p>
        <p className="text-grey-text mb-4">{FR.noteEnglish}</p>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-3"><Link data-bm="primary" className="inline-block bg-amber text-navy font-semibold px-5 py-2.5 rounded-md btn--sm" href="/#estimator">{FR.ctaQuote}</Link><Link className="underline text-navy" href="/" hrefLang="en-CA">English</Link></p>
      </Page>
      <JsonLd trail={trail} path="/fr" />
    </div>
  );
}
