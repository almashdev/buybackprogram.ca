import { visitSeen, type VisitEvent } from '@almash/kit/live-map/beacon';
import { geoFromHeaders } from '@almash/kit/live-map';
import { addressKey } from '@almash/kit/security';
import { DEFAULT_KINDS, DEFAULT_WEIGHTS, intentScore, isBot, type SignalEvent, pageField } from '@almash/kit/track';
import { env } from '@/lib/env';
import { clientIp } from '@/lib/request-safety';
import { rpc } from '@/server/db';
import { allowed } from '@/server/forms';
import { isStaffBrowser, mapRpc } from '@/server/live-map';

// First-party beacon: page views, a short list of named actions, and a sign every 45 seconds that the page is still open (no events)
// for the Live map. Nothing a visitor types, no third party.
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
  if (await isStaffBrowser()) return new Response(null, { status: 204 }); // staff on the site are not visitors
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
    // where the visitor is, as Cloudflare reports it: rounded, never the address (kit live-map/geo.ts)
    const views = events.filter((e) => e.k === 'page_view'), g = geoFromHeaders(req.headers);
    if (views.length && (g.city || g.lat !== null)) await rpc('visitor_place', { p: { sid: b.sid, city: g.city, region: g.region, country: g.country, lat: g.lat?.toString() ?? null, lng: g.lng?.toString() ?? null } });
    // the Live map's own record of the visit
    const seen = (event: VisitEvent) => visitSeen(mapRpc, { headers: req.headers, event, path: views.at(-1)?.p ?? pageField(b.path), session: b.sid as string, visitor: vid, referrer: pageField(b.ref), utm }, { host: new URL(env.appUrl).hostname, allowHeadless: env.appEnv !== 'production' });
    if (views.length) await seen('page');
    if (b.end === '1') await seen('end'); else if (!views.length) await seen('beat');
    if (r.events) {
      const s = intentScore(r.events as SignalEvent[], Date.now(), DEFAULT_WEIGHTS);
      if (s.level !== r.level) await rpc('visitor_score', { p: { sid: b.sid, score: s.score, level: s.level } });
    }
  } catch { /* analytics never fails a page */ }
  return new Response(null, { status: 204 });
}
