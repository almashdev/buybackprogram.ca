import { fileResponse, sitemapLane } from '@almash/kit/seo';
import { ORIGIN } from '@/lib/site-seo';
import { guarded, named } from '@/lib/sitemap-guard';
import { gridLists } from '@/server/grid';
import { gridParts } from '@/lib/seo/grid';

// almash REQ-071, REQ-134: one file of the grid, worked out from its number (50,000 addresses a file).
export const dynamic = 'force-dynamic';
export const GET = (_req: Request, { params }: { params: Promise<{ file: string }> }) => guarded(() => sitemapLane(async () => fileResponse(ORIGIN, gridParts(await named('seo_lists', gridLists())), (await params).file)), '/sitemaps');
