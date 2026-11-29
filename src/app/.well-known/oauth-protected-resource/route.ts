import { NextResponse } from 'next/server';
import { env } from '@/lib/env';

// Protected resource metadata (RFC 9728): the connector endpoint and the server that signs people in for it.
export function GET() {
  return NextResponse.json({ resource: `${env.appUrl}/api/mcp`, authorization_servers: [env.appUrl], scopes_supported: ['read', 'write'], bearer_methods_supported: ['header'], resource_name: 'BuyBack Program' },
    { headers: { 'cache-control': 'public, max-age=3600' } });
}
