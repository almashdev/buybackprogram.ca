import 'server-only';
import { catalogue, catalogueRead } from './site';
import { shopRead } from './shop';
import { buyParts, combos, type Combo } from '@/lib/seo/buy';

/** The models and grades in stock, for the hub of the phone app. shopRead throws on a failed read. */
export async function buyCombos(): Promise<Combo[]> {
  const [cat, items] = await Promise.all([catalogue(), shopRead()]);
  return combos(new Map(cat.types.flatMap((t) => t.models.map((m) => [m.slug, m.name] as const))), items);
}
/** Every buyers' page. A failed read with no last good copy throws, so a sitemap answers 503 and never a shorter list. */
export const buySitemap = async () => buyParts((await catalogueRead()).types.flatMap((t) => t.models.map((m) => m.slug)));
