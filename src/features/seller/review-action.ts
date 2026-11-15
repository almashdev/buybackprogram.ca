'use server';
import { allowed, clientKey } from '@/server/forms';
import { submitReview } from '@/server/reviews';

export interface ReviewState { ok: boolean; message: string; google_url?: string | null }
export async function leaveReview(_prev: ReviewState, f: FormData): Promise<ReviewState> {
  const who = await clientKey();
  if (!(await allowed('review', who.key, 10, '1 hour'))) return { ok: false, message: 'Too many tries from this connection. Try again later.' };
  const rating = Number(f.get('rating'));
  if (!(rating >= 1 && rating <= 5)) return { ok: false, message: 'Choose a rating from 1 to 5 stars.' };
  const r = await submitReview(String(f.get('token') ?? ''), rating, String(f.get('body') ?? ''));
  return r.ok ? { ok: true, message: '', google_url: r.google_url } : { ok: false, message: r.message };
}
