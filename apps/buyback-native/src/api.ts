// The BuyBack API client (server contract: src/features/mobile/contract.ts in the site). Pure TypeScript: no React Native
// import, so it runs under node --test. The staff phone key is passed in; storage is session.ts's job.

export const API_VERSION = 1;
export type ApiError = { ok: false; error: string; code: 'auth' | 'not_found' | 'refused' | 'rate' | 'bad_request' | 'update_app' | 'offline' };
export type Answer<T> = { ok: true; data: T } | ApiError;

export interface Meta { version: number; min_build: number; site: string; name: string; phone: string | null; email: string | null; payout_time: string | null; payout_methods: string | null; quote_valid_days: number | null; help: string; privacy: string; terms: string; sell: string; account: string }
export interface Model { slug: string; name: string; storages: string[] }
export interface DeviceType { id: string; name: string; plural: string; models: Model[] }
export interface Condition { id: string; label: string; summary: string }
export interface Catalogue { types: DeviceType[]; conditions: Condition[]; bulk_threshold: number; quote_valid_days: number }
export interface Quote { ask_us: boolean; quote_id: string | null; unit_price_cents: number | null; quantity: number; valid_until: string | null; model_name: string | null; storage: string | null; condition: string | null; carrier_locked: boolean }
export interface Choice { id: string; label: string; outcome: string }
export interface Item { key: string; section: string; label: string; help: string | null; widget: string | null; choices: Choice[] | null; blocking?: boolean }
export interface Result { outcome: string | null; choice: string | null }
export interface SelfTest { status: string; model_name: string | null; os: string | null; items: Item[]; results: Record<string, Result>; grade: unknown }
export interface SaleRow { id: string; code: string; status: string; title: string | null; quantity: number; received_at: string | null; next: string | null }
export interface Board { coming: SaleRow[]; bench: SaleRow[]; checks: SaleRow[]; returns: SaleRow[] }
export interface SaleDevice { id: string; n: number; model_name: string | null; storage: string | null; quoted_condition: string | null; imei: string | null; serial: string | null }
export interface Sale { id: string; code: string; status: string; title: string | null; quantity: number; devices: SaleDevice[] }
export interface IntakeTest { device: { id: string; n: number; model_name: string | null; storage: string | null; quoted: string | null }; sale: { id: string; code: string; status: string }; run: { id: string; status: string } | null; items: Item[]; results: Record<string, Result & { skip_reason?: string | null }>; missing: unknown[]; grade: unknown }
export interface Mark { item: string; outcome?: 'pass' | 'fail' | 'skipped' | 'unsupported'; choice?: string; skip_reason?: string; text?: string; number?: string; value?: { manual: true } }

type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<{ status: number; json: () => Promise<unknown> }>;
/** Where the staff phone key lives (null when the person is a seller or signed out). */
export interface KeyStore { get(): Promise<string | null> }

export function createApi(base: string, build: number, store: KeyStore, f: Fetch = fetch as unknown as Fetch) {
  async function call<T>(auth: 'public' | 'staff', method: 'GET' | 'POST', path: string, body?: unknown): Promise<Answer<T>> {
    const headers: Record<string, string> = { accept: 'application/json', 'x-buyback-build': String(build) };
    if (auth === 'staff') { const k = await store.get(); if (!k) return { ok: false, code: 'auth', error: 'Sign in with your phone key.' }; headers.authorization = `Bearer ${k}`; }
    if (body !== undefined) headers['content-type'] = 'application/json';
    try {
      const r = await f(`${base}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
      const j = (await r.json().catch(() => null)) as Answer<T> | null;
      if (j && typeof j === 'object' && 'ok' in j) return j;
      return { ok: false, code: 'refused', error: 'Something went wrong. Try again.' };
    } catch {
      return { ok: false, code: 'offline', error: 'No connection. Check your signal and try again.' };
    }
  }
  const seg = (s: string) => encodeURIComponent(s);
  return {
    meta: () => call<Meta>('public', 'GET', '/meta'),
    catalogue: () => call<Catalogue>('public', 'GET', '/catalogue'),
    quote: (q: { model: string; storage: string; condition: string; carrier_locked: boolean; quantity: number }) => call<Quote>('public', 'POST', '/quote', q),
    selfTest: (token: string) => call<SelfTest>('public', 'GET', `/self-test/${seg(token)}`),
    selfAnswer: (token: string, m: Mark) => call<{ ok: boolean }>('public', 'POST', `/self-test/${seg(token)}/answer`, m),
    selfFinish: (token: string) => call<Record<string, unknown>>('public', 'POST', `/self-test/${seg(token)}/finish`, {}),
    board: () => call<Board>('staff', 'GET', '/staff/intake'),
    receive: (code: string) => call<Record<string, unknown>>('staff', 'POST', '/staff/intake/receive', { code }),
    sale: (id: string) => call<Sale>('staff', 'GET', `/staff/sales/${seg(id)}`),
    test: (device: string) => call<IntakeTest>('staff', 'GET', `/staff/devices/${seg(device)}/test`),
    testStart: (device: string) => call<Record<string, unknown>>('staff', 'POST', `/staff/devices/${seg(device)}/test/start`, {}),
    testSave: (device: string, m: Mark) => call<Record<string, unknown>>('staff', 'POST', `/staff/devices/${seg(device)}/test/save`, m),
    testFinish: (device: string) => call<Record<string, unknown>>('staff', 'POST', `/staff/devices/${seg(device)}/test/finish`, {}),
    pushRegister: (token: string, platform: 'ios' | 'android', device: string) => call<Record<string, unknown>>('staff', 'POST', '/staff/push', { token, platform, device }),
    pushRemove: (token: string | null) => call<Record<string, unknown>>('staff', 'POST', '/staff/push/remove', { token }),
    pushTest: () => call<Record<string, unknown>>('staff', 'POST', '/staff/push/test', {})
  };
}
export type Api = ReturnType<typeof createApi>;

/** Money in cents as the site shows it (CAD). */
export const money = (cents: number | null) => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format((cents ?? 0) / 100);
/** "label_sent" as words. */
export const words = (s: string) => { const t = s.replace(/_/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };
/** A staff phone key as the Admin makes it: "bbk_" and 64 hex characters. */
export const isKey = (s: string) => /^bbk_[0-9a-f]{64}$/.test(s.trim());
/** A sale code like BB-7K3M9Q, from typed or scanned text (a scanned link ending in the code works too), or null. */
export function saleCode(s: string): string | null { const m = /BB-[A-Z0-9]{4,12}/.exec(s.toUpperCase()); return m ? m[0] : null; }
/** The self-test link token from https://buybackprogram.ca/test/<32 hex> or buyback://test/<32 hex>, or null. */
export function testToken(url: string): string | null { const m = /^(?:https:\/\/buybackprogram\.ca|buyback:\/)\/test\/([0-9a-f]{32})(?:[/?#]|$)/.exec(url); return m ? m[1]! : null; }
/** Items grouped by section, in order. */
export function bySection(items: Item[]): Array<{ section: string; items: Item[] }> {
  const out: Array<{ section: string; items: Item[] }> = [];
  for (const i of items) { const g = out.find((x) => x.section === i.section); if (g) g.items.push(i); else out.push({ section: i.section, items: [i] }); }
  return out;
}
/** The items still without an answer. */
export const unanswered = (items: Item[], results: Record<string, unknown>) => items.filter((i) => !results[i.key]);
