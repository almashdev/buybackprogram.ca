import type { Metadata } from 'next';
import { pageMeta } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { SITE } from '@/lib/site-seo';
import { publicRead, rpc } from '@/server/db';
import { siteFacts } from '@/server/site';

export const dynamic = 'force-dynamic';
export const metadata = pageMeta(SITE, { title: 'Careers at BuyBack Program: Open Roles', path: '/careers', description: 'Open roles at BuyBack Program. Every role is listed with the central Almash careers page, and you apply through one application.' }) as Metadata;
const trail = [['Home', '/'], ['Careers']] as const;
interface Role { id: string; title: string; summary?: string; location?: string; type?: string }
// This page syncs from the central careers feed: only BuyBack's open roles, in BuyBack's look. Applying happens in the
// central application with the role chosen. No pay figures and no applicant data live in this site.
async function roles(): Promise<Role[] | null> {
  const url = await publicRead('careers_feed_url', () => rpc<string>('setting_text', { p_key: 'careers_feed_url', p_default: '' })).catch(() => '');
  if (!url) return null;
  try {
    const r = await fetch(url, { next: { revalidate: 900 }, signal: AbortSignal.timeout(5000) });
    if (!r.ok) return null;
    const d = (await r.json()) as unknown;
    const list = Array.isArray(d) ? d : Array.isArray((d as { roles?: unknown })?.roles) ? (d as { roles: unknown[] }).roles : null;
    return list ? list.filter((x): x is Role => !!x && typeof (x as Role).id === 'string' && typeof (x as Role).title === 'string').map((x) => ({ id: x.id, title: x.title, summary: typeof x.summary === 'string' ? x.summary : undefined, location: typeof x.location === 'string' ? x.location : undefined, type: typeof x.type === 'string' ? x.type : undefined })) : null;
  } catch { return null; }
}
export default async function Careers() {
  const [list, s] = await Promise.all([roles(), siteFacts()]);
  const apply = (id?: string) => `${s.careers_apply_url}${id ? `${s.careers_apply_url.includes('?') ? '&' : '?'}business=buyback&role=${encodeURIComponent(id)}` : ''}`;
  return (
    <Page title="Careers at BuyBack Program" lead="Help people sell their devices the easy way." trail={trail}>
      {list?.length ? <ul className="grid gap-5 max-w-[760px]">{list.map((r) => <li key={r.id} className="border border-border rounded-xl p-6"><h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold">{r.title}</h2>{r.location || r.type ? <p className="text-sm text-grey-text mt-1">{[r.location, r.type].filter(Boolean).join(', ')}</p> : null}{r.summary ? <p className="text-grey-text mt-3">{r.summary}</p> : null}
        <a className="inline-block mt-4 bg-amber text-navy font-semibold px-5 py-2.5 rounded-lg" href={apply(r.id)} rel="noopener">Apply for {r.title}</a></li>)}</ul>
        : <div className="max-w-[760px]"><h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-2">{list === null ? 'Roles are loading from our careers page' : 'No open roles right now'}</h2><p className="text-grey-text">Open roles are listed on the central careers page, where you can also send a general application.</p>{s.careers_apply_url ? <a className="inline-block mt-4 bg-amber text-navy font-semibold px-5 py-2.5 rounded-lg" href={apply()} rel="noopener">See the careers page</a> : null}</div>}
      <JsonLd trail={trail} path="/careers" />
    </Page>
  );
}
