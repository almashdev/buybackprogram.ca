import { urlset } from '@almash/kit/seo';
import { ORIGIN } from '@/lib/site-seo';
import { buyCombos, buyPlaces } from '@/server/buy';
import { CORE_FILE, comboPath, coreCount, coreUrl } from '@/lib/seo/buy';
import { shopPath, shopRead } from '@/server/shop';
import { earnedUrls } from '@/server/earned';
import { guarded, named } from '@/lib/sitemap-guard';

// REQ-082: one file of the buyers' sitemaps: base.xml (the hub, the shop, its devices and every stocked model and grade) or core-N.xml (place-major, 50,000 a file).
export const dynamic = 'force-dynamic';
const EPOCH = '2026-12-06';
export const GET = (_req: Request, { params }: { params: Promise<{ file: string }> }) => guarded(async () => {
  const name = (await params).file; const headers = { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' };
  const cs = await named('buy_sitemap', buyCombos()); const pl = buyPlaces();
  // a weak page people found in search stays in it (REQ-112): listed here, unless a file lists it already
  const have = new Set(cs.map(comboPath)), local = new Set(pl.map((p) => p.slug));
  const listed = (p: string) => { const a = p.split('/in/'); return have.has(a[0]!) && (a.length === 1 || local.has(a[1]!)); };
  const found = name === 'base.xml' ? (await earnedUrls('buy').catch(() => [])).filter((p) => !listed(p)) : [];
  if (name === 'base.xml') return new Response(urlset(ORIGIN, [{ path: '/buy', lastmod: EPOCH }, { path: '/shop' }, ...(await named('shop_list', shopRead())).map((i) => ({ path: shopPath(i.number), lastmod: i.updated_at.slice(0, 10) })), ...cs.map((c) => ({ path: comboPath(c), lastmod: EPOCH })), ...found.map((path) => ({ path }))]), { headers });
  const m = /^core-(\d{1,6})\.xml$/.exec(name); const n = m ? Number(m[1]) : 0;
  if (!n || (n - 1) * CORE_FILE >= coreCount(cs, pl)) return new Response('Not found', { status: 404 });
  const from = (n - 1) * CORE_FILE; const to = Math.min(from + CORE_FILE, coreCount(cs, pl));
  return new Response(urlset(ORIGIN, Array.from({ length: to - from }, (_, i) => ({ path: coreUrl(cs, pl, from + i), lastmod: EPOCH }))), { headers });
}, '/buy-sitemaps');
