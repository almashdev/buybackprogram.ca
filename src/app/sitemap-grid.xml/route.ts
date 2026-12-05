import { sitemapIndex } from '@almash/kit/seo';
import { ORIGIN } from '@/lib/site-seo';
import { gridBases } from '@/server/grid';
import { coreFiles } from '@/lib/seo/grid';
import { guarded, named } from '@/lib/sitemap-guard';

// almash REQ-071: the index of the grid sitemaps: place hubs, use-case pages, then the core files of 50,000 addresses.
export const dynamic = 'force-dynamic';
export const GET = () => guarded(async () => {
  const bases = await named('seo_sitemap', gridBases());
  const files = [{ path: '/sitemaps/hubs.xml' }, { path: '/sitemaps/uses.xml' }, ...Array.from({ length: coreFiles(bases) }, (_, i) => ({ path: `/sitemaps/core-${i + 1}.xml` }))];
  return new Response(sitemapIndex(ORIGIN, files), { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}, '/sitemap-grid.xml');
