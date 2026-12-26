'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requestHubCall } from '@almash/kit/comms';
import { callTap } from '@almash/kit/leads';
import { env } from '@/lib/env';
import { ask, requireSales } from '@/server/staff';

/** What came of a call, in one tap (kit leads/call). */
export async function callResult(fd: FormData): Promise<void> {
  await requireSales();
  const p = callTap(fd); if (!p) return;
  const ok = await ask('staff_do', 'lead_outcome', p).then(() => true, () => false);
  revalidatePath(`/staff/leads/${p.id}`); redirect(`/staff/leads/${p.id}${ok ? '' : '?call=no'}`);
}

// Call on the shared line (kit 0.1.4; ported from the reference platform's release 44 browser calls): the call is placed
// in the hub portal's browser phone with the shared number, never the staff member's own. The number is read on the
// server for the person who holds the lead; the hub answers with a one-time page for that person.
export async function callLead(_: { message: string }, fd: FormData): Promise<{ message: string }> {
  const s = await requireSales();
  const id = String(fd.get('id') ?? '');
  if (!/^[0-9a-f-]{36}$/.test(id)) return { message: 'Nothing to call.' };
  let t: { phone: string; name: string | null; about: { kind: string; id: string } };
  try { t = await ask('staff_read', 'lead_call_target', { id }); } catch (e) { return { message: e instanceof Error ? e.message.replace(/^.*?ERROR:\s*/, '') : 'That did not work.' }; }
  await ask('staff_do', 'site_call_take', { lead_id: id }).catch(() => undefined); // a waiting Call me now request is now this person's
  const k = env.hubKey;
  const r = await requestHubCall(env.hubInternalUrl && k.id && k.secret ? { base: env.hubInternalUrl, keyId: k.id, secret: k.secret } : null, { to: t.phone, staffId: s.id, about: t.about, name: t.name });
  if (!r.ok) return { message: r.message };
  redirect(r.url);
}
