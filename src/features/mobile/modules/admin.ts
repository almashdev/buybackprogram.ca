import 'server-only';
import type { DoorCall } from '@almash/kit/db';
import { adminArchive, adminSaveDocument, adminSaveInvestor, adminSendLink, adminRead } from '@almash/kit/investor';
import type { MarketRow } from '@/lib/market-words';
import type { ReplyChannelRow } from '@almash/kit/reply-watch/model';
import type { AgentOverview } from '@almash/kit/agents';
import { crawlerVerdict, type HealStatus } from '@almash/kit/heal';
import { parseAdminChange, scenesText, learnError, type AcademyAdminData } from '@almash/kit/learn';
import { deck } from '@/content/deck';
import { investorNews } from '@/content/investor-news';
import { door, rpc } from '@/server/db';
import { env } from '@/lib/env';
import { gridCounts } from '@/server/grid';
import { howto, howtos } from '@/server/howto';
import { guideHtml } from '@/server/media-jobs';
import { investorDeps } from '@/server/investor';
import { learn } from '@/features/learn/server';
import type { StaffPagesData } from '@/features/staff-pages/model';
import { MobileError, type Ctx, type Handler } from '../registry';
import { ACTIONS, buildParams, readDo, type AdminPage } from './admin-shape';
import * as P from './admin-pages';
import { investorHandlers } from './admin-investor';

// REQ-094, Admin slice. One read per Admin page (GET /admin/page/:key) built from the same door reads as the website page,
// and one write door (POST /admin/do) that runs only the website's own actions, as the person whose phone key it is. The
// database checks the Admin role on every call, exactly as on the site. The app's phone key may be read only: then every
// write is refused by the route before it gets here.
const me = (c: Ctx): string => c.staff!.staff_id;
const as = <T = Record<string, unknown>>(c: Ctx, call: DoorCall, name: string, p: Record<string, unknown> = {}): Promise<T> => door<T>({ id: me(c), aal: 'aal2' }, call, name, p);
const UUID = /^[0-9a-f-]{36}$/;
const bad = (m: string): never => { throw new MobileError(m, 'bad_request', 400); };

