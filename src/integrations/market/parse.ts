// REQ-106: turns one eBay search result into a price sample, or drops it. Pure, so it is tested without the network.
export interface Listing { id: string; title: string; cents: number; conditionId: string }
export interface Sample { model: string; storage: string; condition: 'like-new' | 'good' | 'fair'; priceCents: number; ref: string }

const SKIP_WORDS = 'case|cover|screen protector|charger|cable|box only|empty box|for parts|parts only|parts|not working|broken|cracked|locked|icloud|blacklist|bad imei|lot of|bundle';
const SKIP = new RegExp(`\\b(${SKIP_WORDS}|read)\\b`, 'i');
// the description is checked for the words that say the phone itself is faulty or locked ("in a case" is fine there)
const SKIP_DESC = /\b(for parts|parts only|parts|not working|broken|cracked|locked|icloud|blacklist|bad imei)\b/i;
// "not locked", "no cracks" in an ad say the phone is fine: those words are removed before the check
const NEGATED = /\b(?:no|not|never|without|isn'?t|zero)\s+(?:a\s+|any\s+|visible\s+)?(?:broken|cracked|cracks?|locked|icloud(?:\s+locked)?|blacklist(?:ed)?|bad imei|parts)\b/gi;
export const unNegated = (t: string): string => t.replace(NEGATED, ' ');
const CONDITION: Record<string, Sample['condition']> = { '1500': 'like-new', '2750': 'like-new', '2500': 'like-new', '3000': 'good' };

/** The model (longest name found) and storage in a listing title, or null when the title is not a clean listing of a model we price. */
export function matchTitle(title: string, models: ReadonlyArray<{ slug: string; name: string }>, description = ''): { model: string; storage: string } | null {
  if (SKIP.test(unNegated(title)) || SKIP_DESC.test(unNegated(description))) return null;
  const storage = /\b(\d{1,4})\s?(gb|tb)\b/i.exec(title);
  if (!storage) return null;
  const t = title.toLowerCase().replace(/\s+/g, ' ');
  // the longest model name found wins, so "iPhone 16 Pro Max" is not read as "iPhone 16"
  const hit = [...models].sort((a, b) => b.name.length - a.name.length).find((m) => {
    const n = m.name.toLowerCase();
    const i = t.indexOf(n);
    return i >= 0 && !/[a-z0-9]/.test(t[i + n.length] ?? ' ') && !/^\s*(pro|plus|max|mini|e)\b/.test(t.slice(i + n.length));
  });
  return hit ? { model: hit.slug, storage: `${storage[1]}${storage[2]!.toUpperCase()}` } : null;
}

/** One search result to one sample, or null when it is not a clean listing of a model we price. `models` are slug and name. */
export function toSample(l: Listing, models: ReadonlyArray<{ slug: string; name: string }>): Sample | null {
  const condition = CONDITION[l.conditionId];
  const m = condition ? matchTitle(l.title, models) : null;
  return condition && m ? { ...m, condition, priceCents: l.cents, ref: `ebay-${l.id}` } : null;
}
