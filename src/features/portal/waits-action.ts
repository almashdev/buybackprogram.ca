'use server';
import { revalidatePath } from 'next/cache';
import { refusalMessage } from '@almash/kit/db';
import type { ActState } from '@/features/portal/actions';
import { ask } from '@/server/staff';
import { sentWords, waitsParams, type WaitsSent } from './waits';

/** One message to the people with a tick, once. The database checks each of them again. */
export async function writeToWaiting(ids: string[], version: string): Promise<ActState> {
  try {
    const r = await ask<WaitsSent>('staff_do', 'waits_write', { ...waitsParams({ ids, version }) });
    revalidatePath('/staff', 'layout');
    return { ok: true, message: sentWords(r) };
  } catch (e) { return { ok: false, message: refusalMessage(e) }; }
}
