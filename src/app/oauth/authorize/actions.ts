'use server';
import { redirect } from 'next/navigation';
import { rpc } from '@/server/db';
import { requireStaff } from '@/server/staff';

/** The person approved: a one-time code for the app, sent back to its own registered address. */
export async function approve(f: FormData): Promise<void> {
  const me = await requireStaff('/staff');
  const g = (k: string) => String(f.get(k) ?? '');
  const code = await rpc<string>('oauth_code_new', { p: { client_id: g('client_id'), staff_id: me.id, redirect_uri: g('redirect_uri'), challenge: g('code_challenge'), scope: g('scope') === 'write' ? 'write' : 'read' } });
  const u = new URL(g('redirect_uri'));
  u.searchParams.set('code', code);
  if (g('state')) u.searchParams.set('state', g('state'));
  redirect(u.toString());
}
