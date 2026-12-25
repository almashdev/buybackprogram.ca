// The native app's API, version 1 (/api/m/v1). One list of routes, shared by the route handler, the contract test and the
// app (apps/buyback-native/src/api.ts mirrors these names). Pure code: no server or database import, so it runs in unit
// tests and can be read by the app build.
//
// Two kinds of person use the app, and neither signs in with a cookie (so a cross-site page cannot ride a browser session):
//  - a seller needs no account: a quote is public (rate limited), and a device self-test is opened by its own link token
//    (32 hex characters, one test of one phone, nothing else);
//  - Staff use a phone key, which each person makes on My account ("bbk_" and 64 hex characters).
//    It acts as that one staff member inside their role; only a key that may write can receive a device or save a check.

export const MOBILE_API_VERSION = 1;
export const READ_ONLY_KEY = 'This phone key is read only. Make a new one on the website: Help, My account.';
/** Why a phone key was turned away. Only a key that is no longer good signs the phone out: a busy minute or the switch in Settings must not. */
export const keyRefusal = (a: { status: number; message: string } | null): [string, 'auth' | 'rate' | 'refused', number] =>
  a?.status === 429 ? ['Too many calls this minute. Wait a little and try again.', 'rate', 429] : a?.status === 403 ? [a.message, 'refused', 403] : ['Sign in again with your phone key.', 'auth', 401];

/** An answer as JSON. A time ends in "p.m.", so a sentence that ends with one must not get a second full stop. */
export const answerJson = (v: unknown): string => JSON.stringify(v).replace(/\b([ap]\.m\.)\.(?!\.)/g, '$1');
/** The oldest app build this server still serves; an older app shows "Update BuyBack" (the store link). */
export const MOBILE_MIN_BUILD = 1;

export type Who = 'public' | 'staff';
export interface MobileRoute { method: 'GET' | 'POST'; path: string; auth: Who; perMinute: number; write?: boolean; what: string }

export const MOBILE_ROUTES: readonly MobileRoute[] = [
  { method: 'GET', path: '/meta', auth: 'public', perMinute: 60, what: 'API version, oldest supported build, site facts' },
  { method: 'GET', path: '/catalogue', auth: 'public', perMinute: 60, what: 'Device types, models, storage sizes and conditions' },
  { method: 'POST', path: '/quote', auth: 'public', perMinute: 20, what: 'The price-table quote for a model, storage and condition' },
  { method: 'GET', path: '/self-test/:id', auth: 'public', perMinute: 60, what: 'The seller self-test for one phone (by its link token)' },
  { method: 'POST', path: '/self-test/:id/answer', auth: 'public', perMinute: 60, what: 'One answer of the self-test' },
  { method: 'POST', path: '/self-test/:id/finish', auth: 'public', perMinute: 10, what: 'End the self-test and send the results' },
  { method: 'GET', path: '/staff/intake', auth: 'staff', perMinute: 60, what: 'The Intake board: coming, bench, IMEI checks, returns' },
  { method: 'POST', path: '/staff/intake/receive', auth: 'staff', perMinute: 30, write: true, what: 'Receive a device by its sale code' },
  { method: 'GET', path: '/staff/sales/:id', auth: 'staff', perMinute: 60, what: 'One sale: its devices (no seller contact details)' },
  { method: 'GET', path: '/staff/devices/:id/test', auth: 'staff', perMinute: 120, what: 'The intake checklist for one device, with the answers so far' },
  { method: 'POST', path: '/staff/devices/:id/test/start', auth: 'staff', perMinute: 20, write: true, what: 'Start the intake checklist' },
  { method: 'POST', path: '/staff/devices/:id/test/save', auth: 'staff', perMinute: 120, write: true, what: 'Save one check' },
  { method: 'POST', path: '/staff/devices/:id/test/finish', auth: 'staff', perMinute: 20, write: true, what: 'Finish the intake checklist' },
  { method: 'POST', path: '/staff/push', auth: 'staff', perMinute: 20, what: 'Turn phone alerts on for this phone (its Firebase token)' },
  { method: 'POST', path: '/staff/push/remove', auth: 'staff', perMinute: 20, what: 'Turn phone alerts off for this phone' },
  { method: 'POST', path: '/staff/push/test', auth: 'staff', perMinute: 6, what: 'Send a test alert to this staff member\'s phones' }
] as const;

/** A uuid, a sale code or a 32-character test token: letters, digits and dashes, at most 64 characters. */
const ID = /^[A-Za-z0-9-]{1,64}$/;

