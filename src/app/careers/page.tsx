import type { Metadata } from 'next';
import { pageMeta } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { SITE } from '@/lib/site-seo';

export const dynamic = 'force-dynamic';
export const metadata = pageMeta(SITE, { title: 'Careers at BuyBack Program: Open Roles', path: '/careers', description: 'Open roles at BuyBack Program. Every role is listed with the central Almash careers page, and you apply through one application.' }) as Metadata;
const trail = [['Home', '/'], ['Careers']] as const;
interface Role { id: string; title: string; summary?: string; location?: string; type?: string; apply_url: string }
const CENTRAL = 'https://almash.ca/careers';
// The careers feed contract (fixed 2026-11-13): GET https://almash.ca/api/careers/roles?business=buyback returns
// { roles: [{ id, title, business, type, location, summary, apply_url }], updated_at }. CAREERS_FEED_URL overrides the
// host. Cached 10 minutes. Applying happens at apply_url on the central site; no pay figures and no applicant data
// live here. When the feed cannot be read the page links to the central careers page.
const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
async function roles(): Promise<Role[] | null> {
  const host = (process.env.CAREERS_FEED_URL ?? '').trim().replace(/\/$/, '') || 'https://almash.ca';
  const origin = (() => { try { return new URL(host).origin; } catch { return 'https://almash.ca'; } })();
  try {
    const r = await fetch(`${origin}/api/careers/roles?business=buyback`, { next: { revalidate: 600 }, signal: AbortSignal.timeout(5000) });
    if (!r.ok) return null;
    const d = (await r.json()) as { roles?: unknown };
    if (!Array.isArray(d?.roles)) return null;
    return (d.roles as Array<Record<string, unknown>>).filter((x) => !!x && typeof x.id === 'string' && typeof x.title === 'string' && (x.business === undefined || x.business === 'buyback'))
      .map((x) => { const a = str(x.apply_url); const ok = a ? (() => { try { const u = new URL(a, origin); return u.origin === origin || u.hostname === 'almash.ca' || u.hostname.endsWith('.almash.ca') ? u.href : null; } catch { return null; } })() : null;
        return { id: x.id as string, title: x.title as string, summary: str(x.summary), location: str(x.location), type: str(x.type), apply_url: ok ?? CENTRAL }; });
  } catch { return null; }
}
export default async function Careers() {
  const list = await roles();
  return (
    <Page title="Careers at BuyBack Program" lead="Help people sell their devices the easy way." trail={trail}>
      {list?.length ? <ul className="grid gap-5 max-w-[47.5rem]">{list.map((r) => <li key={r.id} className="border border-border rounded-xl p-6"><h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold">{r.title}</h2>{r.location || r.type ? <p className="text-sm text-grey-text mt-1">{[r.location, r.type].filter(Boolean).join(', ')}</p> : null}{r.summary ? <p className="text-grey-text mt-3">{r.summary}</p> : null}
        <a data-bm="primary" className="inline-block mt-4 bg-amber text-navy font-semibold px-5 py-2.5 rounded-lg btn--sm" href={r.apply_url} rel="noopener">Apply for {r.title}</a></li>)}</ul>
        : <div className="max-w-[47.5rem]"><h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-2">{list === null ? 'See our open roles on the careers page' : 'No open roles right now'}</h2><p className="text-grey-text">Open roles are listed on the central careers page, where you can also send a general application.</p><a data-bm="primary" className="inline-block mt-4 bg-amber text-navy font-semibold px-5 py-2.5 rounded-lg btn--sm" href={CENTRAL} rel="noopener">See the careers page</a></div>}
      <JsonLd trail={trail} path="/careers" />
    </Page>
  );
}
