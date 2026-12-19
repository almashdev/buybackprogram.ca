// REQ-106: Kijiji search pages to price samples. Pure code (no network), so it is tested on a saved page. Kijiji puts its
// search results in the page as embedded JSON (the __NEXT_DATA__ script); each result has an id, a title, a description and a
// price in cents. Anything that is not a fixed price, or not a clean listing of a model we price, is dropped.
import { matchTitle, unNegated, type Sample } from './parse.ts';

export interface KijijiListing { id: string; title: string; description: string; cents: number }

const NEW_IN_BOX = /\b(brand new|sealed|new in box|nib|unopened)\b/i;
const LIKE_NEW = /\b(like new|mint|pristine|excellent)\b/i;
const FAIR = /\b(fair(?!\s+(?:price|deal|offer|trade|enough|and|value|market|amount|asking))|scratched|scratches|worn|cracked back|heavy wear|dented)\b/i;
// "fair" after these words is about the price, and "no scratches" is not a scratched phone
const FAIR_PRICE = /\b(?:price|offer|asking|firm|reasonable|a|is|very|at|for)\s+fair\b/gi;
const NO_WEAR = /\b(?:no|not|without|zero|free of)\s+(?:any\s+|visible\s+)?(?:scratch\w*|wear|worn|dents?|dented)\b/gi;
/** The price range the database accepts for a sample (app.market_sample_add): $10 to $5,000. */
export const SAMPLE_MIN_CENTS = 1000, SAMPLE_MAX_CENTS = 500000;

/** Every listing with a fixed price in the page's embedded JSON, in page order, one per id. */
export function parseKijijiPage(html: string): KijijiListing[] {
  const m = /<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html);
  if (!m) return [];
  let data: unknown;
  try { data = JSON.parse(m[1]!); } catch { return []; }
  const out = new Map<string, KijijiListing>();
  const walk = (v: unknown, depth: number): void => {
    if (!v || typeof v !== 'object' || depth > 12) return;
    if (Array.isArray(v)) { for (const x of v) walk(x, depth + 1); return; }
    const o = v as Record<string, unknown>;
    const price = o.price as { amount?: unknown; type?: unknown } | undefined;
    if (typeof o.title === 'string' && (typeof o.id === 'string' || typeof o.id === 'number') && price && price.type === 'FIXED' && typeof price.amount === 'number' && Number.isFinite(price.amount)) {
      const id = String(o.id);
      if (/^[0-9A-Za-z-]{4,40}$/.test(id) && !out.has(id)) out.set(id, { id, title: o.title, description: typeof o.description === 'string' ? o.description : '', cents: Math.round(price.amount) });
      return;
    }
    for (const x of Object.values(o)) walk(x, depth + 1);
  };
  walk(data, 0);
  return [...out.values()];
}

/** One listing to one sample, or null. Kijiji has no condition field, so the words of the ad decide: a new or sealed phone is
 *  not a used price and is dropped; like new and fair are read from the words; everything else counts as good. */
export function kijijiSample(l: KijijiListing, models: ReadonlyArray<{ slug: string; name: string }>): Sample | null {
  const text = `${l.title} ${l.description}`;
  if (NEW_IN_BOX.test(text)) return null;
  if (!Number.isInteger(l.cents) || l.cents < SAMPLE_MIN_CENTS || l.cents > SAMPLE_MAX_CENTS) return null;
  const m = matchTitle(l.title, models, l.description);
  if (!m) return null;
  const condition = FAIR.test(unNegated(text).replace(NO_WEAR, ' ').replace(FAIR_PRICE, ' ')) ? 'fair' : LIKE_NEW.test(text) ? 'like-new' : 'good';
  return { ...m, condition, priceCents: l.cents, ref: `kijiji-${l.id}` };
}

/** Does robots.txt let `ua` fetch `path`? The longest matching rule wins; Allow wins a tie; no rule means yes. Group rules
 *  for the named agent are used when there are any, otherwise the rules for *. */
export function robotsAllows(txt: string, ua: string, path: string): boolean {
  const groups: Array<{ agents: string[]; rules: Array<[boolean, string]> }> = [];
  let cur: (typeof groups)[number] | null = null, lastWasAgent = false;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const i = line.indexOf(':');
    if (i < 0) continue;
    const k = line.slice(0, i).trim().toLowerCase(), v = line.slice(i + 1).trim();
    if (k === 'user-agent') { if (!cur || !lastWasAgent) { cur = { agents: [], rules: [] }; groups.push(cur); } cur.agents.push(v.toLowerCase()); lastWasAgent = true; }
    else { lastWasAgent = false; if (cur && (k === 'allow' || k === 'disallow') && v) cur.rules.push([k === 'allow', v]); }
  }
  const name = ua.toLowerCase().split(/[\/\s]/)[0]!;
  const mine = groups.filter((g) => g.agents.some((a) => a !== '*' && name.includes(a)));
  const use = mine.length ? mine : groups.filter((g) => g.agents.includes('*'));
  let best: { len: number; allow: boolean } | null = null;
  for (const g of use) for (const [allow, rule] of g.rules) {
    const re = new RegExp('^' + rule.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
    if (re.test(path) && (!best || rule.length > best.len || (rule.length === best.len && allow))) best = { len: rule.length, allow };
  }
  return best ? best.allow : true;
}
