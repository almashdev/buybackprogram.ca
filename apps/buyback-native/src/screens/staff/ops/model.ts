// The staff pages as the server sends them (src/features/mobile/modules/staff-ops-model.ts, the same shape). Pure types and
// two small pure helpers, so they run under node --test.
export type Tone = 'ok' | 'warn' | 'bad' | 'quiet';
export type FieldKind = 'text' | 'long' | 'money' | 'int' | 'date' | 'pick' | 'bool';
export interface Field { key: string; label: string; kind: FieldKind; required?: boolean; options?: Array<{ value: string; label: string }>; value?: string; hint?: string }
export interface Act { name: string; label: string; kind?: 'primary' | 'quiet' | 'danger'; confirm?: string; done: string; values?: Record<string, string | number | boolean>; fields?: Field[]; admin?: true; /** Moves money out: Face ID and the authenticator code first, then /staff/ops/money/do. */ money?: true }
export interface Img { id: string; alt: string; shop?: boolean }
export interface Item { key: string; title: string; lines?: string[]; badges?: Array<{ text: string; tone: Tone }>; to?: string; acts?: Act[]; images?: Img[]; photoFor?: string; /** the most photos it may have */ photoMax?: number; /** an expense that may get a receipt, and the one it has */ receipt?: { expense: string; doc?: { id: string; pdf: boolean } } }
export type Block =
  | { t: 'tiles'; items: Array<{ k: string; v: string; warn?: boolean }> }
  | { t: 'kv'; title?: string; rows: Array<[string, string]> }
  | { t: 'text'; title?: string; text: string }
  | { t: 'note'; kind: 'ok' | 'warn' | 'bad'; text: string }
  | { t: 'list'; title: string; empty: string; warn?: boolean; items: Item[] }
  | { t: 'table'; title: string; head: string[]; rows: string[][]; empty: string }
  | { t: 'form'; title: string; intro?: string; act: Act }
  | { t: 'images'; title: string; empty: string; images: Img[] };
export interface Page {
  title: string; purpose?: string;
  tabs?: { param: string; current: string; items: Array<{ value: string; label: string }> };
  share?: Array<{ label: string; filename: string; text: string }>;
  pdfs?: Array<{ label: string; title: string; what: Record<string, string> }>;
  primary?: string;
  blocks: Block[];
}

/** The page address with its query ("/staff/ops/page/money?month=2026-12-01"). */
export function pagePath(name: string, q: Record<string, string | undefined>): string {
  const p = Object.entries(q).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v!)}`);
  return `/staff/ops/page/${encodeURIComponent(name)}${p.length ? `?${p.join('&')}` : ''}`;
}
/** Keep the blocks that have something matching the search words; a list or table keeps only its matching rows. */
export function filterBlocks(blocks: Block[], search: string): Block[] {
  const s = search.trim().toLowerCase();
  if (!s) return blocks;
  const hit = (...t: Array<string | undefined>) => t.join(' ').toLowerCase().includes(s);
  const out: Block[] = [];
  for (const b of blocks) {
    if (b.t === 'list') { const items = b.items.filter((i) => hit(i.title, ...(i.lines ?? []))); if (items.length) out.push({ ...b, items }); }
    else if (b.t === 'table') { const rows = b.rows.filter((r) => hit(...r)); if (rows.length) out.push({ ...b, rows }); }
  }
  return out;
}
/** The values to send for an action: its fixed values, then what the person typed (an empty choice is left out). */
export function actValues(a: Act, typed: Record<string, string | boolean>): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = { ...(a.values ?? {}) };
  for (const f of a.fields ?? []) { const v = typed[f.key]; if (v !== undefined && v !== '') out[f.key] = v; }
  return out;
}
/** The first required field still empty, as a sentence, or null. */
export function missing(a: Act, typed: Record<string, string | boolean>): string | null {
  for (const f of a.fields ?? []) if (f.required && f.kind !== 'bool' && !String(typed[f.key] ?? '').trim()) return `Fill in: ${f.label}`;
  return null;
}
/** Where an action goes: a money action uses its own route, which needs the five minute token. */
export const doPath = (a: Act) => (a.money ? '/staff/ops/money/do' : a.admin ? '/staff/ops/admin/do' : '/staff/ops/do');
