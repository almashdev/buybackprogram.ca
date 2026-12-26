import 'server-only';
import { earnedPages } from '@almash/kit/seo';
import { industryPage, seoPage, typePage } from '@/features/seo/data';
import { parse as parseBuy, pathOf as buyPath } from '@/lib/seo/buy';
import { indexable, isVerb, parse, pathOf, sellTwin } from '@/lib/seo/grid';
import { placeBySlug, placeIndex } from '@/lib/seo/world';
import { rpc } from './db';
import { catalogue } from './site';

/** Pages people found in search (almash REQ-112, app.seo_earned): the gate that keeps weak pages out of search never hides them. */
export const earned = earnedPages({ load: () => rpc<string[]>('seo_earned_paths') });

const BUY = '/' + 'buy/';
/** The page still answers at this address by itself: none that is gone, moved or written another way. */
async function stands(path: string): Promise<boolean> {
  const [root = '', ...p] = path.slice(1).split('/');
  if (path.startsWith(BUY)) { const a = parseBuy(p); return !!a && buyPath(a) === path && (!a.place || !!placeBySlug(a.place)) && (await catalogue()).types.some((t) => t.models.some((m) => m.slug === a.model)); }
  if (root === 'in') return p.length === 1 && !!placeBySlug(p[0]!) && !placeIndex().coreSlugs.has(p[0]!);   // the others are in hubs.xml
  if (isVerb(root)) {
    const a = parse(root, p); if (!a || pathOf(a) !== path || (a.place && !placeBySlug(a.place))) return false;
    const d = await seoPage('worth', a.model, null, a.storage, a.condition);
    if (indexable(a, !!d.top_price_cents && d.index, a.place ? placeBySlug(a.place) : null)) return false;   // in a core file, or in uses.xml
    return d.status === 'ok' && !!d.model && (!a.storage || d.prices.some((x) => x.storage.toLowerCase() === a.storage && x.condition === a.condition));
  }
  if (root === 'worth' && (p.length === 1 || p.length === 3)) return (await seoPage('worth', p[0]!, null, p[1] ?? null, p[2] ?? null)).status === 'ok';
  if (root === 'sell' && p.length === 2) return !sellTwin(path) && (await seoPage('sell', p[0]!, p[1]!)).status === 'ok';
  if (root.startsWith('sell-') && p.length === 1) return (await typePage(root.slice(5), p[0]!)).status === 'ok';
  if (root === 'business' && p[0]?.startsWith('sell-') && (p.length === 2 || p.length === 3)) return (await industryPage(p[0].slice(5), p[1]!, p[2] ?? null)).status === 'ok';
  return root === 'business' && p.length === 1 && (await seoPage('business', null, p[0]!)).status === 'ok';   // every other page has no gate: the sitemap has it already
}
/** The found pages for the sitemap, the most found first. The buyers' pages have a sitemap of their own. */
export async function earnedUrls(tree: 'sell' | 'buy'): Promise<string[]> {
  const list = (await earned.list()).filter((p) => p.startsWith(BUY) === (tree === 'buy')).slice(0, 1000), out: string[] = [];
  for (let i = 0; i < list.length; i += 20) {   // twenty at a time: the database serves people too
    const part = list.slice(i, i + 20), ok = await Promise.all(part.map((p) => stands(p).catch(() => false)));
    out.push(...part.filter((_, n) => ok[n]));
  }
  return out;
}
