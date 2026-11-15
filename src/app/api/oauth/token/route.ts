import { NextResponse, type NextRequest } from 'next/server';
import { s256 } from '@/integrations/google/oauth';
import { rpc } from '@/server/db';
import { allowed, clientKey } from '@/server/forms';

// The token exchange: the one-time code, the same app and redirect address, and the PKCE verifier.
export async function POST(req: NextRequest) {
  if (!(await allowed('oauth_token', (await clientKey()).key, 30, '1 hour'))) return NextResponse.json({ error: 'slow_down' }, { status: 429 });
  const raw = (await req.text()).slice(0, 10_000);
  const f = (req.headers.get('content-type') ?? '').includes('json') ? (() => { try { return new Map(Object.entries(JSON.parse(raw) as Record<string, string>)); } catch { return new Map<string, string>(); } })() : new URLSearchParams(raw);
  const g = (k: string) => { const v = f.get(k); return typeof v === 'string' ? v : ''; };
  if (g('grant_type') !== 'authorization_code') return NextResponse.json({ error: 'unsupported_grant_type' }, { status: 400 });
  const v = g('code_verifier');
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(v)) return NextResponse.json({ error: 'invalid_grant' }, { status: 400 });
  const r = await rpc<{ token?: string; expires_in?: number; error?: string }>('oauth_code_use', { p: { code: g('code'), client_id: g('client_id'), redirect_uri: g('redirect_uri'), verifier_s256: s256(v) } });
  if (!r.token) return NextResponse.json({ error: r.error ?? 'invalid_grant' }, { status: 400, headers: { 'cache-control': 'no-store' } });
  return NextResponse.json({ access_token: r.token, token_type: 'Bearer', expires_in: r.expires_in }, { headers: { 'cache-control': 'no-store', pragma: 'no-cache' } });
}
