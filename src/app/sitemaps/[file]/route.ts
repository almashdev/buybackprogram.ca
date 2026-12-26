import { urlset } from '@almash/kit/seo';
import { ORIGIN } from '@/lib/site-seo';
import { gridBases, modelsOf } from '@/server/grid';
import { casePaths } from '@/lib/seo/grid';
import { placeIndex } from '@/lib/seo/world';
import { guarded, named } from '@/lib/sitemap-guard';

// almash REQ-071, REQ-112: the place hubs and the use-case pages. The core-N files are gone: a model's page in one town repeated the next.
export const dynamic = 'force-dynamic';
const EPOCH = '2026-12-05';
export const GET = (_req: Request, { params }: { params: Promise<{ file: string }> }) => guarded(async () => {
  const name = (await params).file; const headers = { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' };
  if (name === 'hubs.xml') return new Response(urlset(ORIGIN, placeIndex().core.map((p) => ({ path: `/in/${p.slug}`, lastmod: EPOCH }))), { headers });
  if (name === 'uses.xml') return new Response(urlset(ORIGIN, casePaths(modelsOf(await named('seo_sitemap', gridBases()))).map((path) => ({ path, lastmod: EPOCH }))), { headers });
  return new Response('Not found', { status: 404 });
}, '/sitemaps');
