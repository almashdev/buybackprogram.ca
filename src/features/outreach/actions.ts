'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { refusalMessage } from '@almash/kit/db';
import type { ActState } from '@/features/portal/actions';
import { ask } from '@/server/staff';
import { companiesCsv } from './csv';

/** A pasted or uploaded list: every line is checked and shown before anything is added. */
export async function lookAtList(_prev: ActState, f: FormData): Promise<ActState> {
  const file = f.get('file');
  const text = file instanceof File && file.size ? (file.size > 1_000_000 ? null : await file.text()) : String(f.get('csv') ?? '').slice(0, 400_000);
  if (text === null) return { ok: false, message: 'That file is too large. Split it.' };
  const r = companiesCsv(text, f.get('checked') === 'on');
  if (!r.ok) return r;
  try { await ask('staff_do', 'outreach_import_look', { rows: r.rows }); } catch (e) { return { ok: false, message: refusalMessage(e) }; }
  revalidatePath('/staff/outreach');
  return { ok: true, message: 'Checked. Read the lines below, then add them.' };
}
/** The ticked companies as one batch for an Admin. */
export async function askApproval(_prev: ActState, f: FormData): Promise<ActState> {
  try { await ask('staff_do', 'outreach_ask', { ids: f.getAll('pick').filter((x): x is string => typeof x === 'string') }); } catch (e) { return { ok: false, message: refusalMessage(e) }; }
  revalidatePath('/staff', 'layout');
  redirect('/staff/outreach?view=approve');
}
