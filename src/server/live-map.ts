import 'server-only';
import { cookies } from 'next/headers';
import { createLiveMapRoute } from '@almash/kit/live-map/server';
import { cookieName, open } from '@almash/kit/sso';
import type { AppFunction } from '@/lib/db/types';
import { env, SLUG } from '@/lib/env';
import { rpc } from './db';
import { getStaff } from './staff';

// The Live map's read (REQ-112): the page's first paint, the staff route and the hub's signed route share one answer for 20 seconds.
// Sales and Admin open it; app.live_map checks the person again.
export const mapRpc = <T>(fn: string, args: Record<string, unknown>): Promise<T> => rpc<T>(fn as AppFunction, args);
export const liveMap = createLiveMapRoute({
  rpc: mapRpc, roles: ['sales'],
  staff: async () => { const s = await getStaff(); return s && !s.suspended ? { id: s.id, aal: s.aal, role: s.role } : null; }
});
/** A signed-in member of staff on the public site is not a visitor. The cookie's own seal is enough here: nothing is shown. */
export async function isStaffBrowser(): Promise<boolean> {
  const raw = (await cookies()).get(cookieName(SLUG))?.value;
  return !!raw && !!env.sessionSecret && !!(await open(raw, env.sessionSecret).catch(() => null));
}
