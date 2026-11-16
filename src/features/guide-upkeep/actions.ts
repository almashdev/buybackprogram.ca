'use server';
import { revalidatePath } from 'next/cache';
import { guideHtml } from '@/server/media-jobs';
import { ask, requireAdmin } from '@/server/staff';

/** Approve or reject a guide rewrite. Approving renders the draft with the guide renderer, then the database puts it live. */
export async function decideRewrite(_: { message: string }, fd: FormData): Promise<{ message: string }> {
  await requireAdmin('/admin/guides');
  const id = String(fd.get('id') ?? ''), approve = fd.get('approve') === 'true';
  if (!/^[0-9a-f-]{36}$/.test(id)) return { message: 'Nothing to decide.' };
  try {
    const r = await ask<{ draft_md: string | null } | null>('admin_read', 'guide_rewrite_get', { id });
    await ask('admin_do', 'guide_rewrite_decide', { id, approve, html: approve && r?.draft_md ? guideHtml(r.draft_md) : '' });
  } catch (e) { return { message: e instanceof Error ? e.message.replace(/^.*?ERROR:\s*/, '') : 'That did not work.' }; }
  revalidatePath('/admin/guides');
  return { message: approve ? 'Approved. The guide shows the new text.' : 'Rejected.' };
}
