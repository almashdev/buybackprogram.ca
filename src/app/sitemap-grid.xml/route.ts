import { indexResponse, sitemapLane } from '@almash/kit/seo';
import { ORIGIN } from '@/lib/site-seo';
import { guarded, named } from '@/lib/sitemap-guard';
import { gridLists } from '@/server/grid';
import { gridParts } from '@/lib/seo/grid';

// almash REQ-071, REQ-134: the index of the grid sitemaps, the strongest pages first. Every page of the grid is in one of its files.
export const dynamic = 'force-dynamic';
export const GET = () => guarded(() => sitemapLane(async () => indexResponse(ORIGIN, gridParts(await named('seo_lists', gridLists())))), '/sitemap-grid.xml');
