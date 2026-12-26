import { urlset } from '@almash/kit/seo';
import { ORIGIN } from '@/lib/site-seo';
import { buyCombos } from '@/server/buy';
import { comboPath } from '@/lib/seo/buy';
import { shopPath, shopRead } from '@/server/shop';
import { earnedUrls } from '@/server/earned';
import { guarded, named } from '@/lib/sitemap-guard';

// REQ-082: one file of the buyers' sitemap: base.xml (the hub, the shop, its devices, every stocked model and grade, and the pages people found in search).
export const dynamic = 'force-dynamic';
const EPOCH = '2026-12-06';
export const GET = (_req: Request, { params }: { params: Promise<{ file: string }> }) => guarded(async () => {
  const name = (await params).file; const headers = { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' };
  if (name !== 'base.xml') return new Response('Not found', { status: 404 });
  const [cs, found] = await Promise.all([named('buy_sitemap', buyCombos()), earnedUrls('buy').catch(() => [])]); const have = new Set(cs.map(comboPath));
  return new Response(urlset(ORIGIN, [{ path: '/buy', lastmod: EPOCH }, { path: '/shop' }, ...(await named('shop_list', shopRead())).map((i) => ({ path: shopPath(i.number), lastmod: i.updated_at.slice(0, 10) })), ...cs.map((c) => ({ path: comboPath(c), lastmod: EPOCH })), ...found.filter((p) => !have.has(p)).map((path) => ({ path }))]), { headers });
}, '/buy-sitemaps');
