import 'server-only';
import { fileTotal } from '@almash/kit/seo';
import { publicRead, rpc } from './db';
import { basesOf, gridParts, type Lists } from '@/lib/seo/grid';
import { placeIndex } from '@/lib/seo/world';

/** The lists the grid is worked out from. A failed read keeps the last good copy; with none it throws, so a sitemap answers 503 and never a shorter list. */
export const gridLists = (): Promise<Lists> => publicRead('seo_lists', () => rpc<Lists>('seo_lists'));
/** The real numbers behind the grid. Every page is in the sitemaps, so `indexed` and `total` are the same (the apps already installed read both). */
export async function gridCounts() {
  const l = await gridLists(), parts = gridParts(l), total = parts.reduce((n, p) => n + p.count, 0);
  return { indexed: total, total, files: fileTotal(parts), bases: basesOf(l).length, places: placeIndex().all.length };
}
