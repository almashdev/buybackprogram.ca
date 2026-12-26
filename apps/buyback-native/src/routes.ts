// REQ-094: one routing table for the whole app. parity.json maps every website route pattern (Next.js folder names, for
// example "/sell/[model]/[place]") to a native screen file, so the same list proves parity and decides where a link opens.
// Pure TypeScript (no React Native import): runs under node --test.
export type ParityMap = Record<string, string>;
export type Resolved = { screen: string; pattern: string; params: Record<string, string>; path: string; query: Record<string, string>; hash: string };

type Part = { kind: 'static' | 'dyn' | 'rest' | 'optrest'; name: string };
const parts = (pattern: string): Part[] => pattern.split('/').filter(Boolean).map((s) => {
  const m = /^\[\[\.\.\.(.+)\]\]$/.exec(s); if (m) return { kind: 'optrest' as const, name: m[1]! };
  const r = /^\[\.\.\.(.+)\]$/.exec(s); if (r) return { kind: 'rest' as const, name: r[1]! };
  const d = /^\[(.+)\]$/.exec(s); if (d) return { kind: 'dyn' as const, name: d[1]! };
  return { kind: 'static' as const, name: s };
});

/** Split "/a/b?x=1#top" into a clean path and its query. */
export function splitPath(raw: string): { path: string; query: Record<string, string>; hash: string } {
  const [noHash = '', hash = ''] = raw.split('#');
  const [p = '', q = ''] = noHash.split('?');
  const path = '/' + p.split('/').filter(Boolean).map(decodeURIComponent).join('/');
  const query: Record<string, string> = {};
  for (const kv of q.split('&').filter(Boolean)) { const [k = '', v = ''] = kv.split('='); query[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' ')); }
  return { path, query, hash };
}

function match(ps: Part[], segs: string[]): Record<string, string> | null {
  const params: Record<string, string> = {};
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i]!;
    if (p.kind === 'rest') { if (segs.length <= i) return null; params[p.name] = segs.slice(i).join('/'); return params; }
    if (p.kind === 'optrest') { params[p.name] = segs.slice(i).join('/'); return params; }
    if (segs[i] === undefined) return null;
    if (p.kind === 'dyn') params[p.name] = segs[i]!; else if (p.name !== segs[i]) return null;
  }
  return segs.length === ps.length ? params : null;
}

/** Most specific pattern first: more static segments, then fewer catch-alls. */
const rank = (ps: Part[]) => ps.reduce((n, p) => n + (p.kind === 'static' ? 100 : p.kind === 'dyn' ? 10 : 0), 0) - (ps.some((p) => p.kind === 'rest' || p.kind === 'optrest') ? 5 : 0);

export function resolve(map: ParityMap, raw: string): Resolved | null {
  const { path, query, hash } = splitPath(raw);
  const segs = path.split('/').filter(Boolean);
  const cands = Object.entries(map).filter(([, v]) => !v.startsWith('none:')).map(([pattern, screen]) => ({ pattern, screen, ps: parts(pattern) })).sort((a, b) => rank(b.ps) - rank(a.ps));
  for (const c of cands) { const params = match(c.ps, segs); if (params) return { screen: c.screen, pattern: c.pattern, params, path, query, hash }; }
  return null;
}
/** True for a link the app must not open as a page (a web address): it opens a native screen or a phone, mail or map intent. */
export const isExternal = (to: string) => /^(https?:)?\/\//i.test(to);
export const isIntent = (to: string) => /^(tel|mailto|sms|geo):/i.test(to);
/** The app's own screens. The site has no page for them: its settings live in the phone's browser and its chat is a window on every page. */
export const LOCAL: ParityMap = { '/app/settings': 'Settings', '/app/chat': 'LiveChat', '/app/report-bug': 'ReportBug' };
