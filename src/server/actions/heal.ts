'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { refusalMessage } from '@almash/kit/db';
import { rpc } from '@/server/db';
import { requireAdmin } from '@/server/staff';

// Admin > Self-healing and the Admin's email rules (0067, kit heal and admin-email-quiet): the staff id is the signed-in
// Admin's; the database checks the Admin again.
const back = (ok: boolean, m: string): never => redirect(`/admin/self-healing?ok=${ok ? 1 : 0}&m=${encodeURIComponent(m)}`);
async function run(fn: 'heal_resolve' | 'heal_save_fix' | 'heal_playbook_toggle', p: Record<string, unknown>, done: string): Promise<void> {
  const me = await requireAdmin('/admin/self-healing');
  try { await rpc(fn, { p_by: me.id, p }); } catch (e) { back(false, refusalMessage(e)); }
  back(true, done);
}
export async function healResolve(f: FormData): Promise<void> { await run('heal_resolve', { incident: String(f.get('incident') ?? ''), note: String(f.get('note') ?? '') }, 'Resolved.'); }
export async function healSaveFix(f: FormData): Promise<void> { await run('heal_save_fix', { incident: String(f.get('incident') ?? ''), action: String(f.get('action') ?? '') }, 'Saved to the fix library and resolved.'); }
export async function healToggle(f: FormData): Promise<void> { await run('heal_playbook_toggle', { id: String(f.get('id') ?? ''), enabled: f.get('enabled') === 'true' }, f.get('enabled') === 'true' ? 'Switched on.' : 'Switched off.'); }
export async function emailRuleSet(f: FormData): Promise<void> {
  const me = await requireAdmin('/admin/settings');
  await rpc('admin_email_rule_set', { p_by: me.id, p: { template: String(f.get('template') ?? ''), mode: String(f.get('mode') ?? '') || null } });
  revalidatePath('/admin/settings');
}
