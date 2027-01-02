import { runMarket } from './market-jobs';
import 'server-only';
import { type Job } from '@almash/kit/platform';
import { tickWithHeal } from '@almash/kit/heal';
import { adminDigest, type DigestLine } from '@almash/kit/email';
import { env, SLUG } from '@/lib/env';
import { outcomeOf, type Outcome } from '@/lib/job-outcome';
import { rpc } from './db';
import { purgeFiles } from './files';
import { runMail } from './mail';
import { runTexts } from './texts';
import { runPush } from './push';
import { signDocs } from './sign-docs';
import { runGlance } from './glance';
import { runHolidayGreetings } from './greetings';
import { runImeiChecks } from './risk';
import { gscSync } from '@/integrations/search';
import { sendAirwallexPayouts } from '@/integrations/payouts';
import { FIXED_PAGES, gatedPages } from './pages';
import { checkDomains } from './staff-pages';
import { runUsage } from './usage';
import { runMeta } from './meta';
import { runIntent } from './intent';
import { runNotes } from './notes';
import { runOutsideReviews, runSeoDrafts, runSocial } from './growth-jobs';
import { runAds, runCrm, runDriveImports, runFrIntros, runGuideRewrites, runMarketingPhotos, runPhotoEdits, runVideos, runVision } from './media-jobs';

// IndexNow: changed, gated pages only. Nothing is sent until an Admin sets the key (Settings > Search).
async function indexNow(): Promise<void> {
  const q = await rpc<{ key: string; paths: string[] }>('indexnow_take', { p_limit: 100 });
  if (!q.key || !q.paths.length) return;
  const host = new URL(env.appUrl).host;
  const r = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, signal: AbortSignal.timeout(8000),
    body: JSON.stringify({ host, key: q.key, keyLocation: `${env.appUrl}/indexnow-key.txt`, urlList: q.paths.map((p) => env.appUrl + p) }) });
  if (r.status === 429 || r.status >= 500) throw new Error(`indexnow ${r.status}`);
  await rpc('indexnow_done', { p: { paths: q.paths, status: r.status } });
}

/** Search Console, once a day (the database holds the gate): the pages inspected are the fixed pages and the gated pages of the sitemap. */
async function syncSearchConsole(): Promise<void> {
  await gscSync({ begin: async () => rpc<{ due: boolean }>('gsc_sync_begin', { p_pages: [...FIXED_PAGES.map((p) => ({ path: p.path })), ...(await gatedPages()).map((g) => ({ path: g.path }))] }), finish: (p) => rpc('gsc_sync_finish', { p }) });
}

