'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import '@almash/kit/ui/cookie-bar.css';
import { CookieBar } from '@almash/kit/ui/cookie-bar';

// First-party beacon and the cookie notice. Page views and a few named actions go to /api/t; nothing typed is sent.
// Without a choice, or with "Essential only", no id is kept: the server counts the visit by a salted daily hash.
type Ev = { k: string; p: string; d?: Record<string, string> };
const uuid = () => crypto.randomUUID();
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
export const visitorId = (): string => { let v = read('bb_vid'); if (!v) { v = uuid(); write('bb_vid', v); } return v; };
/** A referral partner's link (?ref=<name>) is remembered on this device for 30 days and sent with a request. */
export function partnerRef(): string {
  try { const q = new URLSearchParams(location.search).get('ref'); if (q && /^[a-z0-9-]{3,40}$/i.test(q)) write('bb_ref', JSON.stringify({ v: q.toLowerCase(), at: Date.now() }));
    const r = JSON.parse(read('bb_ref') ?? 'null') as { v: string; at: number } | null; return r && Date.now() - r.at < 30 * 864e5 ? r.v : ''; } catch { return ''; }
}
/** A prize code won in the game on this device. */
export const savedBonus = (): string => read('bb_bonus') ?? '';
export const saveBonus = (code: string) => write('bb_bonus', code);
let queue: Ev[] = [];
let sid = '';
// app.visit_live counts a page as open for 2 minutes after its last sign (kit live-map BEAT_MS)
const BEAT_MS = 45_000;
function flush(end = false, beat = false) {
  if (!queue.length && !end && !beat) return;
  const consent = read('bb_consent') === 'analytics' ? 'analytics' : 'essential';
  const q = new URLSearchParams(location.search);
  const utm: Record<string, string> = {};
  for (const k of ['source', 'medium', 'campaign', 'term', 'content']) { const v = q.get(`utm_${k}`); if (v) utm[k] = v; }
  const body = JSON.stringify({ sid, vid: visitorId(), consent, device: innerWidth < 640 ? 'phone' : innerWidth < 1024 ? 'tablet' : 'desktop', ref: document.referrer && !document.referrer.startsWith(location.origin) ? document.referrer : '',
    landing: sessionStorage.getItem('bb_landing') ?? location.pathname, path: location.pathname, utm, end: end ? '1' : '0', events: queue });
  queue = [];
  if (!navigator.sendBeacon?.('/api/t', new Blob([body], { type: 'application/json' }))) void fetch('/api/t', { method: 'POST', body, keepalive: true, headers: { 'content-type': 'application/json' } }).catch(() => undefined);
}
/** Record a named action (quote_seen, form_started, contact_click, cta_click, step). */
export function track(k: string, d?: Record<string, string>) { if (typeof window === 'undefined') return; queue.push({ k, p: location.pathname, d }); setTimeout(() => flush(), 800); }

export function Beacon() {
  const path = usePathname();
  useEffect(() => {
    sid = sessionStorage.getItem('bb_sid') ?? uuid(); sessionStorage.setItem('bb_sid', sid);
    if (!sessionStorage.getItem('bb_landing')) sessionStorage.setItem('bb_landing', location.pathname);
    const bye = () => flush(true);
    // still here: every 45 seconds while the page is on screen, and when a person comes back to it (the Live map)
    const beat = () => { if (document.visibilityState === 'visible') flush(false, true); };
    const shown = (e: PageTransitionEvent) => { if (e.persisted) beat(); };
    const timer = setInterval(beat, BEAT_MS);
    const err = (e: ErrorEvent) => { void fetch('/api/client-error', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: e.message, stack: e.error?.stack, path: location.pathname }) }).catch(() => undefined); };
    addEventListener('pagehide', bye); addEventListener('error', err); addEventListener('pageshow', shown); document.addEventListener('visibilitychange', beat);
    return () => { clearInterval(timer); removeEventListener('pagehide', bye); removeEventListener('error', err); removeEventListener('pageshow', shown); document.removeEventListener('visibilitychange', beat); };
  }, []);
  useEffect(() => { track('page_view'); partnerRef(); }, [path]);
  // the cookie notice is the kit's one compact bar (REQ-096)
  return <CookieBar text="We count visits, clicks and scrolling ourselves to improve the site. No advertising trackers."
    decided={() => read('bb_consent') !== null} onChoice={(c) => { write('bb_consent', c === 'all' ? 'analytics' : 'essential'); window.dispatchEvent(new Event('almash:consent')); }}
    privacyHref="/privacy" hideOn={/^\/(staff|admin|portal)(\/|$)/} />;
}
