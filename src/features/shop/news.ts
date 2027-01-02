// "Tell me about new devices" (0174): the words and the reading of the form, for the site, the app and the tests. Pure. The rules are in
// the database (app.shop_news_add, app.shop_news_tick).
export interface NewsKind { code: string; label: string; /** the type of the price table, for the page of a model */ type: string }
/** The words agreed to. They are kept with the request, and it is a consent for these emails only. */
export const NEWS_CONSENT = 'Email me when new devices are in the shop. At most one email a day. I can stop it in one click at any time.';
export const NEWS_TITLE = 'Tell me about new devices';
export const NEWS_LEAD = 'We email you when a device of your choice is added to the shop. At most once a day.';
/** What the browser or the app sent, as the database takes it: 'all', or the codes. Null: nothing chosen or not a list. */
export function readKinds(v: unknown): 'all' | string[] | null {
  if (v === 'all') return 'all';
  if (!Array.isArray(v) || !v.length || v.length > 20 || !v.every((x) => typeof x === 'string' && /^[a-z]{2,12}$/.test(x))) return null;
  return [...new Set(v as string[])];
}
/** A tick: "every kind" and the single kinds take each other's place. */
export const tickKind = (now: 'all' | string[], code: string): 'all' | string[] => code === 'all' ? (now === 'all' ? [] : 'all') : now === 'all' ? [code] : now.includes(code) ? now.filter((x) => x !== code) : [...now, code];
