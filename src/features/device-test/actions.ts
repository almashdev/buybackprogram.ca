'use server';
import { revalidatePath } from 'next/cache';
import { refusalMessage } from '@almash/kit/db';
import { ask } from '@/server/staff';

export interface CheckState { ok: boolean; message: string }
export interface CheckInput { deviceId: string; item: string; outcome?: string; choice?: string; text?: string; number?: string; skipReason?: string; docIds?: string[]; scaleShown?: boolean; retested?: boolean }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// One answer of the staff device test. The door checks the role (Intake and Admin); the database holds every rule.
export async function saveCheck(i: CheckInput): Promise<CheckState> {
  if (!i || !UUID.test(String(i.deviceId)) || !/^[a-z][a-z0-9_]{1,49}$/.test(String(i.item))) return { ok: false, message: 'That check was not found.' };
  const docs = Array.isArray(i.docIds) ? i.docIds.filter((d) => typeof d === 'string' && UUID.test(d)).slice(0, 12) : undefined;
  const value = typeof i.text === 'string' && i.text.trim() ? { text: i.text.trim().slice(0, 80) } : typeof i.number === 'string' && i.number.trim() ? { number: i.number.trim().slice(0, 8) } : {};
  const p = { device_id: i.deviceId, item: i.item, outcome: typeof i.outcome === 'string' ? i.outcome.slice(0, 12) : null, choice: typeof i.choice === 'string' ? i.choice.slice(0, 30) : null, value,
    skip_reason: typeof i.skipReason === 'string' ? i.skipReason.slice(0, 300) : null, scale_shown: i.scaleShown === true, retested: i.retested === true, ...(docs ? { doc_ids: docs } : {}) };
  try { await ask('staff_do', 'intake_test_save', p); } catch (e) { return { ok: false, message: refusalMessage(e) }; }
  revalidatePath('/staff/sales', 'layout');
  return { ok: true, message: 'Saved.' };
}
