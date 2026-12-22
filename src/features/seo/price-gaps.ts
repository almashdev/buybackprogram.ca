// Two answers from a model's own price table: what wear costs, and what more storage adds. Pure code, unit tested. Pages without
// enough prices get none, so nothing is ever guessed.
export interface GapPrice { storage: string; condition: string; label: string; price_cents: number }
const money = (cents: number) => `$${Math.round(cents / 100).toLocaleString('en-CA')}`;
export function priceGaps(name: string, article: string, prices: readonly GapPrice[]): Array<{ question: string; answer: string }> {
  const out: Array<{ question: string; answer: string }> = [];
  const storages = [...new Set(prices.map((p) => p.storage))];
  const of = (s: string) => prices.filter((p) => p.storage === s).sort((a, b) => b.price_cents - a.price_cents);
  const gaps = storages.map((s) => { const r = of(s); return { s, best: r[0]!, worst: r[r.length - 1]! }; }).filter((g) => g.best.price_cents > g.worst.price_cents);
  if (gaps.length) out.push({ question: `How much does condition change what ${article} ${name} is worth?`,
    answer: gaps.map((g) => `${g.s}: ${money(g.best.price_cents - g.worst.price_cents)} between ${g.best.label.toLowerCase()} (${money(g.best.price_cents)}) and ${g.worst.label.toLowerCase()} (${money(g.worst.price_cents)}).`).join(' ') });
  const first = gaps[0] ? prices.filter((p) => p.condition === gaps[0]!.best.condition) : [];
  const low = first[0], high = first[first.length - 1];
  if (low && high && high.price_cents > low.price_cents) out.push({ question: `Is ${article} ${name} with more storage worth more?`,
    answer: `Yes. In ${low.label.toLowerCase()} condition the ${high.storage} ${name} pays ${money(high.price_cents - low.price_cents)} more than the ${low.storage}: ${first.map((p) => `${p.storage} ${money(p.price_cents)}`).join(', ')}.` });
  return out;
}
