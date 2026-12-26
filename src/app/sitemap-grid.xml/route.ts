import { sitemapIndex } from '@almash/kit/seo';
import { ORIGIN } from '@/lib/site-seo';
import { guarded } from '@/lib/sitemap-guard';

// almash REQ-071, REQ-112: the index of the grid sitemaps: the place hubs and the use-case pages.
export const dynamic = 'force-dynamic';
export const GET = () => guarded(async () =>
  new Response(sitemapIndex(ORIGIN, [{ path: '/sitemaps/hubs.xml' }, { path: '/sitemaps/uses.xml' }]), { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } }), '/sitemap-grid.xml');
