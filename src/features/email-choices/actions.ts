'use server';
import { refusalMessage } from '@almash/kit/db';
import { saveChoices } from '@/server/email-choices';
import { currentInvestor } from '@/server/investor';
import { getSeller } from '@/server/seller';
import { ask, requireStaff } from '@/server/staff';
import { readForm, SAVED } from './model';

// The person is always the signed-in one: nothing here trusts an address the browser sent.
export interface Said { ok: boolean; message: string }
const SIGN_IN: Said = { ok: false, message: 'Sign in again to save this.' };
const said = (r: { ok: true } | { ok: false; message: string }): Said => (r.ok ? { ok: true, message: SAVED } : { ok: false, message: r.message });
export async function saveSellerEmails(_: Said, f: FormData): Promise<Said> {
  const me = await getSeller();
  return me ? said(await saveChoices(me.email, ['seller'], readForm(f), 'account')) : SIGN_IN;
}
export async function saveInvestorEmails(_: Said, f: FormData): Promise<Said> {
  const s = await currentInvestor();
  return s ? said(await saveChoices(s.me.email, ['investor'], readForm(f), 'investor')) : SIGN_IN;
}
export async function saveStaffEmails(_: Said, f: FormData): Promise<Said> {
  await requireStaff('/staff/account');
  try { await ask('staff_do', 'my_emails_save', { choices: readForm(f) }); return { ok: true, message: SAVED }; } catch (e) { return { ok: false, message: refusalMessage(e) }; }
}
