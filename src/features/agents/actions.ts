'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { refusalMessage } from '@almash/kit/db';
import { deskAction } from '@almash/kit/agents';
import { rpc } from '@/server/db';
import { requireStaff } from '@/server/staff';
import { DONE } from './words';

/** Ask, cancel, run again, switch or note, as the signed-in person. The database decides (app.agent_desk_do) and says no in plain words. */
export async function deskAct(base: string, fd: FormData): Promise<void> {
  const to = base === '/admin/agents' ? '/admin/agents' : '/staff/agents';
  const me = await requireStaff(to), a = deskAction(fd);
  let ok = false, m = 'That action is not available.';
  if (a) {
    try { await rpc('agent_desk_do', { p_staff: me.id, p_action: a.action, p: a.p }); ok = true; m = DONE[a.action] ?? 'Saved.'; }
    catch (e) { m = refusalMessage(e); }
  }
  revalidatePath(to);
  redirect(`${to}?${new URLSearchParams({ ok: ok ? '1' : '0', m })}`);
}
