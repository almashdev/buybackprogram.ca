'use server';
import { scryptSync, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { checkCode } from '@almash/kit/auth';
import { cookieName, newSession, seal, SESSION_LIFETIME_S } from '@almash/kit/sso';
import { env, SLUG } from '@/lib/env';
import { rpc } from './db';
import { allowed, clientKey } from './forms';

// Break-glass sign-in (hub unreachable): one local admin, password and authenticator code, off unless the deploy
// switch BREAK_GLASS=on is set and the account is enabled. Every try, good or bad, is in the audit log.
const check = (hash: string, password: string): boolean => {
  const [alg, salt, want] = hash.split('$');
  if (alg !== 'scrypt' || !salt || !want) return false;
  const got = scryptSync(password, Buffer.from(salt, 'base64url'), 64);
  const w = Buffer.from(want, 'base64url');
  return w.length === got.length && timingSafeEqual(w, got);
};
export async function breakGlass(_prev: { message: string }, f: FormData): Promise<{ message: string }> {
  const refuse = { message: 'That did not match. Check the password and the 6-digit code.' };
  if (!env.breakGlass || !env.sessionSecret) return { message: 'Local sign-in is switched off. Sign in through the hub.' };
  const who = await clientKey();
  if (!(await allowed('break_glass', who.key, 5, '15 minutes'))) return { message: 'Too many tries. Wait 15 minutes.' };
  const a = await rpc<{ enabled: boolean; password_hash: string | null; totp_secret: string | null }>('local_admin_read');
  const sid = crypto.randomUUID();
  const ok = a.enabled && !!a.password_hash && !!a.totp_secret && check(a.password_hash, String(f.get('password') ?? '')) && checkCode(a.totp_secret, String(f.get('code') ?? '').replace(/\s/g, ''));
  const id = await rpc<string | null>('local_admin_used', { p_ok: ok, p_sid: sid });
  if (!ok || !id) return refuse;
  const now = Math.floor(Date.now() / 1000);
  const value = await seal(newSession({ sid, sub: id, role: 'admin', functions: [], aal: 'aal2', sfa: now, mv: 0 }), env.sessionSecret);
  (await cookies()).set(cookieName(SLUG), value, { path: '/', maxAge: SESSION_LIFETIME_S, httpOnly: true, secure: true, sameSite: 'lax' });
  redirect('/admin');
}
