// The BuyBack API client (server contract: src/features/mobile/contract.ts in the site). Pure TypeScript: no React Native
// import, so it runs under node --test. The staff phone key is passed in; storage is session.ts's job.

import { createClient, query, seg as segOf, type Answer, type ApiError } from '@almash/kit/native-app/api-core';
export { query };
export type { Answer, ApiError };
export const API_VERSION = 1;

export interface Meta { version: number; min_build: number; site: string; name: string; phone: string | null; email: string | null; payout_time: string | null; payout_methods: string | null; quote_valid_days: number | null; help: string; privacy: string; terms: string; sell: string; account: string }
export interface Model { slug: string; name: string; storages: string[] }
export interface DeviceType { id: string; name: string; plural: string; models: Model[] }
export interface Condition { id: string; label: string; summary: string }
export interface Catalogue { types: DeviceType[]; conditions: Condition[]; bulk_threshold: number; quote_valid_days: number }
export interface Quote { ask_us: boolean; quote_id: string | null; unit_price_cents: number | null; quantity: number; valid_until: string | null; model_name: string | null; storage: string | null; condition: string | null; carrier_locked: boolean }
export interface Choice { id: string; label: string; outcome: string }
export interface Item { key: string; section: string; label: string; help: string | null; widget: string | null; choices: Choice[] | null; blocking?: boolean; photo?: 'never' | 'on_fail' | 'always'; scale?: boolean; mirrors?: string | null }
export interface Result { outcome: string | null; choice: string | null }
export interface StaffResult extends Result { value?: { text?: string; number?: string }; skip_reason?: string | null; doc_ids?: string[]; scale_shown?: boolean; retested?: boolean }
export interface GradeLine { key: string; label: string; found?: string; reason?: string; here?: string }
export interface TestGrade { overall: string | null; zones?: Record<string, string>; blocked?: GradeLine[]; drivers?: GradeLine[]; failed?: GradeLine[]; skipped?: GradeLine[]; differences?: GradeLine[]; counts?: { pass: number; fail: number; skipped: number } }
export interface SelfTest { status: string; model_name: string | null; os: string | null; items: Item[]; results: Record<string, Result>; grade: unknown }
export interface SaleRow { id: string; code: string; status: string; title: string | null; quantity: number; received_at: string | null; next: string | null }
export interface Board { coming: SaleRow[]; bench: SaleRow[]; checks: SaleRow[]; returns: SaleRow[] }
export interface SaleDevice { id: string; n: number; model_name: string | null; storage: string | null; quoted_condition: string | null; imei: string | null; serial: string | null }
export interface Sale { id: string; code: string; status: string; title: string | null; quantity: number; devices: SaleDevice[] }
export interface IntakeTest { device: { id: string; n: number; model_name: string | null; storage: string | null; quoted: string | null; unit_cents?: number | null; final_unit_cents?: number | null; graded_at?: string | null; accessory_cut_cents?: number | null }; sale: { id: string; code: string; status: string; box?: boolean; charger?: boolean }; run: { id: string; status: string } | null; items: Item[]; results: Record<string, StaffResult>; os: string | null; self: { status: string; grade: TestGrade; results: Record<string, { outcome: string }> } | null; missing: Array<{ key: string; label: string; section: string; need: string }>; grade: TestGrade | null }
export interface Mark { item: string; outcome?: 'pass' | 'fail' | 'skipped' | 'unsupported'; choice?: string; skip_reason?: string; text?: string; number?: string; value?: { manual: true }; doc_ids?: string[]; scale_shown?: boolean; retested?: boolean }

type Fetch = Parameters<typeof createClient>[4] & {};
/** fetch that gives up after `ms`, so a stalled connection ends in "No connection" and never in a spinner that stays. */
export function timedFetch(ms = 25_000, f: (url: string, init: RequestInit) => Promise<Response> = (u, i) => fetch(u, i)): Fetch {
  return (async (url: string, init: RequestInit) => {
    const stop = new AbortController(); const t = setTimeout(() => stop.abort(), ms);
    try { const r = await f(url, { ...init, signal: stop.signal }); const body: unknown = await r.json().catch(() => null); return { status: r.status, json: async () => body }; } finally { clearTimeout(t); }
  }) as unknown as Fetch;
}
/** Where a saved key or session token lives (null when the person is signed out). */
export interface KeyStore { get(): Promise<string | null> }
export type Audience = 'public' | 'seller' | 'staff';
const AUTH_TEXT: Record<'seller' | 'staff', string> = { staff: 'Sign in with your phone key.', seller: 'Sign in to see this.' };

export function createApi(base: string, build: number, store: KeyStore, f?: Fetch, sellerStore: KeyStore = { get: async () => null }) {
  const client = (src: KeyStore | null) => createClient(base, build, 'x-buyback-build', () => (src ? src.get() : Promise.resolve(null)), f);
  const clients = { public: client(null), staff: client(store), seller: client(sellerStore) };
  const stores: Record<'seller' | 'staff', KeyStore> = { staff: store, seller: sellerStore };
  // Extra request headers (the money-out token) go through a one-off client whose fetch adds them; the shared clients stay as they are.
  const withHeaders = (src: KeyStore, extra: Record<string, string>) => createClient(base, build, 'x-buyback-build', () => src.get(), ((url: string, init: { headers: Record<string, string> }) => ((f ?? fetch) as (u: string, i: unknown) => ReturnType<NonNullable<Fetch>>)(url, { ...init, headers: { ...init.headers, ...extra } })) as Fetch);
  async function call<T>(auth: Audience, method: 'GET' | 'POST', path: string, body?: unknown, headers?: Record<string, string>): Promise<Answer<T>> {
    if (auth !== 'public' && !(await stores[auth].get())) return { ok: false, code: 'auth', error: AUTH_TEXT[auth] };
    if (headers && auth !== 'public') return method === 'GET' ? withHeaders(stores[auth], headers).get<T>(path) : withHeaders(stores[auth], headers).post<T>(path, body);
    return method === 'GET' ? clients[auth].get<T>(path) : clients[auth].post<T>(path, body);
  }
  const seg = segOf;
  return {
    /** Any route of the server contract: the screens added for REQ-094 use these. */
    get: <T>(auth: Audience, path: string) => call<T>(auth, 'GET', path),
    post: <T>(auth: Audience, path: string, body: unknown = {}, headers?: Record<string, string>) => call<T>(auth, 'POST', path, body, headers),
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
