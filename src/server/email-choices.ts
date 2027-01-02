import 'server-only';
import { refusalMessage } from '@almash/kit/db';
import { appChoices, readPicked, type Audience, type Choices, type Picked } from '@/features/email-choices/model';
import { MobileError } from '@/features/mobile/registry';
import { rpc } from './db';

const APP_BAD = 'Choose from the list.';
/** A change made in the app: the new choices, or the reason it was refused. */
export async function saveFromApp(email: string, audience: Audience, body: unknown): Promise<ReturnType<typeof appChoices>> {
  const picked = readPicked((body as { choices?: unknown } | null)?.choices);
  if (!picked) throw new MobileError(APP_BAD, 'bad_request', 400);
  const r = await saveChoices(email, [audience], picked, 'app');
  if (!r.ok) throw new MobileError(r.message, 'refused', 422);
  return appChoices(r.now);
}
/** What one address gets. Without an audience: everything that address is to us (the signed page of an email). */
export const readChoices = (email: string, audience: Audience[] | null): Promise<Choices> => rpc<Choices>('mail_choices', { p_email: email, p_audience: audience });
export async function saveChoices(email: string, audience: Audience[] | null, picked: Picked, from: 'link' | 'account' | 'investor' | 'app'): Promise<{ ok: true; now: Choices } | { ok: false; message: string }> {
  try { return { ok: true, now: await rpc<Choices>('mail_choices_save', { p_email: email, p_audience: audience, p: picked, p_from: from }) }; } catch (e) { return { ok: false, message: refusalMessage(e) }; }
}
