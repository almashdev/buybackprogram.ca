import { urlset } from '@almash/kit/seo';
import { ORIGIN } from '@/lib/site-seo';
import { FIXED_PAGES, gatedPagesRead } from '@/server/pages';
import { earnedUrls } from '@/server/earned';
import { eventsRead } from '@/server/events';
import { livePages } from '@/server/staff-pages';
import { siteFacts } from '@/server/site';
import { guarded, named } from '@/lib/sitemap-guard';
import { publishedNotes } from '@/server/notes';
import { NOTES_PATH } from '@/features/notes/config';

export const dynamic = 'force-dynamic';
// Fixed pages, then only the programmatic pages that pass the quality gate today (a real current price; place pages
// also need a local signal). Under 50,000 URLs at this stage, so one file.
// The shop and its devices are in the buyers' sitemap (REQ-082): no seller page links to them.
// REQ-148 (the reference brand 256286a7, 460da11c): a read that fails is never a shorter list with a 200: the file answers 503
// and the log names the file and the read that failed.
export const GET = () => guarded(async () => {
  const [gated, events, s, notes, people, found] = await Promise.all([named('seo_sitemap', gatedPagesRead()), named('events_public', eventsRead()), named('site_facts', siteFacts()), publishedNotes(), named('page_live_paths', livePages()), earnedUrls('sell').catch(() => [])]);
  // a weak page people found in search stays in it (REQ-112): listed once
  const have = new Set([...FIXED_PAGES, ...gated].map((p) => p.path)), kept = found.filter((p) => !have.has(p));
  const noteUrls = notes.length ? [{ path: NOTES_PATH, lastmod: notes[0]!.updatedAt }, ...notes.map((n) => ({ path: `${NOTES_PATH}/${n.slug}`, lastmod: n.updatedAt }))] : [];
  // French twins of the gated model value pages (same gate), and the events that have not ended
  const fr = s.lang_fr_on ? gated.filter((g) => /^\/worth\/[a-z0-9-]+$/.test(g.path)).map((g) => ({ path: g.path.replace('/worth/', '/fr/valeur/'), lastmod: g.lastmod })) : [];
  const fixed = FIXED_PAGES.filter((p) => p.path !== '/shop' && (!p.path.startsWith('/fr') || s.lang_fr_on));
  const xml = urlset(ORIGIN, [...fixed.map((p) => ({ path: p.path })), ...fr, ...events.map((e) => ({ path: `/events/${e.slug}`, lastmod: e.updated_at.slice(0, 10) })), ...noteUrls,
    // staff pages (0108); one with its own domain is found there
    ...people.filter((p) => !p.domain).map((p) => ({ path: `/p/${p.handle}`, lastmod: p.updated_at.slice(0, 10) })), ...gated.slice(0, 48_000).map((g) => ({ path: g.path, lastmod: g.lastmod })), ...kept.map((path) => ({ path }))]);
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}, '/sitemap.xml');
