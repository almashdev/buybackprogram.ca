import { urlset } from '@almash/kit/seo';
import { ORIGIN } from '@/lib/site-seo';
import { gridBases, modelsOf } from '@/server/grid';
import { CORE_FILE, coreCount, coreUrl, casePaths } from '@/lib/seo/grid';
import { placeIndex } from '@/lib/seo/world';
import { guarded, named } from '@/lib/sitemap-guard';

// almash REQ-071: one file of the grid, decoded from its number (place-major, 50,000 addresses a file).
export const dynamic = 'force-dynamic';
const EPOCH = '2026-12-05';
export const GET = (_req: Request, { params }: { params: Promise<{ file: string }> }) => guarded(async () => {
  const name = (await params).file; const headers = { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' };
  const bases = await named('seo_sitemap', gridBases());
  if (name === 'hubs.xml') return new Response(urlset(ORIGIN, placeIndex().core.map((p) => ({ path: `/in/${p.slug}`, lastmod: EPOCH }))), { headers });
  if (name === 'uses.xml') return new Response(urlset(ORIGIN, casePaths(modelsOf(bases)).map((path) => ({ path, lastmod: EPOCH }))), { headers });
  const m = /^core-(\d{1,6})\.xml$/.exec(name); const n = m ? Number(m[1]) : 0;
  if (!n || (n - 1) * CORE_FILE >= coreCount(bases)) return new Response('Not found', { status: 404 });
  const from = (n - 1) * CORE_FILE; const to = Math.min(from + CORE_FILE, coreCount(bases));
  return new Response(urlset(ORIGIN, Array.from({ length: to - from }, (_, i) => ({ path: coreUrl(bases, from + i), lastmod: EPOCH }))), { headers });
}, '/sitemaps');
