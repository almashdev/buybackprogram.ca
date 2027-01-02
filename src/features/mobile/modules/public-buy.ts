import 'server-only';
import { catalogue, dollars } from '@/server/site';
import { shopList, shopNewsForm } from '@/server/shop';
import { NEWS_CONSENT, NEWS_LEAD, NEWS_TITLE } from '@/features/shop/news';
import { buyCombos } from '@/server/buy';
import { buyWords, parse as parseBuy, pathOf as buyPath, stockFor, stockImage, type Grade } from '@/lib/seo/buy';
import { env } from '@/lib/env';
import { buyBoard, checklist, grades, howItGoes } from '@/lib/seo/buy-blocks';
import { placeBySlug, placeIndex, served, type Place } from '@/lib/seo/world';
import type { Block, PageDoc } from '../doc';
import { vizAll, page, type PageAnswer } from './public-doc';

// The buyers' tree (/buy). Kept in its own file because the buyers' pages never name or link the selling side (REQ-082, src/lib/seo/buy.test.ts).
/** "Tell me about new devices" on a page of the shop, for its kind; nothing while the form is closed. */
export async function newsBlock(o: { kind?: string | null; type?: string } = {}): Promise<Block[]> {
  const f = await shopNewsForm(), start = o.kind ?? f.kinds.find((k) => k.type === o.type)?.code ?? null;
  return f.open ? [{ t: 'shop_news', title: NEWS_TITLE, text: NEWS_LEAD, kinds: f.kinds.map((k) => ({ code: k.code, label: k.label })), start, agree: NEWS_CONSENT }] : [];
}
// ---- /buy/<model>... -----------------------------------------------------------------------------------------------------
export async function buy(parts: string[]): Promise<PageAnswer | null> {
  const a = parseBuy(parts); if (!a) return null;
  const [cat, items] = await Promise.all([catalogue(), shopList()]);
  const models = new Map(cat.types.flatMap((t) => t.models.map((m) => [m.slug, m.name] as const)));
  const name = models.get(a.model); if (!name) return null;
  const place = a.place ? placeBySlug(a.place) : null; if (a.place && !place) return null;
  const stock = stockFor(name, items, a.grade, [...models.values()]), type = cat.types.find((t) => t.models.some((m) => m.slug === a.model))?.id;
  const gl = (id: string) => cat.conditions.find((c) => c.id === id)?.label ?? id;
  const g = a.grade ? gl(a.grade) : null; const ok = place ? served(place) : true;
  const { heading: title } = buyWords(name, g, place);
  const idx = placeIndex(); const near = place ? idx.nearby(place, 8) : [];
  const ref = (p: Place) => ({ slug: p.slug, name: p.name, lat: p.lat, lng: p.lng, kind: p.kind, parent: null });
  const { combos } = await import('@/lib/seo/buy');
  const others = combos(models, items).filter((c) => !c.grade && c.model !== a.model).map((c) => ({ href: `/buy/${c.model}${a.place ? `/in/${a.place}` : ''}`, label: models.get(c.model)! }));
  const board = buyBoard({ name, stock, gradeLabel: (id) => gl(id as Grade), conditions: cat.conditions, others }, place ? ref(place) : null, near.map(ref));
  const tail = [...(g ? [g] : []), ...(place ? [place.name] : [])];
  const lead = `${stock.length ? `${stock.length} in stock, from ${dollars(Math.min(...stock.map((i) => i.price_cents)))}. Each device is graded and tested before it is listed.` : 'We add devices as they pass inspection, each one graded and tested.'}${place && !ok ? ` Delivery to ${place.country} is coming soon.` : ''}`;
  return page(buyPath(a), title, lead, [['Home', '/'], ['Used devices', '/buy'], tail.length ? [name, `/buy/${a.model}`] : [name], ...tail.map((t) => [t] as const)], [
    ...(stock.length ? [{ t: 'cards', items: stock.slice(0, 12).map((i) => ({ title: i.title, text: `${i.storage ? `${i.storage}. ` : ''}${dollars(i.price_cents)}`, badge: gl(i.condition), to: `/shop/${i.number.toLowerCase()}`, image: stockImage(env.appUrl, [i]), alt: i.title })) } as Block]
      : [{ t: 'note', kind: 'warn', text: 'None in stock right now.' } as Block, { t: 'links', items: [{ label: 'See the shop', to: '/shop' }] } as Block]),
    ...vizAll(board.sections), ...(board.sources.length ? [{ t: 'p', text: `Sources: ${board.sources.map((x) => x.name).join('; ')}.` } as Block] : []),
    ...(ok ? await newsBlock({ type }) : []),
    ...(a.grade || a.place ? [{ t: 'h2', text: `More ${name}` } as Block, { t: 'links', items: [{ label: `All ${name}`, to: `/buy/${a.model}` }, ...near.map((q) => ({ label: `${name} in ${q.name}`, to: `/buy/${a.model}${a.grade ? `/${a.grade}` : ''}/in/${q.slug}` }))] } as Block] : [])]);
}


export async function buyHub(): Promise<PageDoc> {
  const [cat, combos, items] = await Promise.all([catalogue(), buyCombos(), shopList()]);
  const names = new Map(cat.types.flatMap((t) => t.models.map((m) => [m.slug, m.name] as const)));
  const cards = combos.filter((c) => !c.grade).map((c) => { const name = names.get(c.model) ?? c.model, of = stockFor(name, items, null, [...names.values()]); return { title: name, text: `${of.length} in stock, from ${dollars(Math.min(...of.map((i) => i.price_cents)))}`, to: `/buy/${c.model}`, image: stockImage(env.appUrl, of), alt: name }; });
  const more = [howItGoes(), checklist(), grades({ name: '', stock: [], gradeLabel: (id) => id, conditions: cat.conditions, others: [] })].filter((s) => s !== null);
  return page('/buy', 'Used phones, tablets and laptops in stock', 'Every device is graded and tested before it is listed.', [['Home', '/'], ['Used devices']], [
    ...(cards.length ? [{ t: 'cards', items: cards } as Block] : [{ t: 'p', text: 'Nothing is in stock right now. We add devices as they pass inspection.' } as Block, { t: 'links', items: [{ label: 'See the shop', to: '/shop' }] } as Block]), ...vizAll(more), ...await newsBlock()]);
}
