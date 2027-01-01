import 'server-only';
import { isoDay } from '@almash/kit/time';

// Reviews on the business profile (Google Business Profile API v4). Needs GBP_ACCOUNT_ID, GBP_LOCATION_ID and an
// OAuth refresh token (GBP_REFRESH_TOKEN with GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET). Without them it is the fake:
// no reviews, nothing called.
const e = (k: string) => (process.env[k] ?? '').trim();
export interface OutsideReview { id: string; rating: string; text: string; name: string; date: string }
const STARS: Record<string, string> = { ONE: '1', TWO: '2', THREE: '3', FOUR: '4', FIVE: '5' };
export const profileReady = () => !!(e('GBP_ACCOUNT_ID') && e('GBP_LOCATION_ID') && e('GBP_REFRESH_TOKEN') && e('GOOGLE_CLIENT_ID') && e('GOOGLE_CLIENT_SECRET'));
export async function profileReviews(): Promise<OutsideReview[]> {
  if (!profileReady()) return [];
  const t = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', signal: AbortSignal.timeout(10_000), headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: e('GOOGLE_CLIENT_ID'), client_secret: e('GOOGLE_CLIENT_SECRET'), refresh_token: e('GBP_REFRESH_TOKEN'), grant_type: 'refresh_token' }) });
  if (!t.ok) throw new Error(`profile token ${t.status}`);
  const token = ((await t.json()) as { access_token?: string }).access_token;
  const out: OutsideReview[] = [];
  let page = '';
  for (let i = 0; i < 10; i++) {
    const r = await fetch(`https://mybusiness.googleapis.com/v4/accounts/${e('GBP_ACCOUNT_ID')}/locations/${e('GBP_LOCATION_ID')}/reviews?pageSize=50${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`,
      { signal: AbortSignal.timeout(10_000), headers: { authorization: `Bearer ${token}` } });
    if (!r.ok) throw new Error(`profile reviews ${r.status}`);
    const j = (await r.json()) as { reviews?: Array<{ reviewId?: string; starRating?: string; comment?: string; reviewer?: { displayName?: string }; createTime?: string; updateTime?: string }>; nextPageToken?: string };
    for (const v of j.reviews ?? []) if (v.reviewId && STARS[v.starRating ?? '']) out.push({ id: v.reviewId, rating: STARS[v.starRating!]!, text: (v.comment ?? '').split('\n\n(Translated by Google)')[0]!.slice(0, 4000), name: v.reviewer?.displayName ?? '', date: v.createTime ? isoDay(v.createTime) : '' });
    if (!j.nextPageToken) break;
    page = j.nextPageToken;
  }
  return out;
}
