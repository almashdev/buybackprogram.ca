import { rpc } from '@/server/db';

export const dynamic = 'force-dynamic';
// The IndexNow key file. 404 until an Admin sets the key.
export async function GET() {
  const key = await rpc<string>('setting_text', { p_key: 'indexnow_key', p_default: '' }).catch(() => '');
  return key ? new Response(key, { headers: { 'content-type': 'text/plain; charset=utf-8' } }) : new Response('Not found', { status: 404 });
}
