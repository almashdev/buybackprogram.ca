import { urlset } from '@almash/kit/seo';
import { ORIGIN } from '@/lib/site-seo';
import { FIXED_PAGES, gatedPages } from '@/server/pages';
import { shopList, shopPath } from '@/server/shop';

export const dynamic = 'force-dynamic';
// Fixed pages, the devices in the shop, then only the programmatic pages that pass the quality gate today (a real current price; place pages
// also need a local signal). Under 50,000 URLs at this stage, so one file.
export async function GET() {
  const [gated, shop] = await Promise.all([gatedPages(), shopList()]);
  const xml = urlset(ORIGIN, [...FIXED_PAGES.map((p) => ({ path: p.path })), ...shop.map((i) => ({ path: shopPath(i.number), lastmod: i.updated_at.slice(0, 10) })), ...gated.slice(0, 49_000).map((g) => ({ path: g.path, lastmod: g.lastmod }))]);
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
