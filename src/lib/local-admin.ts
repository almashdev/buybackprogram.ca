import { standing, type StaffSession } from '@almash/kit/sso';

/** The one local admin of the break-glass sign-in (app.local_admin_used, 0012). The hub does not know this person. */
export const LOCAL_ADMIN_ID = '00000000-0000-4000-8000-00000000b6b6';

/** A break-glass session: the hub is never asked (it would answer "not active" and end it). It works for 30 minutes, the
 *  time any session works without the hub, and ends at once when BREAK_GLASS is switched off. Null: a session of the hub. */
export function localSession(s: StaffSession, on: boolean, nowS = Math.floor(Date.now() / 1000)): 'keep' | 'end' | null {
  if (s.staff_id !== LOCAL_ADMIN_ID) return null;
  return on && standing(s, false, nowS, false).state !== 'ended' ? 'keep' : 'end';
}
