import { NextResponse, type NextRequest } from 'next/server';
import { refusalMessage } from '@almash/kit/db';
import { rpc } from '@/server/db';
import { allowed, clientKey } from '@/server/forms';

// Dynamic client registration (RFC 7591): an assistant registers its name and redirect addresses before sign-in.
export async function POST(req: NextRequest) {
  if (!(await allowed('oauth_register', (await clientKey()).key, 10, '1 hour'))) return NextResponse.json({ error: 'slow_down' }, { status: 429 });
  let b: Record<string, unknown>;
  try { b = JSON.parse((await req.text()).slice(0, 10_000)); } catch { return NextResponse.json({ error: 'invalid_client_metadata' }, { status: 400 }); }
  try {
    const c = await rpc<{ client_id: string; client_name: string; redirect_uris: string[] }>('oauth_client_register', { p: { client_name: typeof b.client_name === 'string' ? b.client_name : null, redirect_uris: Array.isArray(b.redirect_uris) ? b.redirect_uris.filter((u) => typeof u === 'string') : [] } });
    return NextResponse.json({ ...c, token_endpoint_auth_method: 'none', grant_types: ['authorization_code'], response_types: ['code'] }, { status: 201, headers: { 'cache-control': 'no-store' } });
  } catch (e) { return NextResponse.json({ error: 'invalid_redirect_uri', error_description: refusalMessage(e) }, { status: 400 }); }
}
