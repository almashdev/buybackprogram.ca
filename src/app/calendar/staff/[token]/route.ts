import { ICS_HEADERS, staffFeed, type Feed } from '@/features/calendar/dropoff';
import { env } from '@/lib/env';
import { rpc } from '@/server/db';
import { allowed, clientKey } from '@/server/forms';

// The private calendar address of a staff member. The long token is the key: no sign-in, because a calendar app cannot do one. The
// database answers only while that person may see the drop-offs. robots.txt leaves /calendar open on purpose: Google Calendar obeys it and
// would refuse the address; the header keeps it out of search.
export const dynamic = 'force-dynamic';
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }): Promise<Response> {
  const token = (await ctx.params).token.replace(/\.ics$/, ''), no = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
  if (!(await allowed('staff_calendar', (await clientKey()).key, 600, '1 hour'))) return new Response('Too many requests', { status: 429, headers: { ...no, 'retry-after': '3600' } });
  const f = /^[0-9a-f]{64}$/.test(token) ? await rpc<Feed | null>('staff_calendar_read', { p_token: token }) : null;
  if (!f) return new Response('Not found', { status: 404, headers: no });
  return new Response(staffFeed(f, env.appUrl), { headers: { ...ICS_HEADERS, 'content-disposition': 'inline; filename="drop-offs.ics"' } });
}
