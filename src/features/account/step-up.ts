import { applyCheck, moneyAllowed, standing, type CheckReply, type StaffSession } from '@almash/kit/sso';
import { LOCAL_ADMIN_ID } from '../../lib/local-admin.ts';

/** Where a person passes the second step again. The hub asks for it even when they are signed in, then sends them back to `next`. */
export const stepUpHref = (next: string): string => `/sso/start?fresh=1&next=${encodeURIComponent(next)}`;
export const STEP_UP_WORDS = { step_up: 'Confirm it is you first: press Confirm it is you, then try again.', hub_unavailable: 'The sign-in service does not answer right now. Try again in a few minutes.' } as const;
export type StepUp = 'ok' | keyof typeof STEP_UP_WORDS;

/** The kit's money rule for this session: a second step within the last 15 minutes, and the hub reachable. A session that is due
 *  for its five minute check asks the hub here (`check`: its answer, or null when it does not answer). */
export async function stepUpOf(s: StaffSession, check: (s: StaffSession) => Promise<CheckReply | null>, nowS = Math.floor(Date.now() / 1000)): Promise<StepUp> {
  if (s.staff_id === LOCAL_ADMIN_ID) return 'step_up'; // the local admin makes no keys and moves no money: that needs the hub
  let now: StaffSession = s, st = standing(s, false, nowS);
  if (st.state === 'check') {
    const reply = await check(s).catch(() => null);
    const next = reply ? applyCheck(s, reply, nowS) : null;
    if (reply && !next) return 'step_up';
    if (next) { now = next; st = { state: 'ok' }; } else st = standing(s, false, nowS, false);
  }
  if (st.state === 'ended') return 'step_up';
  const m = moneyAllowed(now, st, nowS);
  return m.allowed ? 'ok' : m.reason === 'hub_unavailable' ? 'hub_unavailable' : 'step_up';
}
