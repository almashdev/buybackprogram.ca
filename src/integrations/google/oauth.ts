import 'server-only';
import { createHash, randomBytes } from 'node:crypto';

// Sign in with Google (OpenID Connect, authorization code with PKCE). Only used when GOOGLE_CLIENT_ID and
// GOOGLE_CLIENT_SECRET are set on the server; until then the button is not shown. The ID token comes straight from
// Google's token endpoint over TLS, so its claims are read without a second signature check (OpenID Connect 3.1.3.7).
const AUTH = 'https://accounts.google.com/o/oauth2/v2/auth', TOKEN = 'https://oauth2.googleapis.com/token';
const e = (k: string) => (process.env[k] ?? '').trim();
export const googleReady = (): boolean => !!e('GOOGLE_CLIENT_ID') && !!e('GOOGLE_CLIENT_SECRET');
export const b64url = (b: Buffer) => b.toString('base64url');
export const s256 = (verifier: string) => b64url(createHash('sha256').update(verifier).digest());

export function googleStart(redirectUri: string): { url: string; state: string; verifier: string } {
  const state = b64url(randomBytes(24)), verifier = b64url(randomBytes(48));
  const q = new URLSearchParams({ client_id: e('GOOGLE_CLIENT_ID'), redirect_uri: redirectUri, response_type: 'code', scope: 'openid email profile', state, code_challenge: s256(verifier), code_challenge_method: 'S256', prompt: 'select_account' });
  return { url: `${AUTH}?${q}`, state, verifier };
}
export interface GoogleWho { sub: string; email: string; email_verified: boolean; name: string | null }
export async function googleFinish(code: string, verifier: string, redirectUri: string): Promise<GoogleWho> {
  const r = await fetch(TOKEN, { method: 'POST', signal: AbortSignal.timeout(10_000), headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: e('GOOGLE_CLIENT_ID'), client_secret: e('GOOGLE_CLIENT_SECRET'), redirect_uri: redirectUri, grant_type: 'authorization_code', code_verifier: verifier }) });
  // the reason Google gives (invalid_grant, invalid_client) goes into the error, so a refusal kept in site errors says why
  if (!r.ok) throw new Error(`google token ${r.status} ${await r.json().then((x: { error?: string; error_description?: string }) => `${x.error ?? ''} ${x.error_description ?? ''}`, () => '')}`.trim());
  const j = (await r.json()) as { id_token?: string };
  const part = j.id_token?.split('.')[1];
  if (!part) throw new Error('google: no id token');
  const c = JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as { iss?: string; aud?: string; exp?: number; sub?: string; email?: string; email_verified?: boolean | string; name?: string };
  if (!['https://accounts.google.com', 'accounts.google.com'].includes(c.iss ?? '') || c.aud !== e('GOOGLE_CLIENT_ID') || !c.exp || c.exp * 1000 < Date.now() || !c.sub) throw new Error('google: token not for us');
  return { sub: c.sub, email: (c.email ?? '').toLowerCase(), email_verified: c.email_verified === true || c.email_verified === 'true', name: c.name ?? null };
}
