import type { Catalogue } from '@/server/site';
import { frMoney } from '../i18n/fr.ts';

// The model lists of /devices, /compare and /fr as plain data, so the filter runs in the browser and every link is in the page the server sends.
export interface ModelCard { name: string; note?: string; href?: string; links?: Array<{ href: string; label: string }> }
export interface ModelGroup { id: string; title: string; models: ModelCard[] }

/** Lower case, no accents or punctuation, "+" as plus, a letter and number kept together ("S24+" and "s24 plus" match). */
export const plain = (s: string): string => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\+/g, ' plus ').replace(/["”]/g, ' inch ').replace(/[^a-z0-9.]+/g, ' ').trim();
/** Every word typed is found in the model name (the start of a word, or the name with its spaces closed: "iphone15"). */
export function matches(name: string, typed: string): boolean {
  const n = plain(name), words = plain(typed).split(' ').filter(Boolean);
  return words.every((w) => ` ${n}`.includes(` ${w}`) || n.replace(/ /g, '').includes(w));
}
export const filterGroups = (groups: ModelGroup[], typed: string): ModelGroup[] => (plain(typed) ? groups.map((g) => ({ ...g, models: g.models.filter((m) => matches(m.name, typed)) })).filter((g) => g.models.length) : groups);

const money = (cents: number) => `$${Math.round(cents / 100).toLocaleString('en-CA')}`;
export const priceNote = (top: number | null | undefined): string => (top ? `up to ${money(top)}` : 'ask us');
/** "other Android phones" starts a heading as "Other Android phones"; "iPhones" keeps its small i. */
export const typeTitle = (plural: string): string => plural.replace(/^[a-z](?![A-Z])/, (c) => c.toUpperCase());
export const deviceGroups = (cat: Catalogue): ModelGroup[] => cat.types.map((t) => ({ id: t.id, title: typeTitle(t.plural), models: t.models.map((m) => ({ name: m.name, note: priceNote(m.top_cents), href: `/worth/${m.slug}` })) }));
/** Only models with a current price have a comparison page. */
export const compareGroups = (cat: Catalogue): ModelGroup[] => deviceGroups(cat).map((g, i) => ({ ...g, models: cat.types[i]!.models.filter((m) => m.storages.length).map((m) => ({ name: m.name, note: priceNote(m.top_cents),
  links: [{ href: `/compare/sell-vs-trade-in/${m.slug}`, label: 'Trade it in?' }, { href: `/compare/sell-vs-private-sale/${m.slug}`, label: 'Sell it yourself?' }] })) })).filter((g) => g.models.length);
/** The French list: the same prices, on the French value pages. */
const FR_TYPE: Record<string, string> = { 'samsung-galaxy': 'Téléphones Samsung Galaxy', 'google-pixel': 'Téléphones Google Pixel', 'other-android': 'Autres téléphones Android', iphone: 'iPhone', ipad: 'iPad', macbook: 'MacBook' };
export const frGroups = (cat: Catalogue): ModelGroup[] => deviceGroups(cat).map((g, i) => ({ ...g, title: FR_TYPE[g.id] ?? g.title, models: cat.types[i]!.models.map((m) => ({ name: m.name, note: m.top_cents ? `jusqu’à ${frMoney(m.top_cents)}` : 'écrivez-nous', href: `/fr/valeur/${m.slug}` })) }));
