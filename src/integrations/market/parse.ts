// REQ-106: turns one eBay search result into a price sample, or drops it. Pure, so it is tested without the network.
export interface Listing { id: string; title: string; cents: number; conditionId: string }
export interface Sample { model: string; storage: string; condition: 'like-new' | 'good' | 'fair'; priceCents: number; ref: string }

const SKIP = /\b(case|cover|screen protector|charger|cable|box only|empty box|for parts|parts only|not working|broken|cracked|locked|icloud|blacklist|bad imei|lot of|bundle|read)\b/i;
const CONDITION: Record<string, Sample['condition']> = { '1500': 'like-new', '2750': 'like-new', '2500': 'like-new', '3000': 'good' };

/** One search result to one sample, or null when it is not a clean listing of a model we price. `models` are slug and name. */
export function toSample(l: Listing, models: ReadonlyArray<{ slug: string; name: string }>): Sample | null {
  if (SKIP.test(l.title)) return null;
  const condition = CONDITION[l.conditionId];
  if (!condition) return null;
  const storage = /\b(\d{2,4})\s?(gb|tb)\b/i.exec(l.title);
  if (!storage) return null;
  const t = l.title.toLowerCase().replace(/\s+/g, ' ');
  // the longest model name found wins, so "iPhone 16 Pro Max" is not read as "iPhone 16"
  const hit = [...models].sort((a, b) => b.name.length - a.name.length).find((m) => {
    const n = m.name.toLowerCase();
    const i = t.indexOf(n);
    return i >= 0 && !/[a-z0-9]/.test(t[i + n.length] ?? ' ') && !/^\s*(pro|plus|max|mini|e)\b/.test(t.slice(i + n.length));
  });
  if (!hit) return null;
  return { model: hit.slug, storage: `${storage[1]}${storage[2]!.toUpperCase()}`, condition, priceCents: l.cents, ref: `ebay-${l.id}` };
}

