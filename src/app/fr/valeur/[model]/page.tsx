import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { JsonLd, Page } from '@/components/Chrome';
import { seoPage } from '@/features/seo/data';
import { FR, FR_COND, frDate, frMoney } from '@/features/i18n/fr';
import { pageMeta } from '@almash/kit/seo';
import { ORIGIN, SITE } from '@/lib/site-seo';
import { rpc } from '@/server/db';
import { siteFacts } from '@/server/site';

export const dynamic = 'force-dynamic';
type P = { params: Promise<{ model: string }> };
// The French "what is it worth" page: the same price table and quality gate as /worth/<model>, with hreflang both ways.
async function load(slug: string) {
  const [d, s] = await Promise.all([seoPage('worth', slug, null), siteFacts()]);
  if (!s.lang_fr_on || d.status !== 'ok' || !d.model) notFound();
  return d;
}
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { model } = await params; const d = await load(model); const name = d.model!.name;
  const long = `Valeur d'un ${name} usagé | BuyBack Program`, title = long.length <= 60 ? long : `Valeur d'un ${name} usagé`.slice(0, 60);
  const description = (d.top_price_cents ? `Notre offre actuelle pour un ${name} usagé va de ${frMoney(d.low_price_cents)} à ${frMoney(d.top_price_cents)} selon le stockage et l'état. Étiquette prépayée gratuite.` : `Envoyez-nous les détails de votre ${name} et une personne vous répond avec une offre.`).slice(0, 160);
  const url = `${ORIGIN}/fr/valeur/${d.model!.slug}`, en = `${ORIGIN}/worth/${d.model!.slug}`;
  const base = pageMeta(SITE, { title, rawTitle: true, description, path: `/fr/valeur/${d.model!.slug}`, noindex: !d.index }) as Metadata;
  return { ...base, alternates: d.index ? { canonical: url, languages: { 'fr-CA': url, 'en-CA': en, 'x-default': en } } : undefined, openGraph: { ...base.openGraph, locale: 'fr_CA' } };
}
export default async function Valeur({ params }: P) {
  const { model } = await params; const d = await load(model); const m = d.model!;
  const intro = await rpc<string | null>('fr_intro', { p_slug: m.slug }).catch(() => null);
  const trail = [['Accueil', '/fr'], [`Valeur d'un ${m.name}`]] as const;
  const conds = [...new Set(d.prices.map((p) => p.condition))];
  const storages = [...new Set(d.prices.map((p) => p.storage))];
  return (
    <div lang="fr-CA">
      <Page offers="fr" title={`Combien vaut mon ${m.name}?`} lead={d.top_price_cents ? `Notre offre actuelle: de ${frMoney(d.low_price_cents)} à ${frMoney(d.top_price_cents)} selon le stockage et l'état.` : FR.noPrice} trail={trail}>
        {intro ? <p className="text-grey-text text-lg mb-6 max-w-[47.5rem]">{intro}</p> : null}
        {d.prices.length ? <div className="overflow-x-auto mb-6" tabIndex={0} role="region" aria-label={`Prix pour un ${m.name}`}><table className="w-full text-[.8125rem] sm:text-sm border border-border"><caption className="text-left font-semibold text-navy mb-2">Prix pour un {m.name}, fixés le {frDate(d.updated_on)}</caption>
          <thead><tr><th scope="col" className="text-left p-1.5 sm:p-2">Stockage</th>{conds.map((c) => <th key={c} scope="col" className="text-right p-1.5 sm:p-2">{FR_COND[c] ?? c}</th>)}</tr></thead>
          <tbody>{storages.map((st) => <tr key={st} className="border-t border-border"><th scope="row" className="text-left p-1.5 sm:p-2">{st}</th>{conds.map((c) => { const p = d.prices.find((x) => x.storage === st && x.condition === c); return <td key={c} className="text-right p-1.5 sm:p-2 whitespace-nowrap">{p ? frMoney(p.price_cents) : 'Écrivez-nous'}</td>; })}</tr>)}</tbody></table></div> : null}
        <p className="text-grey-text mb-4">{FR.noteEnglish}</p>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-3"><Link data-bm="primary" className="inline-block bg-amber text-navy font-semibold px-5 py-2.5 rounded-md btn--sm" href={`/worth/${m.slug}`} hrefLang="en-CA">{FR.ctaQuote}</Link><Link className="underline text-navy" href="/fr">Tous les appareils</Link></p>
      </Page>
      <JsonLd trail={trail} path={`/fr/valeur/${m.slug}`} />
    </div>
  );
}
