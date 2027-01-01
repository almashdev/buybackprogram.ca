import { amountText } from '@almash/kit/native-app/typing';
// The Admin and investor page model the server sends (mirror of src/features/mobile/modules/admin-shape.ts in the site).
// Pure types and small pure helpers: no React Native import, so it runs under node --test.
export type Tone = 'ok' | 'warn' | 'bad' | 'muted';
export interface Opt { value: string; label: string }
export interface Field { name: string; label: string; kind?: 'text' | 'long' | 'number' | 'money' | 'pick' | 'bool' | 'time' | 'email' | 'pdf'; options?: Opt[]; value?: string | number | boolean; hint?: string; required?: boolean; max?: number }
export interface Act { key: string; label: string; hidden?: Record<string, string | number | boolean>; fields?: Field[]; confirm?: string; done?: string; show?: string; danger?: boolean; /** Moves money out or sends to many people: Face ID and the authenticator code first, then /admin/money/do. */ money?: true }
export interface Row { doc?: { item: string; kind: 'pdf' | 'link' }; title: string; lines?: string[]; badge?: { text: string; tone: Tone }; to?: string; acts?: Act[] }
export type Block =
  | { t: 'tiles'; items: Array<{ k: string; v: string; warn?: boolean; to?: string }> }
  | { t: 'p'; text: string }
  | { t: 'kv'; rows: Array<[string, string]> }
  | { t: 'rows'; empty: string; rows: Row[] }
  | { t: 'form'; id: string; act: Act }
  | { t: 'btn'; act: Act }
  | { t: 'note'; kind: 'ok' | 'warn' | 'bad'; text: string }
  | { t: 'card'; title: string; warn?: boolean; blocks: Block[] };
export interface AdminPage { title: string; purpose?: string; blocks: Block[] }

/** The values a form starts with: each field's own value, else empty (a switch starts off). */
export function initial(fields: Field[] = []): Record<string, string | boolean> {
  const v: Record<string, string | boolean> = {};
  for (const f of fields) v[f.name] = f.kind === 'bool' ? f.value === true : f.value === undefined ? (f.kind === 'pick' ? (f.options?.[0]?.value ?? '') : '') : String(f.value);
  return v;
}
/** What is missing before a form may send: the labels of required fields left empty. */
export function missing(fields: Field[] = [], v: Record<string, string | boolean>, hasFile = false): string[] {
  const gaps = fields.filter((f) => f.required && f.kind !== 'bool' && f.kind !== 'pdf' && String(v[f.name] ?? '').trim() === '').map((f) => f.label);
  // a PDF field is met by a chosen file, or by a link when the form also has a link box
  const pdf = fields.find((f) => f.kind === 'pdf');
  if (pdf && !hasFile && !(fields.some((f) => f.name === 'link_url') && String(v.link_url ?? '').trim() !== '')) gaps.push(pdf.label);
  return gaps;
}
/** Values to send: the page's hidden values, then the typed fields (a number field is sent as a number for a setting). */
export function payload(a: Act, v: Record<string, string | boolean>): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = { ...(a.hidden ?? {}) };
  for (const f of a.fields ?? []) {
    const x = v[f.name]; if (x === undefined || f.kind === 'pdf') continue;
    if (a.key === 'setting_set' && f.kind === 'number') { const n = Number(amountText(String(x))); out[f.name] = Number.isFinite(n) ? n : String(x); }
    else out[f.name] = x;
  }
  return out;
}
/** The body of POST /admin/investor/upload: the page's hidden values and the typed text (never the link box), then the file. */
export function uploadBody(a: Act, v: Record<string, string | boolean>, name: string, data: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, x] of Object.entries(payload(a, v))) if (typeof x === 'string' && x !== '' && k !== 'link_url') out[k] = x;
  return { ...out, name, data };
}
/** True when a row matches a search text (title and lines, any case). */
export const rowMatches = (r: Row, q: string): boolean => !q.trim() || [r.title, ...(r.lines ?? [])].join(' ').toLowerCase().includes(q.trim().toLowerCase());
/** The page with only the rows that match; a card left with no row is dropped while searching. */
export function filterBlocks(blocks: Block[], q: string): Block[] {
  if (!q.trim()) return blocks;
  const out: Block[] = [];
  for (const b of blocks) {
    if (b.t === 'rows') { const rows = b.rows.filter((r) => rowMatches(r, q)); if (rows.length) out.push({ ...b, rows }); }
    else if (b.t === 'card') { const inner = filterBlocks(b.blocks, q).filter((x) => x.t === 'rows' || x.t === 'card'); if (inner.length) out.push({ ...b, blocks: inner }); }
  }
  return out;
}
/** The first form on the page, for the "New" pull action. */
export function firstForm(blocks: Block[]): { id: string; act: Act } | null {
  for (const b of blocks) { if (b.t === 'form') return b; if (b.t === 'card') { const f = firstForm(b.blocks); if (f) return f; } }
  return null;
}
/** True when the page has any row to search. */
export const hasRows = (blocks: Block[]): boolean => blocks.some((b) => (b.t === 'rows' && b.rows.length > 0) || (b.t === 'card' && hasRows(b.blocks)));
