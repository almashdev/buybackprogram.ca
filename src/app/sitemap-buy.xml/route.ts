import { indexResponse, sitemapLane } from '@almash/kit/seo';
import { ORIGIN } from '@/lib/site-seo';
import { guarded, named } from '@/lib/sitemap-guard';
import { buySitemap } from '@/server/buy';

// REQ-082, almash REQ-134: the index of the buyers' sitemaps, kept apart from the main sitemaps: the hub, the shop and its devices,
// then every model, grade and place.
export const dynamic = 'force-dynamic';
export const GET = () => guarded(() => sitemapLane(async () => indexResponse(ORIGIN, await named('catalogue', buySitemap()), 1, { dir: '/buy-sitemaps', first: ['/buy-sitemaps/base.xml'] })), '/sitemap-buy.xml');
