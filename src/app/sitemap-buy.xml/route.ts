import { sitemapIndex } from '@almash/kit/seo';
import { ORIGIN } from '@/lib/site-seo';
import { buyCombos, buyPlaces } from '@/server/buy';
import { coreFiles } from '@/lib/seo/buy';
import { guarded, named } from '@/lib/sitemap-guard';

// REQ-082: the index of the buyers' sitemaps, kept apart from the main sitemaps: the stocked pages, then the core files of 50,000 addresses.
export const dynamic = 'force-dynamic';
export const GET = () => guarded(async () => {
  const cs = await named('buy_sitemap', buyCombos());
  const files = [{ path: '/buy-sitemaps/base.xml' }, ...Array.from({ length: coreFiles(cs, buyPlaces()) }, (_, i) => ({ path: `/buy-sitemaps/core-${i + 1}.xml` }))];
  return new Response(sitemapIndex(ORIGIN, files), { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}, '/sitemap-buy.xml');
