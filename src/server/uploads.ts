import 'server-only';
import { DbError } from '@almash/kit/db';
import { storeOnce, uploadKey, type Rpc } from '@almash/kit/uploads/server';
import type { AppFunction } from '@/lib/db/types';
import { rpc as call } from './db';

// The server's half of photos that go out behind the person (kit uploads, REQ-112), for the website and the app: the device makes
// one key per file and per save, so the same one sent twice is stored once and its own account gets the first answer.
export const rpc: Rpc = (fn, args) => call(fn as AppFunction, args);
/** Whose upload it is: an id from the session (or the sale the private link opens), never from the request. */
export const ownerOf = { staff: (id: string) => `staff-${id}`, sale: (id: string) => `sale-${id}` };
/** The database said no in words. Anything else is an outage: the device tries again by itself. */
export const isRefusal = (e: unknown): boolean => e instanceof DbError && (e.code === 'P0001' || e.code === '42501');

class Said<T> extends Error { readonly answer: T; constructor(answer: T) { super('refused'); this.answer = answer; } }
/** A save that waited for its photos, done once for its key. A refusal is not kept, so the person can put it right and press again. */
export async function once<T extends { ok: boolean }>(key: unknown, owner: string, place: string, run: () => Promise<T>): Promise<T> {
  const k = typeof key === 'string' ? uploadKey(key) : null;
  try {
    const r = await storeOnce(rpc, { owner, place, key: k }, async () => { const a = await run(); if (!a.ok) throw new Said(a); return { ...a } as T & Record<string, unknown>; });
    if (!r.ok) throw new Error('still saving');
    return r.answer;
  } catch (e) { if (e instanceof Said) return e.answer as T; throw e; }
}
