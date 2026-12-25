'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { greetingForm } from '@almash/kit/greetings/model';
import { refusalMessage } from '@almash/kit/db';
import { GREETING_SAID } from '@/features/greetings/words';
import { ask, requireAdmin } from '../staff';

/** Admin > Growth > Holiday greetings: the gift, or one holiday. The database checks the Admin again and writes the audit log. */
export async function saveGreeting(f: FormData): Promise<void> {
  await requireAdmin('/admin/growth?view=greetings');
  let said = 'saved';
  try { await ask('admin_do', 'greeting_save', greetingForm(f)); } catch (e) {
    const m = refusalMessage(e);
    said = Object.keys(GREETING_SAID).find((k) => GREETING_SAID[k] === m) ?? 'failed';
  }
  revalidatePath('/admin/growth');
  redirect(`/admin/growth?view=greetings&said=${said}`);
}
