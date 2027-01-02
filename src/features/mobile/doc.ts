// REQ-094: a native page is a list of blocks the server builds from the same data as the website page. The app draws each block
// with the kit's native components, so words, images and order match the site and nothing is a web view. `to` is always a site
// path (for example "/sell/iphone-15"); the app opens it on the native screen that parity.json maps that path to.
export type Cta = { label: string; to: string };
export type Block =
  | { t: 'hero'; title: string; lead?: string; image?: string; alt?: string; cta?: Cta; cta2?: Cta }
  | { t: 'h2'; text: string; id?: string }
  | { t: 'p'; text: string }
  | { t: 'list'; items: string[] }
  | { t: 'steps'; word?: string; items: Array<{ title: string; text: string }> }
  | { t: 'cards'; items: Array<{ title: string; text?: string; to?: string; image?: string; alt?: string; badge?: string }> }
  | { t: 'faq'; items: Array<{ q: string; a: string }> }
  | { t: 'image'; url: string; alt: string; /** a person: a small square */ face?: true }
  | { t: 'links'; items: Cta[] }
  | { t: 'table'; head: string[]; rows: string[][] }
  | { t: 'stat'; items: Array<{ label: string; value: string }> }
  | { t: 'cta'; label: string; to: string; text?: string }
  | { t: 'estimator' }
  | { t: 'price_watch'; title: string; text: string; model: string; name: string; storages: string[]; devices?: Array<{ model: string; name: string; storages: string[] }>; conditions: Array<{ id: string; label: string }>; agree: string }
  | { t: 'shop_news'; title: string; text: string; kinds: Array<{ code: string; label: string }>; start: string | null; agree: string }
  | { t: 'form'; id: string; title?: string; fields: FormField[]; submit: string; done: string }
  | { t: 'note'; kind: 'ok' | 'warn' | 'bad'; text: string };
export type FormField = { name: string; label: string; kind?: 'text' | 'email' | 'phone' | 'number' | 'long' | 'pick'; required?: boolean; options?: Array<{ value: string; label: string }>; hint?: string };
export type PageDoc = { path: string; title: string; description?: string; trail?: Cta[]; blocks: Block[]; /** a Sales person's page: a form sent within these days is theirs (0110) */ ref?: { handle: string; days: number } };

/** Every `to` and cta in a doc, for tests that check each link opens a native screen. */
export function docLinks(d: PageDoc): string[] {
  const out: string[] = [];
  for (const b of d.blocks) {
    if (b.t === 'hero') { if (b.cta) out.push(b.cta.to); if (b.cta2) out.push(b.cta2.to); }
    else if (b.t === 'cards') { for (const i of b.items) if (i.to) out.push(i.to); }
    else if (b.t === 'links') { for (const i of b.items) out.push(i.to); }
    else if (b.t === 'cta') out.push(b.to);
  }
  for (const t of d.trail ?? []) out.push(t.to);
  return out;
}
