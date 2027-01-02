import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { cookieName, open, type StaffSession } from '@almash/kit/sso';
import type { DoorCall } from '@almash/kit/db';
import { env, SLUG, type Role } from '@/lib/env';
import { localSession } from '@/lib/local-admin';
import { door, rpc } from './db';

export interface Staff { id: string; role: Role; sid: string; aal: 'aal2'; session: StaffSession; suspended: boolean }

/** The signed-in staff member, or null. A revoked session or a removed person is out on this very request. One call also
 *  marks them seen (the inactivity rule) and says whether they are suspended: then only /staff-restore opens. */
export const getStaff = cache(async (): Promise<Staff | null> => {
  if (!env.sessionSecret) return null;
  const raw = (await cookies()).get(cookieName(SLUG))?.value;
  const s = await open(raw, env.sessionSecret).catch(() => null);
  // a break-glass session ends here too, for routes the proxy does not guard (/api)
  if (!s || s.aal !== 'aal2' || localSession(s, env.breakGlass) === 'end') return null;
  const st = await rpc<{ ended: boolean; suspended: boolean }>('session_state', { p_sid: s.sid, p_staff: s.staff_id });
  if (st.ended) return null;
  return { id: s.staff_id, role: s.role as Role, sid: s.sid, aal: 'aal2', session: s, suspended: st.suspended };
});

export async function requireStaff(next = '/staff'): Promise<Staff> {
  const s = await getStaff();
  if (!s) redirect(`/sso/start?next=${encodeURIComponent(next)}`);
  if (s.suspended) redirect('/staff-restore');
  return s;
}
export async function requireAdmin(next = '/admin'): Promise<Staff> {
  const s = await requireStaff(next);
  if (s.role !== 'admin') redirect('/staff');
  return s;
}
/** A door call as the signed-in person. */
export async function ask<T = Record<string, unknown>>(call: DoorCall, name: string, params: Record<string, unknown> = {}): Promise<T> {
  const s = await requireStaff();
  return door<T>({ id: s.id, aal: s.aal }, call, name, params);
}
/** Leads, quotes, prices and visitors: Sales and Admin (the database enforces the same rule). */
export async function requireSales(next = '/staff'): Promise<Staff> {
  const s = await requireStaff(next);
  if (s.role !== 'admin' && s.role !== 'sales') redirect('/staff');
  return s;
}
