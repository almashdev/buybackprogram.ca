import 'server-only';
import { gatedPagesRead } from './pages';
import { catalogue } from './site';
import { addressable, coreCount, USE_CASES } from '@/lib/seo/grid';
import { placeIndex } from '@/lib/seo/world';

/** The priced base pages the grid builds on: /worth/<model> and /worth/<model>/<storage>/<condition>, from the same gate as the sitemap. */
export async function gridBases(): Promise<string[]> {
  const paths = await gatedPagesRead();
  return paths.map((p) => p.path).filter((p) => /^\/worth\/[a-z0-9-]+(\/[0-9]{1,4}(gb|tb)\/(like-new|good|fair|broken))?$/.test(p)).sort();
}
export const modelsOf = (bases: readonly string[]): string[] => [...new Set(bases.map((b) => b.split('/')[2]!))];

/** Every base page the price table could hold: each model, and each model with each storage and condition. For the address count only. */
export async function catalogueBases(): Promise<string[]> {
  const cat = await catalogue();
  return cat.types.flatMap((t) => t.models.flatMap((m) => [`/worth/${m.slug}`, ...m.storages.flatMap((s) => cat.conditions.map((c) => `/worth/${m.slug}/${s.toLowerCase()}/${c.id}`))]));
}
/** The real numbers behind the grid: what may be indexed, and what the grammar can serve. */
export async function gridCounts() {
  const [bases, all] = await Promise.all([gridBases(), catalogueBases()]);
  return { indexed: coreCount(bases) + modelsOf(bases).length * USE_CASES.length + placeIndex().core.length, ...addressable(all) };
}