type Loader = (c: Ctx) => Promise<AdminPage>;
const LOADERS: Record<string, Loader> = {
  overview: async (c) => { const [t, staff] = await Promise.all([as<P.Today>(c, 'staff_read', 'today'), as<P.StaffRow[]>(c, 'admin_read', 'staff_list')]); return P.overviewPage(t, staff); },
  seller: async (c) => {
    const id = c.query.get('id') ?? ''; if (!UUID.test(id)) throw new MobileError('That seller was not found.', 'not_found', 404);
    const d = await as<P.SellerView>(c, 'admin_read', 'seller_view', { seller_id: id }).catch(() => null);
    if (!d?.home) throw new MobileError('That seller was not found.', 'not_found', 404);
    return P.sellerPage(id, d);
  },
  'staff-access': async (c) => P.staffAccessPage(await as(c, 'admin_read', 'staff_access') as never),
  settings: async (c) => {
    const [rows, legal, rules, choices] = await Promise.all([as<P.Setting[]>(c, 'admin_read', 'settings_list'), as<P.LegalRow[]>(c, 'admin_read', 'legal_list'), rpc<P.EmailRule[]>('admin_email_rules_read', { p_by: me(c) }), as<ChoiceAdmin[]>(c, 'admin_read', 'mail_choices')]);
    return P.settingsPage(rows, legal, rules, choices);
  },
  kpis: async (c) => P.kpisPage(await as(c, 'admin_read', 'kpi_board') as never),
  growth: async (c) => {
    const [g, partners, cm, ai, social, plan, greetings] = await Promise.all([as(c, 'admin_read', 'games_admin'), as(c, 'admin_read', 'partners_list'), as(c, 'admin_read', 'campaigns_list'), as(c, 'admin_read', 'ai_usage'), as(c, 'admin_read', 'social_list'), as(c, 'admin_read', 'social_plan'), as(c, 'staff_read', 'greetings_read')]);
    return P.growthPage({ g, partners, c: cm, ai, social, plan, greetings } as never, env.appUrl);
  },
  marketing: async (c) => P.marketingPage(await as(c, 'admin_read', 'marketing_view') as never, env.appUrl),
  seo: async (c) => {
    const [d, g, drafts, grid, list] = await Promise.all([as(c, 'admin_read', 'seo_admin'), as(c, 'admin_read', 'gsc_view'), as(c, 'admin_read', 'seo_drafts_list'), gridCounts().catch(() => null), howtos()]);
    const full = (await Promise.all(list.map((x) => howto(x.slug)))).filter((x): x is NonNullable<typeof x> => !!x);
    return P.seoPage(d as never, g as never, drafts as never, grid, full);
  },
  health: async (c) => P.healthPage(await as(c, 'admin_read', 'health_view') as never),
  usage: async (c) => P.usagePage(await as(c, 'admin_read', 'usage_view') as never),
  api: async (c) => P.apiPage(await as(c, 'staff_read', 'api_keys_list') as never, env.appUrl),
  guides: async (c) => { const [g, fr, crm] = await Promise.all([as(c, 'admin_read', 'guides_admin'), as(c, 'admin_read', 'fr_intros_list'), as(c, 'admin_read', 'crm_status')]); return P.guidesPage(g as never, fr as never, crm as never); },
  'self-healing': async (c) => {
    const s = await rpc<HealStatus>('heal_status', { p_by: me(c) });
    return P.healingPage({ counts: s.counts, incidents: s.incidents, playbooks: s.playbooks, actions: s.actions, server: s.server, note: s.note,
      ...(s.crawlers ? { crawlers: { verdict: crawlerVerdict(s.crawlers), day: s.crawlers.day, failing: s.crawlers.failing } } : {}) });
  },
  'market-prices': async (c) => {
    const [list, prices] = await Promise.all([as<MarketRow[]>(c, 'staff_read', 'price_market'), as<{ models: Array<{ slug: string; name: string }> }>(c, 'staff_read', 'prices_list', { type: 'iphone' })]);
    return P.marketPricesPage(list, prices.models.map((m): [string, string] => [m.slug, m.name]));
  },
  'staff-pages': async (c) => P.staffPagesPage(await as<StaffPagesData>(c, 'admin_read', 'staff_pages')),
  lens: async (c) => P.lensPage(await rpc<P.LensOverview>('lens_read', { p_by: me(c), p_aal: 'aal2', p_name: 'lens_overview', p: { days: 7 } })),
  agents: async (c) => P.agentsPage(await rpc<AgentOverview>('agent_overview', { p_staff: me(c) })),
  'reply-channels': async () => P.replyChannelsPage(await rpc<ReplyChannelRow[]>('reply_channel_matrix', {}), new Date()),
  deck: async () => P.deckPage(deck as never, investorNews),
  academy: async (c) => {
    const d = await learn.admin(me(c)) as AcademyAdminData;
    return P.academyPage({ settings: d.settings, paths: d.paths, progress: d.progress, sections: d.sections.map((s) => ({ slug: s.slug, title: s.title, blurb: s.blurb, edited: s.edited,
      lessons: s.lessons.map((l) => ({ id: l.id, sort: l.sort, title: l.title, scenesText: scenesText(l.scenes) })), questions: s.questions })) });
  },
  investors: async (c) => P.investorsAdminPage(await adminRead(investorDeps(), me(c)) as never)
};

