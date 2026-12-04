import 'server-only';
import { publicRead, rpc } from './db';

// REQ-667, REQ-612, REQ-680 (the reference brand 992a8d46): the page of a device model we no longer buy answers 410 Gone, so search
// engines drop it sooner than a 404 (0069). A failed read answers false: the page then renders as before.
const MODEL_PAGE = /^\/(?:worth|sell|fr\/valeur)\/([a-z0-9-]+)(?:\/[a-z0-9-]+){0,2}$/;
export const modelSlugOf = (path: string): string | null => MODEL_PAGE.exec(path)?.[1] ?? null;
export async function retiredModelPage(path: string): Promise<boolean> {
  const slug = modelSlugOf(path);
  if (!slug) return false;
  const gone = await publicRead('seo_gone_models', () => rpc<string[]>('seo_gone_models')).catch(() => [] as string[]);
  return gone.includes(slug);
}
export function goneResponse(headers: Record<string, string>): Response {
  return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>We no longer buy this model</title></head>'
    + '<body><h1>We no longer buy this model</h1><p><a href="/">Get a price for your device</a></p></body></html>',
  { status: 410, headers: { ...headers, 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300', 'x-robots-tag': 'noindex' } });
}
