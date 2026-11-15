import { NextResponse, type NextRequest } from 'next/server';
import { apiWho, mcpOne, resourceMetadataUrl } from '@/server/api-access';

// The connector endpoint (MCP over HTTP). No sessions or streams: every POST carries one message or a batch and gets
// JSON back. Without a valid token the answer is 401 with where to sign in.
const unauth = (status: number, message: string) => NextResponse.json({ error: message }, { status, headers: { 'www-authenticate': `Bearer resource_metadata="${resourceMetadataUrl()}"`, 'cache-control': 'no-store' } });
export async function POST(req: NextRequest) {
  const a = await apiWho(req.headers.get('authorization'));
  if (!a.ok) return unauth(a.status, a.message);
  let body: unknown;
  try { body = JSON.parse((await req.text()).slice(0, 200_000)); } catch { return NextResponse.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'The message is not JSON.' } }, { status: 400 }); }
  const msgs = (Array.isArray(body) ? body : [body]).slice(0, 20) as Parameters<typeof mcpOne>[0][];
  if (!msgs.every((m) => m && typeof m === 'object' && typeof m.method === 'string')) return NextResponse.json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Not a JSON-RPC request.' } }, { status: 400 });
  const out = (await Promise.all(msgs.map((m) => mcpOne(m, a.who)))).filter((x) => x !== null);
  if (!out.length) return new NextResponse(null, { status: 202 });
  return NextResponse.json(Array.isArray(body) ? out : out[0], { headers: { 'cache-control': 'no-store' } });
}
export async function GET() { return new NextResponse(null, { status: 405, headers: { allow: 'POST' } }); }
export async function DELETE() { return new NextResponse(null, { status: 405, headers: { allow: 'POST' } }); }