const form = (v: Record<string, unknown>): FormData => { const f = new FormData(); for (const [k, x] of Object.entries(v)) if (x !== undefined && x !== null && !Array.isArray(x)) f.set(k, String(x)); return f; };
const str = (v: Record<string, unknown>, k: string, n = 1000): string => (typeof v[k] === 'string' ? (v[k] as string).slice(0, n) : '');
type Out = { shown?: string };
const kit = async (r: Promise<{ ok: boolean; message: string }>): Promise<Out> => { const x = await r; if (!x.ok) throw new MobileError(x.message, 'refused', 422); return {}; };
const learnDo = async (c: Ctx, f: FormData): Promise<Out> => {
  const change = parseAdminChange(f); if (!change) return bad('That change was not understood.');
  try { await learn.save(me(c), change); } catch (e) { throw new MobileError(learnError(e), 'refused', 422); }
  return {};
};
const agentDo = (action: string, keys: string[]) => async (c: Ctx, v: Record<string, unknown>): Promise<Out> => {
  await rpc('agent_desk_do', { p_staff: me(c), p_action: action, p: Object.fromEntries(keys.map((k) => [k, k === 'on' || k === 'website' ? v[k] === true || v[k] === 'true' : str(v, k, 4000)])) }); return {};
};
/** Actions that need more than one database call, an rpc with the Admin's id, or a kit function. Same calls as the site's server actions. */
const RUNNERS: Record<string, (c: Ctx, v: Record<string, unknown>) => Promise<Out>> = {
  guide_rewrite_decide: async (c, v) => {
    const id = str(v, 'id'); if (!UUID.test(id)) return bad('Nothing to decide.');
    const approve = v.approve === true || v.approve === 'true';
    const r = await as<{ draft_md: string | null } | null>(c, 'admin_read', 'guide_rewrite_get', { id });
    await as(c, 'admin_do', 'guide_rewrite_decide', { id, approve, html: approve && r?.draft_md ? guideHtml(r.draft_md) : '' }); return {};
  },
  heal_resolve: async (c, v) => { await rpc('heal_resolve', { p_by: me(c), p: { incident: str(v, 'incident'), note: str(v, 'note') } }); return {}; },
  heal_save_fix: async (c, v) => { await rpc('heal_save_fix', { p_by: me(c), p: { incident: str(v, 'incident'), action: str(v, 'action') } }); return {}; },
  heal_toggle: async (c, v) => { await rpc('heal_playbook_toggle', { p_by: me(c), p: { id: str(v, 'id'), enabled: v.enabled === true || v.enabled === 'true' } }); return {}; },
  email_rule_set: async (c, v) => { await rpc('admin_email_rule_set', { p_by: me(c), p: { template: str(v, 'template'), mode: str(v, 'mode') || null } }); return {}; },
  investor_save: (c, v) => kit(adminSaveInvestor(investorDeps(), me(c), form(v))),
  investor_send_link: (c, v) => kit(adminSendLink(investorDeps(), me(c), form(v))),
  investor_save_document: (c, v) => kit(adminSaveDocument(investorDeps(), me(c), form(v))),
  investor_archive: (c, v) => kit(adminArchive(investorDeps(), me(c), form(v))),
  learn_settings: (c, v) => learnDo(c, form({ op: 'settings', pass_pct: v.pass_pct, gate: v.gate === true || v.gate === 'true' ? 'on' : '' })),
  learn_section: (c, v) => learnDo(c, form({ op: 'section', ...v })),
  learn_lesson: (c, v) => learnDo(c, form({ op: 'lesson', ...v })),
  learn_question: (c, v) => learnDo(c, form({ op: 'question', ...v })),
  learn_question_add: (c, v) => learnDo(c, form({ op: 'question_add', ...v })),
  learn_question_delete: (c, v) => learnDo(c, form({ op: 'question_delete', ...v })),
  agent_ask: agentDo('ask', ['role', 'title', 'detail']), agent_cancel: agentDo('cancel', ['id']), agent_retry: agentDo('retry', ['id']), agent_undo: agentDo('undo', ['id']),
  agent_switch: agentDo('switch', ['role', 'on']), agent_note: agentDo('note', ['role', 'note']),
  agent_know_add: agentDo('know_add', ['topic', 'ask', 'answer', 'website']), agent_know_on: agentDo('know_on', ['id']), agent_know_off: agentDo('know_off', ['id'])
};

export const adminHandlers: Handler[] = [
  { method: 'GET', pattern: '/admin/page/:key', auth: 'staff', perMinute: 60, run: async (c) => { const l = LOADERS[c.params.key ?? '']; if (!l) throw new MobileError('Not found.', 'not_found', 404); return l(c); } },
  { method: 'POST', pattern: '/admin/do', auth: 'staff', perMinute: 60, write: true, run: async (c) => {
    const r = readDo(c.body); if (!r.ok) throw new MobileError(r.message, 'bad_request', 400);
    const run = Object.prototype.hasOwnProperty.call(RUNNERS, r.key) ? RUNNERS[r.key] : undefined;
    if (run) return run(c, r.values);
    const a = ACTIONS[r.key]!;
    const p = buildParams(a, r.values); if (!p.ok) throw new MobileError(p.message, 'bad_request', 400);
    await as(c, a.call, a.name, p.p);
    return {};
  } },
  ...investorHandlers
];import type { ChoiceAdmin } from '@/features/email-choices/model';

