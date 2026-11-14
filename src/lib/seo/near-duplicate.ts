// The near-duplicate check of SEO_PAGES.md section 3: MinHash over five-word shingles with 128 hashes. Two pages at
// 0.5 or more are near-duplicates; an indexable page must stay below that against every sibling. Used by the smoke
// over the live sitemap and by the unit test. No imports, so the smoke script loads it as it is.
const HASHES = 128, SHINGLE = 5;
/** Visible words of an HTML page's main content (scripts, styles, navigation, header, footer and asides such as the
 *  quote tool left out: a tool that is the same on every page is not the page's content). */
export function pageWords(html: string): string[] {
  const main = /<main[\s\S]*?<\/main>/i.exec(html)?.[0] ?? html;
  return main.replace(/<(script|style|nav|header|footer|aside)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ')
    .toLowerCase().split(/[^a-z0-9$.]+/).filter(Boolean);
}
function fnv(s: string, seed: number): number {
  let h = (0x811c9dc5 ^ seed) >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d) >>> 0; h ^= h >>> 12;
  return h >>> 0;
}
export function signature(words: readonly string[]): Uint32Array {
  const sig = new Uint32Array(HASHES).fill(0xffffffff);
  const n = Math.max(1, words.length - SHINGLE + 1);
  for (let i = 0; i < n; i++) {
    const sh = words.slice(i, i + SHINGLE).join(' ');
    for (let k = 0; k < HASHES; k++) { const v = fnv(sh, k * 0x9e3779b1); if (v < sig[k]!) sig[k] = v; }
  }
  return sig;
}
export function similarity(a: Uint32Array, b: Uint32Array): number {
  let same = 0;
  for (let k = 0; k < HASHES; k++) if (a[k] === b[k]) same++;
  return same / HASHES;
}
export const NEAR_DUPLICATE = 0.5;
/** Pairs at or above the threshold, among pages keyed by path. */
export function nearDuplicates(pages: ReadonlyMap<string, string>, threshold = NEAR_DUPLICATE): Array<{ a: string; b: string; similarity: number }> {
  const sigs = [...pages].map(([p, html]) => [p, signature(pageWords(html))] as const);
  const out: Array<{ a: string; b: string; similarity: number }> = [];
  for (let i = 0; i < sigs.length; i++) for (let j = i + 1; j < sigs.length; j++) {
    const s = similarity(sigs[i]![1], sigs[j]![1]);
    if (s >= threshold) out.push({ a: sigs[i]![0], b: sigs[j]![0], similarity: s });
  }
  return out;
}
