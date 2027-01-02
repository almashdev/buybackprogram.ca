'use server';
import { amountText } from '@almash/kit/native-app/typing';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { DOOR_CALLS, refusalMessage, type DoorCall } from '@almash/kit/db';
import { safeKey } from '@/lib/request-safety';
import { ask, getStaff } from '@/server/staff';
import { isRefusal, once, ownerOf } from '@/server/uploads';

export interface ActState { ok: boolean; message: string }
// One server action for every staff form. The form names a door call; the database decides whether this person may
// do it and refuses in plain words. Field names starting n: are whole numbers, b: booleans, $: dollars to cents.
export async function doorAction(_prev: ActState, f: FormData): Promise<ActState> {
  const call = String(f.get('_call')) as DoorCall, name = String(f.get('_name'));
  if (!DOOR_CALLS.includes(call) || !call.endsWith('_do') || !/^[a-z_]{2,40}$/.test(name)) return { ok: false, message: 'That action is not available.' };
  const p = params(f);
  if (typeof p === 'string') return { ok: false, message: p };
  let out: Record<string, unknown>;
  try { out = await ask(call, name, p); } catch (e) { return { ok: false, message: refusalMessage(e) }; }
  revalidatePath('/staff', 'layout'); revalidatePath('/admin', 'layout');
  const go = f.get('_go');
  if (typeof go === 'string' && go.startsWith('/')) redirect(go);
  // _show: one value of the answer to show once beside the button (a new API key)
  const show = f.get('_show'), shown = typeof show === 'string' && out && typeof out[show] === 'string' ? ` ${out[show] as string}` : '';
  return { ok: true, message: String(f.get('_done') ?? 'Saved.') + shown };
}
/** The form's fields as the door call takes them, or what is wrong with one. */
function params(f: FormData): Record<string, unknown> | string {
  const p: Record<string, unknown> = {};
  for (const [k, v] of f.entries()) {
    if (k.startsWith('_') || k.startsWith('$ACTION') || typeof v !== 'string' || !safeKey(k.replace(/^[nbj$]:/, ''))) continue;
    if (k.startsWith('n:')) { if (v.trim() !== '') { const n = Number(v); if (!Number.isInteger(n)) return `${k.slice(2).replace(/_/g, ' ')} must be a whole number.`; p[k.slice(2)] = n; } }
    else if (k.startsWith('b:')) p[k.slice(2)] = v === 'true' || v === 'on';
    else if (k.startsWith('$:')) { if (v.trim() === '') continue; const n = Number(amountText(v)); if (!Number.isFinite(n)) return 'Enter the price in dollars.'; p[k.slice(2)] = Math.round(n * 100); }
    else if (k.startsWith('j:')) { try { p[k.slice(2)] = JSON.parse(v); } catch { return 'That value is not valid.'; } }
    else p[k] = v;
  }
  return p;
}
// A step that waited for its photos (features/uploads): the same door call, done once for its key. A refusal is told to the person;
// an outage throws, and the browser tries again by itself.
const STEPS = ['intake_finish', 'intake_test_finish', 'resale_status'];
export async function doorStep(name: string, fields: Record<string, string>, key: string): Promise<ActState> {
  const s = await getStaff();
  if (!s) return { ok: false, message: 'Your session ended. Sign in again, then press Try again.' };
  if (s.suspended || !STEPS.includes(name)) return { ok: false, message: 'That action is not available.' };
  const f = new FormData(); for (const [k, v] of Object.entries(fields ?? {})) f.set(k, String(v));
  const p = params(f);
  if (typeof p === 'string') return { ok: false, message: p };
  const r = await once<ActState>(key, ownerOf.staff(s.id), 'step', async () => {
    try { await ask('staff_do', name, p); return { ok: true, message: 'Saved.' }; } catch (e) { if (isRefusal(e)) return { ok: false, message: refusalMessage(e) }; throw e; }
  });
  revalidatePath('/staff', 'layout');
  return r;
}

// Price import: pasted CSV with a header row of model, storage, condition, price. All rows or none.
export async function importPrices(_prev: ActState, f: FormData): Promise<ActState> {
  const lines = String(f.get('csv') ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return { ok: false, message: 'Paste the header row and at least one price row.' };
  const head = lines[0]!.toLowerCase().split(',').map((h) => h.trim());
  const ix = ['model', 'storage', 'condition', 'price'].map((h) => head.indexOf(h));
  if (ix.some((i) => i < 0)) return { ok: false, message: 'The first row must name the columns: model, storage, condition, price.' };
  const rows = lines.slice(1).map((l) => { const c = l.split(',').map((x) => x.trim().replace(/^"|"$/g, '')); return { model: c[ix[0]!], storage: c[ix[1]!], condition: c[ix[2]!], price: (c[ix[3]!] ?? '').replace(/[$\s]/g, '') }; });
  try { const r = await ask<{ rows: number }>('staff_do', 'prices_import', { rows }); revalidatePath('/staff', 'layout'); return { ok: true, message: `${r.rows} prices imported.` }; }
  catch (e) { return { ok: false, message: refusalMessage(e) }; }
}