export function matchRoute(method: string, path: string): { route: MobileRoute; id: string | null } | null {
  const segs = path.replace(/\/+$/, '').split('/').filter(Boolean);
  if (segs.length === 0 || segs.length > 5) return null;
  for (const r of MOBILE_ROUTES) {
    if (r.method !== method.toUpperCase()) continue;
    const want = r.path.split('/').filter(Boolean);
    if (want.length !== segs.length) continue;
    let id: string | null = null, ok = true;
    for (let i = 0; i < want.length; i++) {
      if (want[i] === ':id') { if (!ID.test(segs[i]!)) { ok = false; break; } id = segs[i]!; }
      else if (want[i] !== segs[i]) { ok = false; break; }
    }
    if (ok) return { route: r, id };
  }
  return null;
}

/** The phone key from an Authorization header: "bbk_" and 64 hex characters, else null. */
export function bearerKey(h: string | null | undefined): string | null { const m = /^Bearer (bbk_[0-9a-f]{64})$/i.exec((h ?? '').slice(0, 80)); return m ? m[1]! : null; }

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const TEST_TOKEN = /^[0-9a-f]{32}$/;
const obj = (b: unknown): Record<string, unknown> => (b && typeof b === 'object' ? (b as Record<string, unknown>) : {});
const s = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

export interface QuoteBody { model: string; storage: string; condition: string; carrier_locked: boolean; quantity: number }
export function readQuote(b: unknown): { ok: true; v: QuoteBody } | { ok: false; message: string } {
  const o = obj(b); const model = s(o.model, 80), storage = s(o.storage, 8), condition = s(o.condition, 12);
  if (!/^[a-z0-9-]{2,80}$/.test(model) || !/^[0-9]{1,4}(GB|TB)$/.test(storage) || !/^(like-new|good|fair|broken)$/.test(condition)) return { ok: false, message: 'Choose the model, storage and condition.' };
  const q = typeof o.quantity === 'number' && Number.isInteger(o.quantity) ? Math.min(Math.max(o.quantity, 1), 9999) : 1;
  return { ok: true, v: { model, storage, condition, carrier_locked: o.carrier_locked === true, quantity: q } };
}

const OUT = ['pass', 'fail', 'skipped', 'unsupported'] as const;
export interface Answer { item: string; outcome: (typeof OUT)[number] | null; choice: string | null; value: Record<string, string | number | boolean>; skip_reason: string | null; doc_ids: string[] | null; scale_shown: boolean; retested: boolean }
/** One answer of a test, self or staff: the item, how it went (an outcome or one of the item's choices), a small value and a skip reason. */
export function readAnswer(b: unknown): { ok: true; v: Answer & { text: string; number: string } } | { ok: false; message: string } {
  const o = obj(b); const item = s(o.item, 50); const choice = s(o.choice, 30); const outcome = s(o.outcome, 12);
  if (!/^[a-z][a-z0-9_]{1,49}$/.test(item)) return { ok: false, message: 'That check was not found.' };
  if (outcome && !(OUT as readonly string[]).includes(outcome)) return { ok: false, message: 'Say how the test went.' };
  if (choice && !/^[a-z0-9_]{1,30}$/.test(choice)) return { ok: false, message: 'Say how the test went.' };
  if (!outcome && !choice) return { ok: false, message: 'Say how the test went.' };
  const value: Answer['value'] = {};
  const v = obj(o.value);
  if (v.manual === true) value.manual = true;
  const text = s(o.text, 80), number = s(o.number, 8);
  return { ok: true, v: { item, outcome: (outcome || null) as Answer['outcome'], choice: choice || null, value, skip_reason: s(o.skip_reason, 300) || null, text, number,
    doc_ids: Array.isArray(o.doc_ids) ? o.doc_ids.filter((d): d is string => typeof d === 'string' && UUID.test(d)).slice(0, 12) : null, scale_shown: o.scale_shown === true, retested: o.retested === true } };
}
/** A phone's alert registration: its Firebase token, the platform and a short device name. */
export function readPush(b: unknown): { ok: true; v: { token: string; platform: 'ios' | 'android'; device: string } } | { ok: false; message: string } {
  const o = obj(b); const token = s(o.token, 4096);
  if (token.length < 20) return { ok: false, message: 'This phone did not give an alert address. Try again.' };
  return { ok: true, v: { token, platform: o.platform === 'android' ? 'android' : 'ios', device: s(o.device, 80) || 'Phone' } };
}
export const readCode = (b: unknown): string | null => { const c = s(obj(b).code, 20).toUpperCase(); return /^BB-[A-Z0-9]{4,12}$/.test(c) ? c : null; };

export type MobileAnswer<T> = { ok: true; data: T } | { ok: false; error: string; code: 'auth' | 'not_found' | 'refused' | 'rate' | 'bad_request' | 'update_app' };
