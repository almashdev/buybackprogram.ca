// The fake model: deterministic, free, never calls out. Used in CI, locally and until a key is set.
export interface Faq { q: string; a: string; keywords?: string[] }

const words = (s: string) => new Set(s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 3));
/** The fake: the FAQ answer that shares the most words with the question, or NO_ANSWER. Deterministic, free. */
export function fakeAnswer(question: string, faq: Faq[]): string {
  const q = words(question); let best = { n: 0, a: '' };
  for (const f of faq) { const n = [...words(`${f.q} ${(f.keywords ?? []).join(' ')}`)].filter((w) => q.has(w)).length; if (n > best.n) best = { n, a: f.a }; }
  return best.n >= 2 ? best.a : 'NO_ANSWER';
}

