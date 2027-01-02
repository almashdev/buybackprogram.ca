// A short-lived link to one company PDF for the app's native viewer. The viewer opens a plain https address, so the address
// carries a signed token instead of the phone key. Pure (the secret is passed in) so it is unit tested. A token names one
// staff member and one file, and lasts ten minutes. The route re-checks the role and reads the data as that person.
import { createHmac, timingSafeEqual } from 'node:crypto';

export const PDF_SECONDS = 2 * 60;
const MIN_SECRET = 32;
export type PdfWhat = { k: 'statement'; month: string } | { k: 'sale_file'; id: string } | { k: 'invoice'; id: string; version?: 'draft' } | { k: 'partner_statement'; id: string } | { k: 'accounting'; view: string; from?: string; to?: string; account?: string };
const sign = (body: string, secret: string) => createHmac('sha256', secret).update(body).digest('base64url');
const MONTH = /^\d{4}-\d{2}-01$/, DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The file a person asked for, cleaned; null when it is not one we make. */
export function readPdfWhat(b: unknown): PdfWhat | null {
  const o = b && typeof b === 'object' ? (b as Record<string, unknown>) : {};
  const s = (k: string) => (typeof o[k] === 'string' ? (o[k] as string) : '');
  if (o.kind === 'statement') return MONTH.test(s('month')) ? { k: 'statement', month: s('month') } : null;
  if (o.kind === 'sale_file') return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(s('id')) ? { k: 'sale_file', id: s('id') } : null;
  if (o.kind === 'partner_statement') return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(s('id')) ? { k: 'partner_statement', id: s('id') } : null;
  if (o.kind === 'invoice') return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(s('id')) ? { k: 'invoice', id: s('id'), ...(s('version') === 'draft' ? { version: 'draft' as const } : {}) } : null;
  if (o.kind === 'accounting') {
    const view = s('view');
    if (!/^[a-z_]{1,20}$/.test(view)) return null;
    return { k: 'accounting', view, ...(DAY.test(s('from')) ? { from: s('from') } : {}), ...(DAY.test(s('to')) ? { to: s('to') } : {}), ...(/^\d{4}$/.test(s('account')) ? { account: s('account') } : {}) };
  }
  return null;
}

/** A signed token for this person and file, or null when the secret is missing or too short. */
export function signPdf(staffId: string, what: PdfWhat, secret: string, nowMs = Date.now()): string | null {
  if (secret.length < MIN_SECRET) return null;
  const body = Buffer.from(JSON.stringify({ s: staffId, w: what, e: Math.floor(nowMs / 1000) + PDF_SECONDS })).toString('base64url');
  return `${body}.${sign(body, secret)}`;
}

/** The person and file in an untampered, unexpired token; null otherwise. */
export function checkPdf(token: string | null, secret: string, nowMs = Date.now()): { staffId: string; what: PdfWhat } | null {
  if (!token || secret.length < MIN_SECRET || token.length > 800) return null;
  const [body, mac, extra] = token.split('.');
  if (!body || !mac || extra !== undefined) return null;
  const want = Buffer.from(sign(body, secret)), got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const c = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as { s?: unknown; w?: unknown; e?: unknown };
    if (typeof c.s !== 'string' || typeof c.e !== 'number' || c.e <= Math.floor(nowMs / 1000)) return null;
    const what = readPdfWhat(c.w && typeof c.w === 'object' ? { ...(c.w as object), kind: (c.w as { k?: string }).k } : null);
    return what ? { staffId: c.s, what } : null;
  } catch { return null; }
}
