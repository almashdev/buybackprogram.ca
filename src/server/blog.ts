import 'server-only';
import { publicRead, rpc } from './db';

export interface Post { id: string; title: string; slug: string; excerpt: string; content_html?: string; featured_image_url: string | null; meta_description?: string | null; published_at: string }
const feed = () => publicRead('blog_feed_url', () => rpc<string>('setting_text', { p_key: 'blog_feed_url', p_default: '' })).catch(() => '');
const ok = (p: unknown): p is Post => !!p && typeof (p as Post).slug === 'string' && /^[a-z0-9-]{1,120}$/.test((p as Post).slug) && typeof (p as Post).title === 'string';
// Posts come from the Almash content feed (as the existing site did). Any failure shows an empty list, never an error.
export async function posts(): Promise<Post[]> {
  const url = await feed();
  if (!url) return [];
  try { const r = await fetch(url, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(5000) }); if (!r.ok) return []; const d = (await r.json()) as unknown; return Array.isArray(d) ? d.filter(ok) : []; } catch { return []; }
}
export async function post(slug: string): Promise<Post | null> {
  const url = await feed();
  if (!url || !/^[a-z0-9-]{1,120}$/.test(slug)) return null;
  try { const r = await fetch(`${url}&slug=${slug}`, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(5000) }); if (!r.ok) return null; const d = (await r.json()) as unknown; const p = Array.isArray(d) ? d[0] : d; return ok(p) ? p : null; } catch { return null; }
}
