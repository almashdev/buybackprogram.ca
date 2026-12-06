import { robotsTxt } from '@almash/kit/seo';
import { ORIGIN, PRIVATE_PATHS } from '@/lib/site-seo';

export const dynamic = 'force-dynamic';
// Portals, sign-in, the API and query-string views are closed; staging is closed entirely.
export function GET() {
  const txt = robotsTxt({ origin: ORIGIN, sitemaps: ['/sitemap.xml', '/sitemap-grid.xml', '/sitemap-buy.xml'], privatePaths: [...PRIVATE_PATHS, '/sell/*?', '/worth/*?', '/business/*?'], closed: process.env.APP_ENV === 'staging' });
  return new Response(txt, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
