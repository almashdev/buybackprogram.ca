import { addressKey } from '@almash/kit/security';
import { DEFAULT_KINDS, DEFAULT_WEIGHTS, intentScore, isBot, type SignalEvent, pageField } from '@almash/kit/track';
import { env } from '@/lib/env';
import { clientIp } from '@/lib/request-safety';
import { rpc } from '@/server/db';
import { allowed } from '@/server/forms';

// First-party beacon: page views and a short list of named actions. Nothing a visitor types, no third party.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const KINDS = new Set(DEFAULT_KINDS);
const DETAIL = new Set(['step', 'topic', 'via', 'n', 'type', 'model']);
export async function POST(req: Request) {
  const ua = req.headers.get('user-agent');
  const text = await req.text();
  if (text.length > 16_384 || isBot(ua, env.appEnv !== 'production')) return new Response(null, { status: 204 });
  let b: Record<string, unknown>;
  try { b = JSON.parse(text) as Record<string, unknown>; } catch { return new Response(null, { status: 204 }); }
  if (typeof b.sid !== 'string' || !UUID.test(b.sid) || typeof b.vid !== 'string' || !UUID.test(b.vid)) return new Response(null, { status: 204 });
  const ip = clientIp((n) => req.headers.get(n), env.appEnv === 'production');
  // a beacon is small and frequent, never endless: past the limit it is dropped without a word
  if (!(await allowed('beacon', await addressKey(ip, env.visitorSalt), 900, '1 hour'))) return new Response(null, { status: 204 });
  // without analytics consent the visitor key is the salted daily address hash: no cookie id is stored
  const vid = b.consent === 'analytics' ? b.vid : `d-${(await addressKey(ip, env.visitorSalt)) ?? 'unknown'}`;
  const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : undefined);
  const events = (Array.isArray(b.events) ? b.events : []).slice(0, 40).flatMap((e: unknown) => {
    const o = e as Record<string, unknown>;
    if (!o || typeof o.k !== 'string' || !KINDS.has(o.k)) return [];
    const d = o.d && typeof o.d === 'object' ? Object.fromEntries(Object.entries(o.d as Record<string, unknown>).filter(([k, v]) => DETAIL.has(k) && typeof v === 'string').map(([k, v]) => [k, String(v).slice(0, 60)])) : {};
    return [{ k: o.k, p: pageField(o.p, 500) ?? '/', d }];
  });
  const utm = b.utm && typeof b.utm === 'object' ? Object.fromEntries(Object.entries(b.utm as Record<string, unknown>).filter(([k, v]) => /^(source|medium|campaign|term|content)$/.test(k) && typeof v === 'string').map(([k, v]) => [k, String(v).slice(0, 80)])) : {};
  try {
    const r = await rpc<{ level?: string; events?: Array<{ k: string; at: number }> }>('track_batch', { p: { sid: b.sid, vid, device: str(b.device, 20), ref: pageField(b.ref), landing: pageField(b.landing, 500), utm, end: b.end === '1' ? '1' : '0', events } });
    // the city Cloudflare reports (visitor location headers), rounded in the database; never the address
    const city = req.headers.get('cf-ipcity'), lat = req.headers.get('cf-iplatitude'), lng = req.headers.get('cf-iplongitude');
    if ((city || lat) && events.some((e) => e.k === 'page_view')) await rpc('visitor_place', { p: { sid: b.sid, city: city?.slice(0, 80) ?? null, region: req.headers.get('cf-region-code')?.slice(0, 10) ?? null, country: req.headers.get('cf-ipcountry'), lat, lng } });
    if (r.events) {
      const s = intentScore(r.events as SignalEvent[], Date.now(), DEFAULT_WEIGHTS);
      if (s.level !== r.level) await rpc('visitor_score', { p: { sid: b.sid, score: s.score, level: s.level } });
    }
  } catch { /* analytics never fails a page */ }
  return new Response(null, { status: 204 });
}
