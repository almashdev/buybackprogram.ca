// The staff pages of the website (Finance, risk, alerts, shop and the rest) as data the app draws with native components.
// Pure types, shared in shape with apps/buyback-native/src/screens/staff/ops/model.ts. No server or database import.
export type Tone = 'ok' | 'warn' | 'bad' | 'quiet';
export type FieldKind = 'text' | 'long' | 'money' | 'int' | 'date' | 'pick' | 'bool';
export interface Field { key: string; label: string; kind: FieldKind; required?: boolean; options?: Array<{ value: string; label: string }>; value?: string; hint?: string }
/** One action the person can take: it names a database action the server allows (staff-ops-shape.ts ACTIONS). */
export interface Act { name: string; label: string; kind?: 'primary' | 'quiet' | 'danger'; confirm?: string; done: string; values?: Record<string, string | number | boolean>; fields?: Field[];
  /** An Admin action: runs as admin_do on /staff/ops/admin/do. */ admin?: true;
  /** Moves money out: the app asks for Face ID and the authenticator code first, then runs it on /staff/ops/money/do. */ money?: true }
export interface Img { id: string; alt: string; shop?: boolean }
export interface Item { key: string; title: string; lines?: string[]; badges?: Array<{ text: string; tone: Tone }>; to?: string; acts?: Act[]; images?: Img[]; /** A Shop device the person may add photos to (its id). */ photoFor?: string; /** The most photos it may have. */ photoMax?: number; /** An expense that may get a receipt: its id, and the receipt it has now. */ receipt?: { expense: string; doc?: { id: string; pdf: boolean } } }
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
  title: string;
  purpose?: string;
  /** A switch between views or months of the same page: choosing one loads the page again with `param=value`. */
  tabs?: { param: string; current: string; items: Array<{ value: string; label: string }> };
  /** Text the person can share (a CSV for the bookkeeper). */
  share?: Array<{ label: string; filename: string; text: string }>;
  /** Company PDFs the app opens in its own viewer (POST /staff/files/link with `what`). */
  pdfs?: Array<{ label: string; title: string; what: Record<string, string> }>;
  /** Title of the form block that the "New" pull-down action opens. */
  primary?: string;
  blocks: Block[];
}
