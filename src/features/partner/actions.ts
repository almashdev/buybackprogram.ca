'use server';
import { revalidatePath } from 'next/cache';
import { partnerDo } from '@/server/partner';

export interface PartnerState { ok: boolean; message: string }
export async function partnerAct(_prev: PartnerState, f: FormData): Promise<PartnerState> {
  const v = (k: string, n = 120) => String(f.get(k) ?? '').trim().slice(0, n);
  const r = await partnerDo(v('_token', 80), v('_action', 10), { name: v('name'), title: v('title', 80), agree: f.get('agree') === 'on', sha256: v('sha256', 64) });
  if (r.ok) revalidatePath('/partner', 'layout');
  return r;
}
