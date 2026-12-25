import 'server-only';
import { acceptedStep } from '@almash/kit/auth';
import { env } from '@/lib/env';
import { rpc } from '@/server/db';
import { allowed } from '@/server/forms';
import { MobileError, type Ctx, type Handler } from '../registry';
import { ELEVATE_SECONDS, signElevation } from './elevate-token';
import { MONEY_ACTIONS as ADMIN_MONEY, buildParams, readDo } from './admin-shape';
import { MONEY_ACTIONS as STAFF_MONEY, shapeAction } from './staff-ops-shape';

// Money out from the phone. A phone key is a bearer token, so it never moves money alone. The person first passes Face ID or a
// fingerprint on the phone (the app's own gate), then types the current code of their authenticator here. This route checks the
// code against the secret that person set up on the website (My account; db 0079 and 0111, one use per code, every try in the audit log) and returns a token for
// five minutes, bound to this phone key and person. The money routes below need that token; the database then applies the same
// rules as the website (role, the Finance limit, a second person above it).
const OFF = 'Sending money from the app is not switched on. Use the website.';
const NO_SECOND_STEP = 'Set up your money codes first. On the website, open Help, My account, Money codes.';
const who = (c: Ctx) => c.staff!;

export const elevateHandlers: Handler[] = [
  { method: 'POST', pattern: '/staff/elevate', auth: 'staff', perMinute: 5, write: true, run: async (c) => {
    const s = who(c);
    if (env.mobileElevateSecret.length < 32) throw new MobileError(OFF, 'refused', 503);
    if (!(await allowed(`m:elevate:${s.staff_id}`, null, 10, '15 minutes'))) throw new MobileError('Too many tries. Wait 15 minutes.', 'rate', 429);
    const code = String((c.body as { code?: unknown } | null)?.code ?? '').replace(/\s/g, '');
    const t = await rpc<{ secret: string; last_step: number } | null>('money_totp_get', { p_staff: s.staff_id });
    if (!t) throw new MobileError(NO_SECOND_STEP, 'refused', 422);
    const step = acceptedStep(t.secret, code);
    const ok = await rpc<boolean>('money_totp_used', { p_staff: s.staff_id, p_key: s.key_id, p_step: step ?? 0, p_ok: step !== null });
    if (!ok) throw new MobileError(step === null ? 'That code did not match. Check the 6-digit code.' : 'That code was already used. Wait for the next one.', 'refused', 422);
    const token = signElevation(s.key_id, s.staff_id, env.mobileElevateSecret);
    if (!token) throw new MobileError(OFF, 'refused', 503);
    return { token, expires_in: ELEVATE_SECONDS };
  } },
  // The three Finance payout actions: the same staff_do calls the website's Payouts forms make.
  { method: 'POST', pattern: '/staff/ops/money/do', auth: 'staff', perMinute: 20, write: true, elevate: true, run: async (c) => {
    const b = (c.body && typeof c.body === 'object' ? c.body : {}) as { name?: unknown; values?: unknown };
    const name = typeof b.name === 'string' ? b.name : '';
    const r = shapeAction(name, b.values, STAFF_MONEY);
    if (!r.ok) throw new MobileError(r.message, 'bad_request', 400);
    return c.asStaff('staff_do', name, r.params);
  } },
  // Partner pay and campaign send (Admin): the same admin_do calls the website's Growth page makes.
  { method: 'POST', pattern: '/admin/money/do', auth: 'staff', perMinute: 20, write: true, elevate: true, run: async (c) => {
    const r = readDo(c.body, true);
    if (!r.ok) throw new MobileError(r.message, 'bad_request', 400);
    const def = ADMIN_MONEY[r.key]!;
    const p = buildParams(def, r.values);
    if (!p.ok) throw new MobileError(p.message, 'bad_request', 400);
    return c.asStaff(def.call, def.name, p.p);
  } }
];
