import 'server-only';
import { refusalMessage } from '@almash/kit/db';
import { publicRead, rpc } from './db';

export interface PublicReviews { rows: Array<{ rating: number; body: string; name: string; province: string | null; date: string; model: string | null }>; count: number; average: number | null }
/** Published reviews (written by paid sellers, checked by a person), for one model or all. The average is given only
 *  from the minimum count in Settings, so no star rating appears in search markup before then. */
export const publicReviews = (model: string | null, limit = 6): Promise<PublicReviews> =>
  publicRead(`reviews:${model ?? 'all'}:${limit}`, () => rpc<PublicReviews>('reviews_public', { p_model: model, p_limit: limit })).catch(() => ({ rows: [], count: 0, average: null }));

export async function submitReview(token: string, rating: number, body: string): Promise<{ ok: true; google_url: string | null } | { ok: false; message: string }> {
  if (!/^[0-9a-f]{32,80}$/.test(token)) return { ok: false, message: 'That sale was not found.' };
  try { const r = await rpc<{ google_url: string | null }>('review_submit', { p_token: token, p: { rating, body: body.slice(0, 2000) } }); return { ok: true, google_url: r.google_url ?? null }; }
  catch (e) { return { ok: false, message: refusalMessage(e) }; }
}
