// REQ-094: how a slice adds /api/m/v1 routes without touching the main route file. A slice exports Handler[] from its own file
// under modules/ and lists it in modules/index.ts. The route file resolves who is calling, rate limits, and runs the handler.
export type Auth = 'public' | 'seller' | 'staff';
export class MobileError extends Error {
  code: 'auth' | 'not_found' | 'refused' | 'rate' | 'bad_request';
  status: number;
  constructor(message: string, code: 'auth' | 'not_found' | 'refused' | 'rate' | 'bad_request' = 'refused', status = 422) { super(message); this.code = code; this.status = status; }
}
export interface Ctx {
  params: Record<string, string>;
  query: URLSearchParams;
  body: unknown;
  /** Set for auth 'staff': the staff member the phone key belongs to. */
  staff: { staff_id: string; key_id: string; scope: 'read' | 'write' } | null;
  /** Set for auth 'seller': the signed-in seller. */
  seller: { id: string; email: string; name: string | null } | null;
  /** The database door as this staff member (their role is checked in the database, as on the site). */
  asStaff: <T = Record<string, unknown>>(call: 'staff_read' | 'staff_do' | 'admin_read' | 'admin_do', name: string, p?: Record<string, unknown>) => Promise<T>;
  /** The request headers (lower-case names), for a token that must not travel in the body. */
  headers: Headers;
  /** True when the request carries a valid short-lived elevation token for this phone key (modules/elevate.ts). Money-out handlers need it. */
  elevated: boolean;
}
export interface Handler {
  method: 'GET' | 'POST';
  /** "/content", "/seller/sales/:id", "/staff/leads/:id/note". `*name` as the last segment takes the rest of the path. */
  pattern: string;
  auth: Auth;
  perMinute: number;
  write?: boolean;
  /** Needs an elevation token as well as the write key (money out). */
  elevate?: boolean;
  run: (c: Ctx) => Promise<unknown>;
}

/** Match a concrete path to a handler pattern; null when it does not fit. Pure, unit tested. */
export function matchPattern(pattern: string, path: string): Record<string, string> | null {
  const want = pattern.split('/').filter(Boolean), got = path.split('/').filter(Boolean);
  const params: Record<string, string> = {};
  for (let i = 0; i < want.length; i++) {
    const w = want[i]!;
    if (w.startsWith('*')) { if (got.length <= i) return null; params[w.slice(1)] = got.slice(i).map(decodeURIComponent).join('/'); return params; }
    if (got[i] === undefined) return null;
    if (w.startsWith(':')) { const v = decodeURIComponent(got[i]!); if (!/^[\w.\-@+ ]{1,200}$/.test(v)) return null; params[w.slice(1)] = v; }
    else if (w !== got[i]) return null;
  }
  return got.length === want.length ? params : null;
}
