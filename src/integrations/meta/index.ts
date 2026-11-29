import { sameSecret } from '@/lib/request-safety';
import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';

// Messenger, Instagram and WhatsApp (Meta). Set META_APP_SECRET and META_VERIFY_TOKEN for the webhook, META_PAGE_TOKEN
// (Messenger and Instagram) and WHATSAPP_TOKEN with WHATSAPP_PHONE_ID to answer. Until then sending is the fake:
// nothing leaves, and the outbox shows what would have gone.
const e = (k: string) => (process.env[k] ?? '').trim();
const GRAPH = 'https://graph.facebook.com/v21.0';
import { parseMeta, type Channel, type Inbound } from '@/lib/meta-parse';
export { parseMeta, type Channel, type Inbound };

/** X-Hub-Signature-256 over the raw body with the app secret; no secret set means refused. */
export function metaSignatureOk(raw: string, header: string | null): boolean {
  const secret = e('META_APP_SECRET');
  if (!secret || !header?.startsWith('sha256=')) return false;
  const want = Buffer.from(`sha256=${createHmac('sha256', secret).update(raw).digest('hex')}`), got = Buffer.from(header);
  return want.length === got.length && timingSafeEqual(want, got);
}
export const verifyTokenOk = (t: string | null) => !!e('META_VERIFY_TOKEN') && typeof t === 'string' && sameSecret(t, e('META_VERIFY_TOKEN'));

const fakeSent: Array<{ channel: Channel; to: string; body: string }> = [];
export const metaFakeSent = () => fakeSent;
/** One answer back through the app. Throws with "final" in the message when retrying cannot help. */
export async function metaSend(channel: Channel, to: string, body: string): Promise<void> {
  const wa = channel === 'whatsapp';
  const token = wa ? e('WHATSAPP_TOKEN') : e('META_PAGE_TOKEN');
  if (!token || (wa && !e('WHATSAPP_PHONE_ID'))) { fakeSent.push({ channel, to, body }); return; }
  const url = wa ? `${GRAPH}/${e('WHATSAPP_PHONE_ID')}/messages` : `${GRAPH}/me/messages`;
  const payload = wa ? { messaging_product: 'whatsapp', to, type: 'text', text: { body } } : { recipient: { id: to }, messaging_type: 'RESPONSE', message: { text: body } };
  const r = await fetch(url, { method: 'POST', signal: AbortSignal.timeout(10_000), headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(payload) });
  if (!r.ok) throw new Error(`meta ${r.status}${r.status >= 400 && r.status < 500 && r.status !== 429 ? ' final' : ''}`);
}

/** A post on the Facebook page (with a link) and, when it has a picture, on Instagram. Fake without the page keys. */
export async function pagePost(p: { body: string; link: string | null; image_url: string | null; video_url?: string | null; channels: string[] }): Promise<Record<string, string>> {
  const token = e('META_PAGE_TOKEN'), page = e('META_PAGE_ID'), ig = e('INSTAGRAM_ACCOUNT_ID');
  const out: Record<string, string> = {};
  if (!token || !page) { for (const c of p.channels) out[c] = 'fake'; return out; }
  const post = async (url: string, body: Record<string, string>) => { const r = await fetch(url, { method: 'POST', signal: AbortSignal.timeout(15_000), headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, access_token: token }) });
    const j = (await r.json().catch(() => ({}))) as { id?: string; error?: { message?: string } }; if (!r.ok || !j.id) throw new Error(`meta post ${r.status}`); return j.id; };
  // a short video goes to the page's videos (the link in the description); otherwise a feed post with the link
  if (p.channels.includes('facebook')) out.facebook = p.video_url
    ? await post(`${GRAPH}/${page}/videos`, { file_url: p.video_url, description: p.link ? `${p.body}\n\n${p.link}` : p.body })
    : await post(`${GRAPH}/${page}/feed`, { message: p.body, ...(p.link ? { link: p.link } : {}) });
  if (p.channels.includes('instagram') && ig && p.image_url) {
    const media = await post(`${GRAPH}/${ig}/media`, { image_url: p.image_url, caption: p.link ? `${p.body}\n\n${p.link}` : p.body });
    out.instagram = await post(`${GRAPH}/${ig}/media_publish`, { creation_id: media });
  }
  return out;
}
