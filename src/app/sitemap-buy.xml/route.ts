import { sitemapIndex } from '@almash/kit/seo';
import { ORIGIN } from '@/lib/site-seo';
import { guarded } from '@/lib/sitemap-guard';

// REQ-082: the index of the buyers' sitemap, kept apart from the main sitemaps.
export const dynamic = 'force-dynamic';
export const GET = () => guarded(async () =>
  new Response(sitemapIndex(ORIGIN, [{ path: '/buy-sitemaps/base.xml' }]), { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } }), '/sitemap-buy.xml');
