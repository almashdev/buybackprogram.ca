import 'server-only';
import { catalogue } from './site';
import { shopRead } from './shop';
import { dataset } from '@almash/kit/place-data';
import { combos, localPlaces, type Combo } from '@/lib/seo/buy';

/** The stocked model and grade addresses of the buyers' sitemaps. shopRead throws on a failed read, so a sitemap answers 503 and never a shorter list. */
export async function buyCombos(): Promise<Combo[]> {
  const [cat, items] = await Promise.all([catalogue(), shopRead()]);
  return combos(new Map(cat.types.flatMap((t) => t.models.map((m) => [m.slug, m.name] as const))), items);
}

/** The core places with a local dataset (the census file of the kit); none until the ingest has run. */
export const buyPlaces = () => { const rows = dataset('census')?.rows ?? {}; return localPlaces((slug) => slug in rows); };
