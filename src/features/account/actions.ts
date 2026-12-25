'use server';
import { revalidatePath } from 'next/cache';
import { acceptedStep, newSecret, otpauthUri } from '@almash/kit/auth';
import { refusalMessage } from '@almash/kit/db';
import { qrSvgPath } from '@/portable/checklist/qr';
import { rpc } from '@/server/db';
import { allowed } from '@/server/forms';
import { requireAdmin, requireStaff, type Staff } from '@/server/staff';
import { stepUp } from '@/server/step-up';
import { STEP_UP_WORDS } from './step-up';

// The person's own sign-in for the phone app and their money codes. Each action needs a second step passed within 15 minutes, checked
// here because the database cannot see it; who may do what is checked in the database (0111).
async function refused(me: Staff): Promise<string | null> {
  if (!(await allowed(`staff_account:${me.id}`, null, 20, '15 minutes'))) return 'Too many tries. Wait 15 minutes.';
  const s = await stepUp(me);
  return s === 'ok' ? null : STEP_UP_WORDS[s];
}

export interface KeyState { message: string; token?: string }
export async function makePhoneKey(_prev: KeyState, f: FormData): Promise<KeyState> {
  const me = await requireStaff('/staff/account');
  const no = await refused(me); if (no) return { message: no };
  try {
    const r = await rpc<{ token: string }>('phone_key_new', { p_staff: me.id, p_label: String(f.get('label') ?? '').slice(0, 80) });
    revalidatePath('/staff/account');
    return { message: '', token: r.token };
  } catch (e) { return { message: refusalMessage(e) }; }
}

/** Admin: a key for a script or a report tool, shown once. */
export async function makeScriptKey(_prev: KeyState, f: FormData): Promise<KeyState> {
  const me = await requireAdmin('/admin/api');
  const no = await refused(me); if (no) return { message: no };
  try {
    const r = await rpc<{ token: string }>('script_key_new', { p_staff: me.id, p_label: String(f.get('label') ?? '').slice(0, 80), p_scope: f.get('scope') === 'write' ? 'write' : 'read' });
    revalidatePath('/admin/api');
    return { message: '', token: r.token };
  } catch (e) { return { message: refusalMessage(e) }; }
}

export interface MoneyState { message: string; done?: boolean; setup?: { secret: string; qr: { size: number; d: string } } }
/** Without a code: a new secret, shown to this person only. With a code: the secret is kept when the code is right. */
export async function moneyCodes(_prev: MoneyState, f: FormData): Promise<MoneyState> {
  const me = await requireStaff('/staff/account');
  const no = await refused(me); if (no) return { message: no };
  const given = String(f.get('secret') ?? ''), kept = /^[A-Z2-7]{32}$/.test(given);
  const secret = kept ? given : newSecret();
  const setup = { secret, qr: qrSvgPath(otpauthUri(secret, 'Money codes', 'BuyBack Program')) };
  if (!kept) return { message: '', setup };
  const step = acceptedStep(secret, String(f.get('code') ?? ''));
  if (step === null) return { message: 'That code did not match. Type the 6-digit code your authenticator app shows now.', setup };
  try { await rpc('money_totp_self', { p_staff: me.id, p_secret: secret, p_step: step }); } catch (e) { return { message: refusalMessage(e) }; }
  revalidatePath('/staff/account');
  return { message: 'Your money codes are set up.', done: true };
}

/** An Admin clears the money codes of another person who lost their phone. */
export async function clearMoneyCodes(_prev: { ok: boolean; message: string }, f: FormData): Promise<{ ok: boolean; message: string }> {
  const me = await requireAdmin('/admin/staff-access');
  const no = await refused(me); if (no) return { ok: false, message: no };
  try { await rpc('money_totp_clear', { p_admin: me.id, p_staff: String(f.get('staff_id') ?? '') }); } catch (e) { return { ok: false, message: refusalMessage(e) }; }
  revalidatePath('/admin/staff-access');
  return { ok: true, message: 'Cleared. They can set up new codes on My account.' };
}
