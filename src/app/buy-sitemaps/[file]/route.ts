import { fileResponse, sitemapLane, SITEMAP_HEADERS, urlset } from '@almash/kit/seo';
import { ORIGIN } from '@/lib/site-seo';
import { buySitemap } from '@/server/buy';
import { shopPath, shopRead } from '@/server/shop';
import { guarded, named } from '@/lib/sitemap-guard';

// REQ-082, almash REQ-134: one file of the buyers' sitemaps: base.xml (the hub, the shop and its devices), or a file worked out from its number.
export const dynamic = 'force-dynamic';
export const GET = (_req: Request, { params }: { params: Promise<{ file: string }> }) => guarded(() => sitemapLane(async () => {
  const name = (await params).file;
  if (name !== 'base.xml') return fileResponse(ORIGIN, await named('catalogue', buySitemap()), name);
  const items = await named('shop_list', shopRead());
  return new Response(urlset(ORIGIN, [{ path: '/buy' }, { path: '/shop' }, ...items.map((i) => ({ path: shopPath(i.number), lastmod: i.updated_at.slice(0, 10) }))]), { headers: SITEMAP_HEADERS });
}), '/buy-sitemaps');
