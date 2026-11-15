'use client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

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
function flush(end = false) {
  if (!queue.length && !end) return;
  const consent = read('bb_consent') === 'analytics' ? 'analytics' : 'essential';
  const q = new URLSearchParams(location.search);
  const utm: Record<string, string> = {};
  for (const k of ['source', 'medium', 'campaign', 'term', 'content']) { const v = q.get(`utm_${k}`); if (v) utm[k] = v; }
  const body = JSON.stringify({ sid, vid: visitorId(), consent, device: innerWidth < 640 ? 'phone' : innerWidth < 1024 ? 'tablet' : 'desktop', ref: document.referrer && !document.referrer.startsWith(location.origin) ? document.referrer : '',
    landing: sessionStorage.getItem('bb_landing') ?? location.pathname, utm, end: end ? '1' : '0', events: queue });
  queue = [];
  if (!navigator.sendBeacon?.('/api/t', new Blob([body], { type: 'application/json' }))) void fetch('/api/t', { method: 'POST', body, keepalive: true, headers: { 'content-type': 'application/json' } }).catch(() => undefined);
}
/** Record a named action (quote_seen, form_started, contact_click, cta_click, step). */
export function track(k: string, d?: Record<string, string>) { if (typeof window === 'undefined') return; queue.push({ k, p: location.pathname, d }); setTimeout(() => flush(), 800); }

export function Beacon() {
  const path = usePathname();
  // the notice shows only in the browser, and only until a choice is stored
  const undecided = useSyncExternalStore(() => () => undefined, () => !read('bb_consent'), () => false);
  const [chosen, setChosen] = useState(false);
  useEffect(() => {
    sid = sessionStorage.getItem('bb_sid') ?? uuid(); sessionStorage.setItem('bb_sid', sid);
    if (!sessionStorage.getItem('bb_landing')) sessionStorage.setItem('bb_landing', location.pathname);
    const bye = () => flush(true);
    const err = (e: ErrorEvent) => { void fetch('/api/client-error', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: e.message, stack: e.error?.stack, path: location.pathname }) }).catch(() => undefined); };
    addEventListener('pagehide', bye); addEventListener('error', err);
    return () => { removeEventListener('pagehide', bye); removeEventListener('error', err); };
  }, []);
  useEffect(() => { track('page_view'); partnerRef(); }, [path]);
  if (!undecided || chosen) return null;
  const choose = (v: string) => { write('bb_consent', v); setChosen(true); };
  return (
    <div role="region" aria-label="Cookie notice" className="fixed bottom-0 inset-x-0 z-50 bg-navy text-white border-t border-amber/30 px-4 py-3">
      <div className="max-w-[1100px] mx-auto flex flex-col sm:flex-row sm:items-center gap-3 text-sm">
        <p className="flex-1 text-white/80">We count visits ourselves to improve the site. No advertising trackers. <Link className="underline text-amber-light" href="/privacy">Privacy policy</Link></p>
        <div className="flex gap-2">
          <button type="button" onClick={() => choose('essential')} className="px-4 py-2 rounded-md border border-white/40 font-semibold">Essential only</button>
          <button type="button" onClick={() => choose('analytics')} className="px-4 py-2 rounded-md bg-amber text-navy font-semibold">Allow statistics</button>
        </div>
      </div>
    </div>
  );
}
