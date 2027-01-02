import { buildIcs } from '@almash/kit/calendar';
import { ICS_HEADERS, inviteEvent, type Invite } from '@/features/calendar/dropoff';
import { env } from '@/lib/env';
import { rpc } from '@/server/db';

// "Add to my calendar" on a sale with a booked drop-off. It is outside /sale, which the phone app opens by itself.
export const dynamic = 'force-dynamic';
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }): Promise<Response> {
  const { token } = await ctx.params;
  const i = /^[0-9a-f]{32,80}$/.test(token) ? await rpc<Invite | null>('dropoff_calendar_sale', { p_token: token }) : null;
  if (!i) return new Response('No drop-off is booked for this sale.', { status: 404, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
  return new Response(buildIcs(inviteEvent(i, { origin: env.appUrl })), { headers: { ...ICS_HEADERS, 'content-disposition': `inline; filename="drop-off-${i.code}.ics"` } });
}
