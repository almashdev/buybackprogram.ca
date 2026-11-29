import { urlset } from '@almash/kit/seo';
import { ORIGIN } from '@/lib/site-seo';
import { FIXED_PAGES, gatedPages } from '@/server/pages';
import { shopList, shopPath } from '@/server/shop';
import { eventsList } from '@/server/events';
import { siteFacts } from '@/server/site';
import { guarded } from '@/lib/sitemap-guard';

export const dynamic = 'force-dynamic';
// Fixed pages, the devices in the shop, then only the programmatic pages that pass the quality gate today (a real current price; place pages
// also need a local signal). Under 50,000 URLs at this stage, so one file.
export const GET = () => guarded(async () => {
  const [gated, shop, events, s] = await Promise.all([gatedPages(), shopList(), eventsList(), siteFacts()]);
  // French twins of the gated model value pages (same gate), and the events that have not ended
  const fr = s.lang_fr_on ? gated.filter((g) => /^\/worth\/[a-z0-9-]+$/.test(g.path)).map((g) => ({ path: g.path.replace('/worth/', '/fr/valeur/'), lastmod: g.lastmod })) : [];
  const fixed = FIXED_PAGES.filter((p) => p.path !== '/fr' || s.lang_fr_on);
  const xml = urlset(ORIGIN, [...fixed.map((p) => ({ path: p.path })), ...fr, ...events.map((e) => ({ path: `/events/${e.slug}`, lastmod: e.updated_at.slice(0, 10) })), ...shop.map((i) => ({ path: shopPath(i.number), lastmod: i.updated_at.slice(0, 10) })), ...gated.slice(0, 49_000).map((g) => ({ path: g.path, lastmod: g.lastmod }))]);
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}, '/sitemap.xml');