const TORONTO_OFFSET = () => Math.round((new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Toronto' })).getTime() - new Date(new Date().toLocaleString('en-US', { timeZone: 'UTC' })).getTime()) / 60000);

export const JOBS: Job[] = [
  // REQ-132 (0133): before the outbox, so a greeting held back from yesterday is stopped before anything is sent
  { name: 'greetings', run: () => runHolidayGreetings() },
  { name: 'outreach', run: () => rpc('outreach_tick') },   // approved messages to shops and companies (0178), before the outbox for the same reason
  { name: 'outbox', run: async () => { const m = await runMail(); return m.stuck && !m.sent ? { ...m, idle: `${m.stuck} emails wait: the sender is not set up, is resting or is at its daily limit` } : m; } },
  { name: 'leads', run: () => rpc('leads_tick') },
  { name: 'lead_follow', every: 5, run: () => rpc('lead_follow') },   // forms left unfinished (0139)
  { name: 'sales', run: () => rpc('sales_tick') },
  { name: 'intake_followups', every: 30, run: () => rpc('intake_followups') },
  { name: 'texts', run: () => runTexts() },
  { name: 'push', run: () => runPush() },
  { name: 'glance', run: () => runGlance() },
  // documents to sign (0144): the signed copies and their emails, PDFs of withdrawn ones, and a daily look at the signatures
  { name: 'sign_copies', run: () => signDocs.copies() },
  { name: 'sign_files', every: 60, run: () => signDocs.clearFiles() },
  { name: 'sign_check', dailyAt: '03:40', run: () => signDocs.check() },
  { name: 'shop_kinds', every: 60, run: () => rpc('shop_kind_watch') },   // a kind buyers can pick has nothing for sale: a To do (0159)
  { name: 'lens', every: 60, run: () => rpc('lens_housekeeping') },
  { name: 'site_checks', every: 5, run: () => rpc('site_checks_run') },
  { name: 'indexnow', every: 10, run: indexNow },
  { name: 'notes', every: 60, run: () => runNotes() },
  { name: 'gsc', every: 30, run: syncSearchConsole },
  { name: 'price_review', dailyAt: '08:00', run: () => rpc('price_review_todo') },
  { name: 'social_plan', dailyAt: '07:15', run: () => rpc('social_plan_job') },
  { name: 'market', dailyAt: '05:20', run: () => runMarket() },
  { name: 'digests', dailyAt: '07:45', run: () => rpc('digests_send') },
  { name: 'digests_later', every: 15, run: () => rpc('digests_tick', {}) },   // the evening and the weekly digest at the hours in Settings (0181)
  { name: 'data_health', dailyAt: '02:40', run: () => rpc('data_health_run') },
  { name: 'files_purge', every: 60, run: () => purgeFiles() },
  { name: 'purge', dailyAt: '03:30', run: () => rpc('purge_small') },
  { name: 'partner_statements', dailyAt: '06:40', run: () => rpc('partner_statement_tick') },
  { name: 'payout_run', dailyAt: '06:50', run: () => rpc('payout_run_tick') },
  { name: 'invoices', dailyAt: '10:00', run: () => rpc('invoices_tick') },
  { name: 'growth', dailyAt: '10:15', run: () => rpc('growth_tick') },
  { name: 'chats', every: 15, run: () => rpc('chats_tick') },
  // 0104: a watched price that went up (by staff or the market job) emails the person who asked
  { name: 'price_watch', every: 5, run: () => rpc('price_watch_tick') },
  // 0175: new shop devices to the people who asked, one email a day from the hour in Settings
  { name: 'shop_news', every: 15, run: () => rpc('shop_news_tick') },
  { name: 'imei', every: 5, run: () => runImeiChecks() },
  { name: 'payouts', every: 5, run: () => sendAirwallexPayouts() },
  { name: 'retention', dailyAt: '03:45', run: () => rpc('retention_run') },
  { name: 'usage', every: 10, run: () => runUsage() },
  { name: 'meta', run: () => runMeta() },
  { name: 'intent', every: 5, run: () => runIntent() },
  { name: 'outside_reviews', dailyAt: '06:20', run: () => runOutsideReviews() },
  { name: 'social', every: 5, run: () => runSocial() },
  { name: 'seo_drafts', every: 15, run: () => runSeoDrafts() },
  { name: 'statement', dailyAt: '06:05', run: () => rpc('statement_draft_job') },
  { name: 'expenses', dailyAt: '08:30', run: () => rpc('expenses_tick') },
  { name: 'rewards', dailyAt: '09:10', run: () => rpc('rewards_tick') },
  { name: 'trim', dailyAt: '03:55', run: () => rpc('trim_storage') },
  { name: 'booked_calls', run: () => rpc('calls_tick') },
  { name: 'site_calls', run: () => rpc('site_calls_tick') },
  // REQ-108 (0082): a chat message with no reply in 10 minutes opens one To do
  { name: 'reply-watch', every: 1, run: () => rpc('reply_watch') },
  // 0174: once a day one To do for the Admins names the slowest staff pages of the day before
  { name: 'slow_pages', every: 60, run: () => rpc('slow_pages_tick') },
  { name: 'photo_edits', every: 5, run: () => runPhotoEdits() },
  { name: 'marketing_photos', every: 10, run: () => runMarketingPhotos() },
  { name: 'drive_imports', every: 10, run: () => runDriveImports() },
  { name: 'videos', every: 10, run: () => runVideos() },
  { name: 'vision', every: 5, run: () => runVision() },
  { name: 'ads', dailyAt: '05:40', run: () => runAds() },
  { name: 'crm', every: 10, run: () => runCrm() },
  { name: 'guide_rewrites', every: 15, run: () => runGuideRewrites() },
  { name: 'fr_intros', every: 15, run: () => runFrIntros() },
  { name: 'guides_upkeep', dailyAt: '04:10', run: () => rpc('guides_upkeep_tick') },
  { name: 'finance_actuals', dailyAt: '06:15', run: () => rpc('finance_actuals_job') },
  { name: 'ledger', every: 5, run: () => rpc('ledger_tick') },
  // release 5 (CarmaCars release 48 port): staff inactivity, academy reminders, dispute deadlines
  { name: 'staff_inactivity', dailyAt: '06:30', run: () => rpc('staff_inactivity_run') },
  { name: 'academy_nudges', every: 60, run: () => rpc('academy_nudge_run') },
  { name: 'disputes', every: 60, run: () => rpc('disputes_tick') },
  // reference brand release 50 port (0067): crash To dos with no report for 24 hours close; the Admins' daily email from 07:00
  { name: 'crash_sweep', every: 60, run: () => rpc('crash_todos_sweep') },
  // 0110: the DNS records of staff pages on an own domain, and included plans that reached their last day
  { name: 'page_domains', every: 5, run: () => checkDomains() },
  { name: 'plans', every: 15, run: () => rpc('plan_sweep') },
  { name: 'admin_digest', every: 15, run: () => sendAdminDigests() }
];

/** The Admin's daily email (kit sql/admin-email-quiet.sql.tmpl): one per Admin with lines waiting, from 07:00 Toronto. */
export async function sendAdminDigests(): Promise<number> {
  const due = await rpc<Array<{ staff_id: string; email: string; name: string; lines: DigestLine[] }>>('admin_digest_list');
  for (const d of due) {
    const m = adminDigest(d.lines, `${env.appUrl}/admin`);
    const items = m.items.map((i) => ({ label: i.line, count: i.more ? `and ${i.more} more like it` : '', url: `${env.appUrl}/admin` }));
    await rpc('admin_digest_queue', { p_staff: d.staff_id, p_to: d.email, p_vars: { first_name: d.name.split(' ')[0], item_count: String(d.lines.reduce((t, l) => t + (l.times ?? 1), 0)), items }, p_ids: m.ids });
  }
  return due.length;
}

/** The minute tick: every due job, one after another; each run is recorded so a failing job raises the site alert.
 *  Self-healing (0067): each result is reported, a job a fix asked for runs again once, then the engine runs. */
export async function runTick(now = new Date()) {
  const did = new Map<string, Outcome>();
  const results = await tickWithHeal(JOBS.map((j) => ({ ...j, run: async (at: Date) => { did.delete(j.name); did.set(j.name, outcomeOf(await j.run(at))); } })), {
    // the whole plan goes first: a failed job stays visible until its next good run, and one that is gone is forgotten
    report: (r, plan) => rpc<string[]>('heal_tick_report', { p: [{ plan }, ...r.map((x) => ({ name: x.name, ok: x.ok, error: x.error ?? null }))] }),
    heal: () => rpc('job_heal')
  }, now, TORONTO_OFFSET(), SLUG, JOBS);
  if (results.length) await rpc('job_report', { p: results.map((r) => ({ name: r.name, ok: r.ok, error: r.error ?? null, ms: r.ms, ...did.get(r.name) })) }).catch(() => undefined);
  return results;
}
