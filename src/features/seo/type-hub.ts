import type { Catalogue, CatalogueModel, SiteFacts } from '@/server/site';
import { an, faqAnswer, typeOne } from '../home/content.ts';
import { typeTitle } from '../models/groups.ts';
import { placeIndex } from '../../lib/seo/world.ts';

// The page of one device type with no place (/sell-iphone and the five others; REQ-012, docs/seo/keywords.md gap 1). Its data for
// the website (TypeHub.tsx) and the phone app (public-build-seo.ts): every figure is read from the price table, a model with no
// price today says "ask us". Pure (unit tested).
export const TYPE_IDS = ['iphone', 'ipad', 'macbook', 'samsung-galaxy', 'google-pixel', 'other-android'] as const;
/** What people type: "sell my Samsung Galaxy". */
const SHORT: Record<string, string> = { iphone: 'iPhone', ipad: 'iPad', macbook: 'MacBook', 'samsung-galaxy': 'Samsung Galaxy', 'google-pixel': 'Google Pixel', 'other-android': 'Android Phone' };
const LAPTOP_OR_TABLET = new Set(['ipad', 'macbook']);
const usd = (c: number) => `$${Math.round(c / 100).toLocaleString('en-CA')}`;

export interface TypeHub {
  id: string; one: string; plural: string; title: string; h1: string; lead: string; description: string; index: boolean;
  models: CatalogueModel[]; priced: Array<CatalogueModel & { top_cents: number }>; faq: Array<{ question: string; answer: string }>;
}
const pricedOf = (models: CatalogueModel[]) => models.filter((m): m is CatalogueModel & { top_cents: number } => !!m.top_cents && m.storages.length > 0).sort((a, b) => b.top_cents - a.top_cents);
/** The step above a model in a page's trail: its device type's page (/devices for a type with no page). */
export const typeCrumb = (m: { type: string }): readonly [string, string] => (m.type in SHORT ? [SHORT[m.type]!, `/sell-${m.type}`] : ['Devices we buy', '/devices']);
/** The addresses that may be in search: a type needs three models with a price today, the gate every type page has (0043). */
export const typePaths = (cat: Catalogue): string[] => cat.types.filter((t) => t.id in SHORT && pricedOf(t.models).length >= 3).map((t) => `/sell-${t.id}`);

export function typeHub(cat: Catalogue, s: SiteFacts, id: string): TypeHub | null {
  const t = cat.types.find((x) => x.id === id), short = SHORT[id]; if (!t || !short) return null;
  const one = typeOne(id), plural = typeTitle(t.plural), priced = pricedOf(t.models), top = priced[0];
  const faq = [
    ...(top ? [{ question: `How much is my ${one} worth?`, answer: `It depends on the model, storage and condition. Our highest price today is ${usd(top.top_cents)}, for the ${top.name}.${priced.length >= 3 ? ` The ${priced[1]!.name} goes up to ${usd(priced[1]!.top_cents)} and the ${priced[2]!.name} up to ${usd(priced[2]!.top_cents)}.` : ''} Pick your model to see each price.` }] : []),
    { question: `Which ${t.plural} do you buy?`, answer: `Our list has ${t.models.length} models. ${priced.length === t.models.length ? 'Each one has an online price today.' : `${priced.length} of them ${priced.length === 1 ? 'has' : 'have'} an online price today. For the others, send us the details and a person replies with an offer.`}` },
    { question: `Do you buy a broken or cracked ${one}?`, answer: `Yes. ${an(one) === 'an' ? 'An' : 'A'} ${one} with a cracked screen, or one that does not fully work, is bought at the broken or cracked price. If the activation lock is still on, we cannot buy it.` },
    ...(LAPTOP_OR_TABLET.has(id) ? [{ question: `What should I do before I send my ${one}?`, answer: faqAnswer(s, 'accounts') }] : [{ question: `Do you buy a blacklisted or stolen ${one}?`, answer: faqAnswer(s, 'blacklist') }]),
    { question: `What should I put in the box with my ${one}?`, answer: faqAnswer(s, 'box') },
    { question: `When do I get paid for my ${one}?`, answer: faqAnswer(s, 'paid') }
  ];
  return { id, one, plural, title: `Sell My ${short} in Canada: Today's Prices`, h1: `Sell your ${one}`, index: priced.length >= 3, models: t.models, priced, faq,
    lead: `${top ? `Up to ${usd(top.top_cents)} today. ` : ''}Pick your model, mail it with a prepaid label and get paid ${s.payout_time_text}.`,
    description: `Sell your ${one} by mail from anywhere in Canada. ${top ? `Today we pay up to ${usd(top.top_cents)}, by model, storage and condition.` : 'Send us the model and a person replies with an offer.'} Free prepaid label.` };
}
/** The biggest Canadian cities with their page, opened at this type. */
export const hubCities = (id: string, n = 12): Array<{ href: string; label: string }> => placeIndex().core.filter((p) => p.kind === 'city').sort((a, b) => (b.population ?? 0) - (a.population ?? 0)).slice(0, n).map((p) => ({ href: `/in/${p.slug}#t-${id}`, label: p.name }));
