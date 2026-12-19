import 'server-only';
import { testing } from '@/integrations/media';
import { parseKijijiPage, robotsAllows, type KijijiListing } from './kijiji-parse.ts';
export { kijijiSample } from './kijiji-parse.ts';

// REQ-106: Kijiji asking prices for used iPhones, read from the public search pages. Polite by rule: one page per model per day
// (the market job runs once a day), a few seconds between pages, a user agent that names a price research bot and a contact
// page, and robots.txt is read first; if it cannot be read or the path is closed, nothing is fetched. Only www.kijiji.ca is called.
// CI and local runs fetch nothing.
const HOST = 'https://www.kijiji.ca';
export const KIJIJI_UA = 'PriceSampleBot/1.0 (+https://buybackprogram.ca/contact)';
export const KIJIJI_GAP_MS = 4000;

/** The search path for one model name: cell phones, all of Canada, the model words as the keywords. */
export function searchPath(name: string): string {
  const words = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return `/b-cell-phone/canada/${words}/k0c760l0`;
}

export class KijijiHttp extends Error { constructor(readonly status: number) { super(`kijiji ${status}`); } }
export class KijijiClosed extends Error { constructor(why: string) { super(`Kijiji is not read: ${why}`); } }

/** Reads robots.txt once. Answers a function that says whether a path may be fetched; throws when the file cannot be read. */
export async function openKijiji(): Promise<(path: string) => boolean> {
  if (testing()) throw new KijijiClosed('test run');
  const r = await fetch(`${HOST}/robots.txt`, { signal: AbortSignal.timeout(20_000), headers: { 'user-agent': KIJIJI_UA } });
  if (!r.ok) throw new KijijiClosed(`robots.txt answered ${r.status}`);
  const txt = (await r.text()).slice(0, 200_000);
  return (path) => robotsAllows(txt, KIJIJI_UA, path);
}

/** The listings on the first search page for one model, or an empty list when robots.txt closes the path. */
export async function searchKijiji(allowed: (path: string) => boolean, name: string): Promise<KijijiListing[]> {
  const path = searchPath(name);
  if (!allowed(path)) return [];
  const r = await fetch(`${HOST}${path}`, { signal: AbortSignal.timeout(30_000), redirect: 'error', headers: { 'user-agent': KIJIJI_UA, accept: 'text/html', 'accept-language': 'en-CA' } });
  if (!r.ok) throw new KijijiHttp(r.status);
  return parseKijijiPage((await r.text()).slice(0, 5_000_000));
}
