import { NextResponse } from 'next/server';
import { env } from '@/lib/env';

// OAuth server metadata (RFC 8414) for connecting an assistant: authorization code with PKCE, public clients.
export function GET() {
  const b = env.appUrl;
  return NextResponse.json({ issuer: b, authorization_endpoint: `${b}/oauth/authorize`, token_endpoint: `${b}/api/oauth/token`, registration_endpoint: `${b}/api/oauth/register`,
    response_types_supported: ['code'], grant_types_supported: ['authorization_code'], code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'], scopes_supported: ['read', 'write'] },
  { headers: { 'cache-control': 'public, max-age=3600' } });
}
