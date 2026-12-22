import 'server-only';
import { cookieName } from '@almash/kit/sso';
import { addressKey } from '@almash/kit/security';
import { createLensIngest, createLensStaff } from '@almash/kit/lens/server';
import { env, SLUG } from '@/lib/env';
import { clientIp } from '@/lib/request-safety';
import { LENS_SKIP } from '@/lib/lens-skip';
import { rpc } from './db';
import { getStaff } from './staff';

// Lens (REQ-112, kit 0.46.0): the recorder's route and the staff route. A signed-in person keeps clicks only, no page copy,
// never watched live: the seller session cookie and the hub SSO cookie. Admin and Sales only (the database checks the role
// and the second step again).
const SIGNED = [cookieName(SLUG), '__Host-bb_seller', 'bb_seller', `__Host-${SLUG}-investor`, `${SLUG}-investor`];
const signedIn = (req: Request) => (req.headers.get('cookie') ?? '').split(/;\s*/).some((c) => SIGNED.some((n) => c.startsWith(`${n}=`)));
const call = <T,>(fn: string, a: Record<string, unknown>) => rpc<T>(fn as never, a);
export const lensIngest = createLensIngest({
  rpc: call, signedIn, skip: LENS_SKIP, allowHeadless: env.appEnv !== 'production',
  visitor: async (req) => (await addressKey(clientIp((n) => req.headers.get(n), env.appEnv === 'production'), env.visitorSalt)) ?? null
});
export const lensStaff = createLensStaff({
  rpc: call,
  staff: async () => { const s = await getStaff(); return s && !s.suspended && (s.role === 'admin' || s.role === 'sales') ? { id: s.id, aal: s.aal } : null; },
  stale: lensIngest.stale
});
