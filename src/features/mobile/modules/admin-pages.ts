// REQ-094, Admin slice: one builder per Admin page. Each takes what the website page reads from the database (same door
// names, same shapes) and returns the page model the app draws, with the website's own words. Pure code, unit tested.
import { KIND } from '../../../lib/lead-kinds.ts';
import { stop } from '../../../lib/dates.ts';
import { greetingDay } from '@almash/kit/greetings/model';
import { extra, greetingNote, type Greetings } from '../../greetings/words.ts';
import { cadExact, exact } from '../../../lib/cad.ts';
import { endsLine, TERMS_HELP, termsLine as termsOf, type PartnerTerms } from '../../partner/words.ts';
import { longDate, shortDay, shortWhen } from '../../../lib/dates.ts';
import { sourceName } from '../../../lib/source-words.ts';
import { CHANNEL_LABEL, pageName, type LensDevice } from '@almash/kit/lens/model';
import { ago, HEALTH_WORDS, replyHealth, type ReplyChannelRow } from '@almash/kit/reply-watch/model';
import { ACTION_WORDS, SOCIAL_EMPTY, SOCIAL_INTRO, STATE_WORDS, channelName, formatName, monthName, planSummary, postActions, type SocialPlan } from '@almash/kit/social/model';
import { SAMPLE_CONDITIONS, sourceMix, type MarketRow } from '../../../lib/market-words.ts';
import { agentName, agentState, changeRows, desksOf, knownParts, SOURCE_WORDS, STATUS_WORDS, type AgentKnowledge, type AgentOverview } from '@almash/kit/agents';
import { DONE as AGENT_DONE } from '../../agents/words.ts';
import type { StaffPagesData } from '../../staff-pages/model.ts';
import type { Act, AdminPage, Block, Field, Row, Tone } from './admin-shape.ts';
import { didWords } from '../../../lib/job-outcome.ts';
import { ADMIN_TITLE, ADMIN_WORDS, offWords, ruleWords, whoGets, type ChoiceAdmin } from '../../email-choices/model.ts';
import { ruleName } from '../../../lib/rule-name.ts';

export const when = (iso: string | null | undefined): string => shortWhen(iso);
export { exact };
const dollars = (cents: number | null | undefined): string => (cents === null || cents === undefined ? '' : String(cents / 100));
const ln = (head: string, v: unknown): string | null => (v === null || v === undefined || v === '' || v === false ? null : `${head}: ${String(v)}`);
const lines = (...a: Array<string | null>): string[] => a.filter((x): x is string => x !== null);
const tone = (s: string): Tone => (['approved', 'posted', 'published', 'active', 'live', 'done', 'passing', 'ok'].includes(s) ? 'ok' : ['failed', 'rejected', 'cancelled'].includes(s) ? 'bad' : s === 'paused' ? 'warn' : 'muted');
const card = (title: string, blocks: Block[], warn?: boolean): Block => ({ t: 'card', title, blocks, ...(warn ? { warn } : {}) });
const p = (text: string): Block => ({ t: 'p', text });
const rows = (empty: string, list: Row[]): Block => ({ t: 'rows', empty, rows: list });
const form = (id: string, act: Act): Block => ({ t: 'form', id, act });
/** A PDF the person picks on the phone; the app sends it to /admin/investor/upload. */
const pdfField = (label: string): Field => ({ name: 'file', label, kind: 'pdf' });
const text = (name: string, label: string, o: Partial<Field> = {}): Field => ({ name, label, kind: 'text', ...o });
const pick = (name: string, label: string, options: Array<[string, string]>, value?: string): Field => ({ name, label, kind: 'pick', options: options.map(([v, l]) => ({ value: v, label: l })), ...(value !== undefined ? { value } : {}) });

// ------------------------------------------------------------------ Overview
export interface Lead { id: string; created_at: string; kind: string; status: string; name: string | null; device: Record<string, string | undefined>; company: string | null; value_cents: number | null; intent_score: number; intent_level: string; owner_name: string | null; next_step: string | null; first_reply_at: string | null; first_reply_due_at: string | null }
export interface Today { leads: { pool: number; open: number; unanswered: number }; leads_today: number; leads_7d: number; quotes_today: number; quotes_7d: number; quote_people_7d: number; quote_requests_7d: number; todos_open: number; visitors_live: number; checks_failing: number; by_source: Array<{ source: string; leads: number; won: number }>; newest: Lead[] }
export interface StaffRow { id: string; name: string; role: string; active: boolean; last_sign_in_at: string | null }
const what = (l: Lead) => (l.kind === 'bulk' ? [l.company, l.device.device_count ? `${l.device.device_count} devices` : null].filter(Boolean).join(', ') : [l.device.model_name, l.device.storage, l.device.condition_label].filter(Boolean).join(', '));
export function overviewPage(t: Today, staff: StaffRow[], now = Date.now()): AdminPage {
  return { title: 'Overview', purpose: 'The business at a glance: quotes, leads, where they come from, and whether the site is healthy.', blocks: [
    { t: 'tiles', items: [{ k: 'Quotes, 7 days', v: String(t.quotes_7d), to: '/staff/quotes' }, { k: 'Leads, 7 days', v: String(t.leads_7d), to: '/staff/leads' }, { k: 'Quote to request', v: t.quote_people_7d ? `${Math.round((t.quote_requests_7d / t.quote_people_7d) * 100)}%` : 'n/a' },
      { k: 'Open pool', v: String(t.leads.pool), warn: t.leads.pool > 0, to: '/staff/leads?scope=pool' }, { k: 'Reply overdue', v: String(t.leads.unanswered), warn: t.leads.unanswered > 0 }, { k: 'Site checks failing', v: String(t.checks_failing), warn: t.checks_failing > 0, to: '/admin/health' }] },
    card('Leads by source, 30 days', [rows('No leads yet.', t.by_source.map((s) => ({ title: sourceName(s.source), lines: [`Leads: ${s.leads}`, `Won: ${s.won}`] })))]),
    card('Newest leads', [rows('No new leads.', t.newest.map((l) => {
      const overdue = l.status === 'new' && !l.first_reply_at && !!l.first_reply_due_at && new Date(l.first_reply_due_at).getTime() < now;
      return { title: `${when(l.created_at)}, ${l.name ?? 'No name'}`, to: `/staff/leads/${l.id}`, ...(overdue ? { badge: { text: 'reply overdue', tone: 'bad' as Tone } } : {}),
        lines: lines(ln('Type', KIND[l.kind] ?? l.kind), ln('What', what(l)), ln('Value', exact(l.value_cents)), ln('Intent', `${l.intent_level} ${l.intent_score}`), ln('Status', l.status), ln('Held by', l.owner_name ?? 'open pool'), ln('Next step', l.next_step)) };
    }))]),
    card('Staff', [p('People are added, given roles and suspended in the Almash hub. A suspended person loses access here on their next click.'),
      rows('Nobody has signed in yet.', staff.map((s) => ({ title: s.name, lines: lines(ln('Role', s.role), ln('Active', s.active ? 'Yes' : 'Suspended'), ln('Last sign-in', shortDay(s.last_sign_in_at))) })))])
  ] };
}

// ------------------------------------------------------------------ Seller, view as (read only)
export interface SellerView { home: { name: string | null; email: string; identity: string; paid_cents: number; payout_method: string | null } | null; sales: Array<{ id: string; code: string; title: string; status: string; quantity: number; offer_cents: number; bonus_cents: number; final_cents: number | null; route: string | null; offered_at: string | null; accepted_at: string | null; received_at: string | null; inspected_at: string | null; paid_at: string | null; payout: { status: string; amount_cents: number; method: string | null; sent_at: string | null } | null; devices: Array<{ n: number; model_name: string; storage: string | null; quoted: string; graded: string | null }>; messages: Array<{ sender: string; body: string; at: string }> }> }
export function sellerPage(id: string, d: SellerView): AdminPage {
  const h = d.home!;
  return { title: `Viewing as ${h.name ?? 'seller'}`, purpose: 'Read only. This is what the seller sees in their account. Nothing here can be changed, and this view is recorded in the audit log.', blocks: [
    card('Account', [{ t: 'kv', rows: ([['Email', h.email], ['ID check', h.identity], ['Payout method', h.payout_method ?? ''], ['Paid so far', exact(h.paid_cents)]] as Array<[string, string]>).filter(([, v]) => v !== '') }]),
    card('Join another account into this one', [p('For one person with two accounts. Their sales, ID check, payouts and updates move here, and both addresses sign in to this account. Both addresses get an email saying so. This cannot be undone from the portal.'),
      form('merge', { key: 'seller_merge', label: 'Join the accounts', hidden: { keep_id: id }, confirm: 'Move everything from that account into this one?', done: 'Joined.',
        fields: [text('merge_email', 'Email address of the other account', { kind: 'email', required: true }), text('reason', 'Why they are the same person', { required: true, max: 300, hint: 'The seller asked by phone and confirmed both addresses' })] })]),
    ...d.sales.map((s) => card(`${s.code}: ${s.title}`, [{ t: 'kv', rows: ([['Status', upFirst(String(s.status).replace(/_/g, ' '))], ['Devices', String(s.quantity)], ['Offer', exact(s.offer_cents)], ['Bonus', s.bonus_cents ? exact(s.bonus_cents) : ''], ['Final', s.final_cents === null ? '' : exact(s.final_cents)], ['Route', s.route ?? ''], ['Offered', when(s.offered_at)], ['Accepted', when(s.accepted_at)], ['Received', when(s.received_at)], ['Inspected', when(s.inspected_at)], ['Paid', when(s.paid_at)],
      ['Payout', s.payout ? `${s.payout.status}, ${exact(s.payout.amount_cents)}${s.payout.method ? `, ${s.payout.method}` : ''}${s.payout.sent_at ? `, ${when(s.payout.sent_at)}` : ''}` : '']] as Array<[string, string]>).filter(([, v]) => v !== '') },
      rows('', s.devices.map((x) => ({ title: `${x.n}. ${x.model_name}${x.storage ? ` ${x.storage}` : ''}`, lines: lines(ln('Quoted', x.quoted), ln('Graded', x.graded)) }))),
      rows('', s.messages.map((m) => ({ title: `${m.sender === 'staff' ? 'Staff' : 'Seller'}, ${when(m.at)}`, lines: [m.body] })))]))
  ] };
}

// ------------------------------------------------------------------ Staff access
export interface AccessRow { id: string; name: string; role: string; last_seen_at: string | null; suspended_at: string | null; reason: string | null; restore_requested_at: string | null; money_code?: boolean }
export function staffAccessPage(d: { days: number; rows: AccessRow[] }): AdminPage {
  const out = d.rows.filter((r) => r.suspended_at);
  return { title: 'Staff access', purpose: `A staff account not used for ${d.days} days in a row is suspended; the person is warned first and can ask for access back. The number of days is in Settings, Staff.`, blocks: [
    card(`Suspended (${out.length})`, [rows('Nobody is suspended.', out.map((r) => ({ title: r.name, ...(r.restore_requested_at ? { badge: { text: `asked back ${when(r.restore_requested_at)}`, tone: 'warn' as Tone } } : {}),
      lines: lines(ln('Role', r.role), ln('Since', when(r.suspended_at)), ln('Why', r.reason)), acts: [{ key: 'staff_restore', label: 'Restore access', hidden: { staff_id: r.id }, done: 'Restored. They have been emailed.' }] })))], out.some((r) => r.restore_requested_at)),
    card('Everyone', [rows('Nothing here yet.', d.rows.map((r) => ({ title: r.name, badge: r.suspended_at ? { text: 'suspended', tone: 'bad' as Tone } : { text: 'active', tone: 'ok' as Tone }, lines: lines(ln('Role', r.role), ln('Last used the portal', when(r.last_seen_at) || 'not yet'), r.money_code ? 'Money codes: set up. Lost the phone? Clear them on the website, Staff access.' : null) })))])
  ] };
}

// ------------------------------------------------------------------ Settings
export interface Setting { key: string; value: string | number | boolean; label: string; grp: string; is_public: boolean }
export interface LegalRow { code: string; version: number; title: string; status: string; body_md?: string; sign_by?: string | null }
export interface EmailRule { template: string; label: string | null; default: 'now' | 'digest' | 'off'; mine: 'now' | 'digest' | 'off' | null; locked: boolean }
export const GROUPS: Record<string, string> = { site: 'Site facts and promises', pricing: 'Pricing rules', leads: 'Leads and timers', sales: 'Offers, routes and returns', payout: 'Payout methods and limits', identity: 'ID checks and seller accounts', email: 'Email', search: 'Search', bulk: 'Bulk deals', careers: 'Careers', chat: 'Chat and the assistant', reviews: 'Reviews', games: 'Prize game', partners: 'Referral partners', outreach: 'Outreach', shop: 'Shop', risk: 'Risk and data retention', usage: 'Usage guard', access: 'Sign-in and API access' };
const upFirst = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
export function settingsPage(rowsIn: Setting[], legal: LegalRow[], emailRules: EmailRule[], choices: ChoiceAdmin[] = []): AdminPage {
  const groups: Array<[string, string]> = [...Object.entries(GROUPS), ...[...new Set(rowsIn.map((r) => r.grp))].filter((g) => !(g in GROUPS)).map((g): [string, string] => [g, upFirst(g)])];
  const one = (r: Setting): Row => {
    const f: Field = typeof r.value === 'boolean' ? { name: 'value', label: r.label, kind: 'bool', value: r.value } : typeof r.value === 'number' ? { name: 'value', label: r.label, kind: 'number', value: r.value } : { name: 'value', label: r.label, kind: 'text', value: String(r.value), max: 300 };
    return { title: r.label, ...(r.is_public ? { badge: { text: 'shown on the site', tone: 'muted' as Tone } } : {}), acts: [{ key: 'setting_set', label: 'Save', hidden: { key: r.key }, done: 'Saved.', fields: [f] }] };
  };
  return { title: 'Settings', purpose: 'Every price rule, limit and promise the site shows. A change takes effect within five minutes and is recorded in the audit log.', blocks: [
    ...groups.map(([g, title]) => card(title, [rows('No settings in this group.', rowsIn.filter((r) => r.grp === g).map(one))])).filter((c) => c.t === 'card' && (c.blocks[0] as { rows: Row[] }).rows.length > 0),
    card('Emails to you', [p('Staff emails to an Admin come in one daily email at 07:00, except those you choose to get at once (at most 3 an hour; more wait for the daily email). Security codes, legal notices, pay and receipts always come at once. Everything still shows in the bell.'),
      rows('No staff emails yet.', emailRules.map((e) => ({ title: ruleName(e), ...(e.locked ? { lines: ['Always at once'] } : { acts: [{ key: 'email_rule_set', label: 'Save', hidden: { template: e.template }, done: 'Saved.',
        fields: [pick('mode', 'How it comes', [['', `Default (${{ now: 'At once', digest: 'Daily email', off: 'Off' }[e.default]})`], ['now', 'At once'], ['digest', 'Daily email'], ['off', 'Off']], e.mine ?? '')] }] }) })))]),
    ...(choices.length ? [card(ADMIN_TITLE, [p(ADMIN_WORDS), rows('', choices.map((r) => ({ title: r.label, lines: [whoGets(r), ruleWords(r), ...(offWords(r) ? [`Switched off: ${offWords(r)}`] : [])] })))])] : []),
    card('Legal texts', [p('The site shows the newest approved version. A draft is shown until one is approved. Approve only after the lawyer has reviewed the wording.'),
      rows('No legal texts.', legal.map((l) => ({ title: `${l.title}, version ${l.version}`, badge: { text: l.code === 'partner_terms' && l.status === 'draft' ? 'waits for the lawyer' : l.status, tone: l.status === 'approved' ? 'ok' as Tone : 'warn' as Tone }, ...(l.sign_by ? { lines: [`Sign by ${longDate(l.sign_by)}`] } : {}),
        ...(l.code !== 'partner_terms' && l.status === 'draft' ? { acts: [{ key: 'legal_approve', label: 'Approve', hidden: { code: l.code, version: l.version }, confirm: 'Approve this wording for the public site?', done: 'Approved.' }] } : {}) })))]),
    ...legal.filter((l) => l.code === 'partner_terms').slice(0, 1).map(partnerTermsCard)
  ] };
}

/** The newest version of the partner terms. An action of the app carries 8,000 characters, so a longer text is changed on the website. */
function partnerTermsCard(t: LegalRow): Block {
  const body = t.body_md ?? '', fits = body.length <= 7500;
  return card('Partner program terms', [p(TERMS_HELP), ...(fits ? [form('partner_terms', { key: 'legal_save', label: 'Save as a new draft', hidden: { code: t.code, title: t.title }, done: 'Saved as a new draft. Nothing changes for partners until you approve it.', fields: [text('body_md', `Version ${t.version}, ${t.status}`, { kind: 'long', value: body, max: 8000, required: true })] })] : [p('This text is long: change it on the website, under Settings.')]),
    ...(t.status === 'draft' ? [form('partner_terms_ok', { key: 'legal_approve', label: `Approve version ${t.version}`, hidden: { code: t.code, version: t.version }, confirm: 'Has the lawyer read this version? Every partner gets an email now and signs it on their page.', done: 'Approved. Each partner gets an email to sign.', fields: [text('sign_by', 'Last day to sign, like 2027-01-31 (empty: the days in Settings, partners)', { max: 10 })] })] : [])]);
}

// ------------------------------------------------------------------ KPIs
export interface Score { name: string; role: string; month: string; mode_today: string | null; rows: Array<{ kpi: string; label: string; unit: string; target: number; value: number | null; met: boolean | null }> }
export interface Target { kpi: string; role: string; label: string; unit: string; target: number; higher_is_better: boolean }
export function kpisPage(d: { targets: Target[]; people: Score[] }): AdminPage {
  return { title: 'KPIs', purpose: "Each person's measures this month against the targets for their role. Change a target here; everyone's scorecard uses it at once.", blocks: [
    ...d.people.map((x) => card(`${x.name}, ${x.role}${x.mode_today ? `, ${x.mode_today} today` : ''}`, [rows('', x.rows.map((r) => ({ title: r.label, ...(r.met === null ? {} : { badge: { text: r.met ? 'on target' : 'below target', tone: r.met ? 'ok' as Tone : 'warn' as Tone } }),
      lines: [`This month: ${r.value === null ? 'no data yet' : `${r.value} ${r.unit}`}`, `Target: ${r.target} ${r.unit}`] })))])),
    card('Targets', [rows('Nothing here yet.', d.targets.map((t) => ({ title: `${t.role}: ${t.label}`, lines: [t.higher_is_better ? 'Higher is better' : 'Lower is better'],
      acts: [{ key: 'kpi_target_set', label: 'Save', hidden: { kpi: t.kpi }, done: 'Saved.', fields: [text('target', `Target (${t.unit})`, { kind: 'number', value: String(t.target) })] }] })))])
  ] };
}

// ------------------------------------------------------------------ Growth
export interface Prize { id: string; label: string; short: string; cents: number; min_sale_cents: number; weight: number; active: boolean; odds_pct: number | null }
export interface Partner extends Partial<PartnerTerms> { held_why?: string | null; id: string; name: string; slug: string; contact_email: string | null; commission_cents: number; active: boolean; next_cents?: number | null; next_from?: string | null; token: string; leads: number; sales_paid: number; owed_cents: number; to_pay_cents?: number; paid_cents: number }
export interface Campaign { id: string; subject: string; audience: string; status: string; created_at: string; sent_at: string | null; queued: number; sent: number }
export interface Post { id: string; body: string; link: string | null; channels: string[]; publish_at: string; status: string; error: string | null }
export interface AiUsage { today: Array<{ feature: string; calls: number; cents: number; refused: number; paused: boolean }>; days: unknown[]; cap_cents: number; enabled: boolean }
export interface GrowthData { g: { prizes: Prize[]; stats: { plays_30d: number; claims_30d: number; codes_used: number; bonus_paid_cents: number } }; partners: Partner[]; c: { rows: Campaign[]; reach: Record<string, number>; per_day: number }; ai: AiUsage; social: { rows: Post[]; per_day: number; on: boolean }; plan: SocialPlan; greetings: Greetings }
export const AUD: Record<string, string> = { all: 'Everyone who agreed to email', sellers: 'Sellers with an account', leads_no_sale: 'People who asked but did not sell' };
const SOCIAL_DONE: Record<string, string> = { save: 'Saved as a draft: approve it again.', regenerate: 'Written again. Read it, then approve it.', approve: 'Approved: it goes out at its time.', reject: 'Set aside.', posted: 'Marked as posted.' };
export function growthPage(d: GrowthData, appUrl: string): AdminPage {
  const { g, partners, c, ai, social, plan, greetings } = d, gift = greetings.settings;
  const drafts = plan.rows.filter((x) => x.status === 'draft');
  return { title: 'Growth', purpose: 'The prize game, referral partners, campaigns and the assistant. Every amount here is paid on top of a sale, never instead of one.', blocks: [
    card('Prize game', [{ t: 'kv', rows: [['Games shown and played, 30 days', String(g.stats.plays_30d)], ['Codes claimed, 30 days', String(g.stats.claims_30d)], ['Codes used on a sale', String(g.stats.codes_used)], ['Bonus paid out', exact(g.stats.bonus_paid_cents)]] },
      p('The database draws each prize by its weight. Turn the game on or off, and set when it shows, in Settings, games. A weight of 0 takes a prize off the wheel.'),
      rows('Nothing here yet.', g.prizes.map((x) => ({ title: x.label, lines: [`Chance: ${x.odds_pct !== null ? `${x.odds_pct}%` : 'off'}`], acts: [{ key: 'game_prize_save', label: 'Save', hidden: { id: x.id }, done: 'Saved.',
        fields: [text('cents', 'Bonus in dollars', { kind: 'money', value: dollars(x.cents) }), text('min_sale_cents', 'Smallest sale in dollars', { kind: 'money', value: dollars(x.min_sale_cents) }), text('weight', 'Weight', { kind: 'number', value: String(x.weight) })] }] })))]),
    card('Social posts', [p(`Write a post, choose the time and it goes to the Facebook page and, with a picture, to Instagram. Up to ${social.per_day} a day; switch posting off in Settings, growth. Plain words, no long dashes, our own prices only.`),
      form('social', { key: 'social_save', label: 'Schedule the post', done: 'Scheduled.', fields: [text('body', 'Post', { kind: 'long', required: true, max: 2000, hint: 'Prices for the iPhone 14 went up this week. See yours in a minute.' }), text('link', 'Link on our site (optional)', { hint: 'https://buybackprogram.ca/worth/iphone-14' }), text('image_url', 'Picture link (needed for Instagram)', { hint: 'https://' }),
        { name: 'channels', label: 'Where', kind: 'pick', value: 'facebook', options: [{ value: 'facebook', label: 'Facebook' }, { value: 'facebook,instagram', label: 'Facebook and Instagram' }, { value: 'instagram', label: 'Instagram' }] }, { name: 'publish_at', label: 'When (Toronto time)', kind: 'time', required: true, hint: '2026-12-01 14:30' }] }),
      rows('No posts yet.', social.rows.filter((x) => x.status !== 'draft').map((x) => ({ title: x.body.slice(0, 140), badge: { text: x.status, tone: x.status === 'posted' ? 'ok' as Tone : x.status === 'failed' ? 'bad' as Tone : 'muted' as Tone }, lines: lines(ln('Where', x.channels.join(', ')), ln('When', when(x.publish_at)), ln('Error', x.error)),
        ...(x.status === 'scheduled' ? { acts: [{ key: 'social_cancel', label: 'Cancel', hidden: { id: x.id }, done: 'Cancelled.' }] } : {}) })))]),
    // the social plan from the kit (almash REQ-008, REQ-078): the same words and actions as the web page
    card(`Social plan: ${monthName(plan.month)}`, [p(`${SOCIAL_INTRO} An approved post goes to the Facebook page at its time by itself.`), p(planSummary(plan)),
      ...(drafts.length > 1 ? [rows('', [{ title: `${drafts.length} drafts to approve`, acts: [{ key: 'social_decide', label: `Approve all ${drafts.length} drafts`, hidden: { id: drafts[0]!.id, do: 'approve_all' }, done: 'Every draft is approved.' }] }])] : []),
      rows(SOCIAL_EMPTY, plan.rows.map((x) => {
        const acts = postActions(x.status);
        return { title: `${x.day} at ${x.time} · ${channelName(x.channel)} · ${formatName(x.format)} · ${x.pillar}`, badge: { text: STATE_WORDS[x.status] ?? x.status, tone: x.status === 'posted' || x.status === 'approved' ? 'ok' as Tone : 'muted' as Tone },
          lines: lines(x.caption, ln('Link', x.path), ln('By', x.by), ln('Post', x.posted_url)),
          acts: acts.map((a) => ({ key: 'social_decide', label: ACTION_WORDS[a], hidden: { id: x.id, do: a }, done: SOCIAL_DONE[a],
            ...(a === 'save' ? { fields: [text('caption', 'Post', { kind: 'long', value: x.caption, max: 2200 })] } : a === 'posted' ? { fields: [text('url', 'Link to the post (optional)', { hint: 'https://' })] } : {}) })) };
      }))]),
    card('Referral partners', [p('Off until you add one. A partner shares their link; a request that arrives through it within 30 days is tied to them, and each paid sale earns their commission per device. They see their own page by private link, with no seller details. They sign the partner terms there once you approve a version in Settings, Legal texts. A partner is paid by an approved monthly statement, with the payout run.'),
      form('partner', { key: 'partner_save', label: 'Add or update a partner', done: 'Saved.', fields: [text('name', 'Name', { max: 80 }), text('slug', 'Link name (letters, digits, dashes)', { max: 40, hint: 'for-example-repair-shop' }), text('contact_email', 'Contact email', { kind: 'email' }), text('commission_cents', 'Commission per paid device, in dollars', { kind: 'money' })] }),
      rows('No partners yet.', partners.map((x) => ({ title: x.name, lines: lines(`${appUrl}/?ref=${x.slug}`, ln('For each device', `${exact(x.commission_cents)}${typeof x.next_cents === 'number' ? `, ${exact(x.next_cents)} from ${x.next_from}` : ''}`), ln('Leads', x.leads), ln('Paid sales', x.sales_paid), ln('Owed', exact(x.owed_cents)), ln('Paid', exact(x.paid_cents)), ln('Terms', termsOf(x)?.text), endsLine(x), x.held_why ? `${cadExact(x.held_cents ?? 0)} waits. ${x.held_why}` : null),
        ...(x.held_why || (termsOf(x)?.tone ?? 'ok') !== 'ok' ? { badge: { text: x.held_why ? 'money waits' : 'to sign', tone: x.held_why ? 'bad' as Tone : 'warn' as Tone } } : {}),
        acts: [...(x.to_pay_cents ? [{ key: 'partner_pay', label: `Mark ${cadExact(x.to_pay_cents)} paid`, money: true as const, hidden: { id: x.id }, done: 'Recorded.', fields: [text('reference', 'Payment reference', { max: 80 })] }] : []),
          x.active && !x.ends_on ? { key: 'partner_end', label: 'End the partnership', danger: true, hidden: { id: x.id }, confirm: `End the partnership with ${x.name}? They get an email with the last day, after the notice set in Settings, partners.`, done: 'They get an email with the last day.' }
            : { key: 'partner_keep', label: x.active ? 'Keep the partnership' : 'Start it again', hidden: { id: x.id }, done: 'The partnership goes on. They get an email.' }] })))]),
    card('Email campaigns', [p(`Sent only to people who may get marketing email from BuyBack Program, each with a one-click unsubscribe. At most ${c.per_day} a day: a larger list goes out over the following days by itself.`),
      { t: 'kv', rows: Object.entries(c.reach).map(([k, n]): [string, string] => [AUD[k] ?? k, String(n)]) },
      form('campaign', { key: 'campaign_save', label: 'Save as a draft', done: 'Saved. Send it from the list.', fields: [text('subject', 'Subject (5 to 70 characters)', { max: 70 }), text('heading', 'Heading', { max: 90 }), text('body', 'Text', { kind: 'long', max: 4000 }), text('button_label', 'Button words (optional)', { max: 40, hint: 'Get my quote' }), text('button_path', 'Button page on this site', { max: 120, value: '/#estimator' }), pick('audience', 'Who gets it', Object.entries(AUD))] }),
      rows('No campaigns yet.', c.rows.map((x) => ({ title: x.subject, lines: lines(ln('To', AUD[x.audience] ?? x.audience), x.status === 'draft' ? null : `${x.sent} of ${x.queued} sent, ${when(x.sent_at)}`),
        ...(x.status === 'draft' ? { acts: [{ key: 'campaign_send', label: 'Send', money: true, hidden: { id: x.id }, confirm: 'Send this campaign now? It goes out over the next days at the daily pace.', done: 'Queued.' }] } : {}) })))]),
    card('Holiday greetings', [p(`${greetingNote(greetings)} Change the gift, the words and the days on the website, under Growth.`),
      { t: 'kv', rows: [['Status', gift.enabled ? 'on' : 'off'], ['Bonus code', gift.discount_bps ? `${extra(gift.discount_bps, gift.max_discount_cents)}, good for ${gift.valid_days} days` : 'none']] },
      rows('No holidays left.', greetings.rows.filter((x) => x.enabled && x.next_on).slice(0, 5).map((x) => ({ title: x.name, lines: lines(greetingDay(x.next_on!), x.greeting, x.last ? `Last: ${x.last.queued} of ${x.last.people} people` : null) })))]),
    card('Assistant (chat answers)', [{ t: 'kv', rows: [['Status', ai.enabled ? 'on' : 'off'], ['Daily allowance per feature', exact(ai.cap_cents)]] },
      rows('No use today.', ai.today.map((u) => ({ title: u.feature, badge: u.paused ? { text: 'paused', tone: 'warn' as Tone } : { text: 'running', tone: 'ok' as Tone }, lines: [`Calls: ${u.calls}`, `Cost: $${(u.cents / 100).toFixed(2)}`, `Refused: ${u.refused}`] }))),
      p('Prices in chat always come from the price table. The assistant only words answers from the FAQ; anything else goes to Sales.')])
  ] };
}

// ------------------------------------------------------------------ Marketing
export interface Marketing {
  events: Array<{ id: string; slug: string; title: string; starts_at: string; ends_at: string; town: string; status: string }>;
  videos: Array<{ id: string; title: string; seconds: number; caption: string; cover_text: string; status: string; error: string | null; script: Array<{ s: number; text: string }>; publish_at: string | null }>;
  next_slot: string | null; scenes: Array<{ slug: string; label: string }>; models: Array<{ slug: string; name: string }>;
  photos: Array<{ id: string; label: string; source: string; status: string; error: string | null }>;
  imports: Array<{ id: string; folder_id: string; status: string; found: number; added: number; error: string | null; created_at: string }>;
  ads: Array<{ id: string; code: string; channel: string; kind: string; headline: string; daily_cents: number; status: string; paused_reason: string | null; spend7: number; leads7: number }>;
  ads_rules: { cap: number; max_per_lead: number; rise_pct: number };
  directories: Array<{ slug: string; name: string; url: string; kind: string; status: string; listing_url: string | null; note: string | null }>;
  channels: Array<{ id: string; name: string; token: string; format: string; active: boolean; pulls: number; last_pull_at: string | null }>;
  answers: Record<string, string>;
}
export function marketingPage(d: Marketing, appUrl: string): AdminPage {
  const models = d.models.map((m): [string, string] => [m.slug, m.name]);
  const a = (key: string, label: string, hidden: Act['hidden'], o: Partial<Act> = {}): Act => ({ key, label, hidden, ...o });
  return { title: 'Marketing', purpose: 'Events, short videos, marketing photos, advertising and directory listings. Videos and photos are made from our own prices and wait for your approval.', blocks: [
    card('Events', [p('A trade-in day or a drive at a school or office. Published events show on the events page until they end.'),
      form('event', { key: 'event_save', label: 'Save the event (as a draft)', done: 'Saved. Publish it below.', fields: [text('title', 'Title', { max: 90, required: true, hint: 'Back to school trade-in day' }), text('slug', 'Page address', { max: 60, required: true, hint: 'back-to-school-toronto' }), text('summary', 'Summary (one or two sentences)', { kind: 'long', max: 300, required: true }), text('body', 'More detail (optional)', { kind: 'long', max: 4000 }),
        { name: 'starts_at', label: 'Starts (Toronto time)', kind: 'time', required: true, hint: '2026-12-01 14:30' }, { name: 'ends_at', label: 'Ends', kind: 'time', required: true, hint: '2026-12-01 16:30' }, text('place_name', 'Place', { max: 120, required: true }), text('address', 'Street address', { max: 200, required: true }), text('town', 'Town', { max: 60, required: true })] }),
      rows('No events yet.', d.events.map((e) => ({ title: e.title, badge: { text: e.status, tone: tone(e.status) }, lines: lines(ln('When', when(e.starts_at)), ln('Town', e.town)),
        acts: [...(e.status !== 'published' ? [a('event_status', 'Publish', { id: e.id, status: 'published' }, { done: 'Published.' })] : []), ...(e.status !== 'cancelled' ? [a('event_status', 'Cancel', { id: e.id, status: 'cancelled' }, { confirm: 'Cancel this event? Its page stops showing.', done: 'Cancelled.' })] : [])] })))]),
    card('Short videos', [p(`A vertical video for a model from today's price table: the hook, the top and lowest price, the steps and the ask. Then schedule it into the next available slot${d.next_slot ? ` (next: ${when(d.next_slot)})` : ''}. Slots are in Settings, media.`),
      form('video', { key: 'video_draft', label: 'Make the video', done: 'Queued for rendering.', fields: [pick('model', 'Model', models), pick('seconds', 'Length', [15, 20, 30, 45, 60].map((n): [string, string] => [String(n), `${n} seconds`]), '20')] }),
      rows('No videos yet.', d.videos.map((v) => ({ title: v.title, badge: { text: v.status, tone: tone(v.status) }, lines: lines(v.script.map((l) => l.text).join(' / '), ln('Cover', v.cover_text), ln('Publish', when(v.publish_at)), ln('Error', v.error)),
        acts: [...(v.status === 'ready' ? [a('video_schedule', 'Schedule', { id: v.id }, { done: 'Scheduled.' })] : []), ...(['queued', 'ready', 'scheduled', 'failed'].includes(v.status) ? [a('video_cancel', 'Cancel', { id: v.id }, { done: 'Cancelled.' })] : [])] })))]),
    card('Marketing photos', [p('A model in a scene, made by the image model, or photos from a shared Google Drive folder. Approve a photo before it is used; approved photos have a public link for posts.'),
      form('photo', { key: 'marketing_photo_queue', label: 'Make the photo', done: 'Queued.', fields: [pick('model', 'Model', models), pick('scene', 'Scene', d.scenes.map((s): [string, string] => [s.slug, s.label]))] }),
      form('drive', { key: 'drive_import_start', label: 'Import the folder', done: 'Queued. The photos appear below for approval.', fields: [text('folder', 'Shared Google Drive folder link', { hint: 'https://drive.google.com/drive/folders/...' })] }),
      ...(d.imports.length ? [p(`Imports: ${d.imports.map((i) => `${when(i.created_at)} ${i.status}${i.status === 'done' ? `, ${i.added} of ${i.found} added` : ''}${i.error ? ` (${i.error})` : ''}`).join('; ')}`)] : []),
      rows('No photos yet.', d.photos.map((x) => ({ title: x.label, badge: { text: x.status, tone: tone(x.status) }, lines: lines(ln('From', x.source), ln('Error', x.error)),
        ...(x.status === 'done' ? { acts: [a('marketing_photo_decide', 'Approve', { id: x.id, approve: 'true' }, { done: 'Approved.' }), a('marketing_photo_decide', 'Reject', { id: x.id, approve: 'false' }, { done: 'Rejected.' })] } : {}) })))]),
    card('Advertising', [{ t: 'kv', rows: [['Most all campaigns spend in a day', exact(d.ads_rules.cap)], ['Pause above this cost per lead (7 days)', exact(d.ads_rules.max_per_lead)], ["Draft a campaign when a model's top price rises by", `${d.ads_rules.rise_pct}%`]] },
      p('Each ad links to our page with its campaign tag, so its leads are counted here. The daily job pauses a campaign that costs too much per lead and stops everything at the daily cap. Rules are in Settings, ads; nothing is spent until the ad account keys are set on the server.'),
      form('ad', { key: 'ad_save', label: 'Save the campaign (as a draft)', done: 'Saved. Start it below.', fields: [pick('channel', 'Channel', [['google', 'Google'], ['meta', 'Facebook and Instagram']]), pick('kind', 'Kind', [['model', 'One model'], ['brand', 'BuyBack Program'], ['business', 'Business sellers']]), pick('model', 'Model (for one model)', models), text('headline', 'Headline', { max: 90, required: true }), text('body', 'Text', { kind: 'long', max: 300, required: true }), text('daily_cents', 'Daily budget in dollars', { kind: 'money', required: true })] }),
      rows('No campaigns yet.', d.ads.map((x) => ({ title: x.headline, badge: { text: x.status, tone: tone(x.status) }, lines: lines(`${x.channel}, ${x.kind}, tag ${x.code}`, ln('A day', exact(x.daily_cents)), ln('Spent, 7 days', exact(x.spend7)), ln('Leads, 7 days', x.leads7), ln('Why paused', x.paused_reason)),
        acts: [x.status !== 'active' ? a('ad_status', 'Start', { id: x.id, status: 'active' }, { done: 'Started.' }) : a('ad_status', 'Pause', { id: x.id, status: 'paused' }, { done: 'Paused.' }), a('ad_status', 'End', { id: x.id, status: 'ended' }, { confirm: 'End this campaign?', done: 'Ended.' })] })))]),
    card('Directories and listings', [p('Sign up once on each, with the same answers below (name, address, phone and website must match everywhere). Mark each one as you go.'),
      { t: 'kv', rows: Object.entries(d.answers).map(([k, v]): [string, string] => [k.charAt(0).toUpperCase() + k.slice(1), v]) },
      rows('Nothing here yet.', d.directories.map((x) => ({ title: x.name, badge: { text: x.status.replace('_', ' '), tone: tone(x.status) }, lines: lines(x.url, ln('Kind', x.kind), ln('Our listing', x.listing_url)),
        acts: [{ key: 'directory_set', label: 'Save', hidden: { slug: x.slug }, done: 'Saved.', fields: [pick('status', 'Status', [['to_do', 'to do'], ['submitted', 'submitted'], ['live', 'live'], ['not_used', 'not used']], x.status), text('listing_url', 'Listing link', { value: x.listing_url ?? '', hint: 'https://' })] }] }))),
      p('Price feeds for partner sites and directories'),
      form('channel', { key: 'channel_add', label: 'Add a feed', done: 'Added.', fields: [text('name', 'Who it is for', { max: 80 }), pick('format', 'Format', [['json', 'JSON'], ['csv', 'CSV']])] }),
      rows('No feeds yet.', d.channels.map((x) => ({ title: x.name, lines: lines(`${appUrl}/api/feeds/${x.token}`, ln('Pulls', x.pulls), ln('Last pulled', x.last_pull_at ? when(x.last_pull_at) : 'never'), x.active ? null : 'Off'),
        ...(x.active ? { acts: [a('channel_off', 'Turn off', { id: x.id }, { confirm: 'Turn this feed off? Its link stops working.', done: 'Off.' })] } : {}) })))])
  ] };
}

// ------------------------------------------------------------------ Search
export interface Seo { sitemap_urls: number; models_priced: number; models_total: number; places: number; carrier: Array<{ province: string; days_min: number; days_max: number; confirmed: boolean; region_on: boolean }>; indexnow: { waiting: number; sent_24h: number }; gsc_connected: boolean | null; redirects: Array<{ from: string; to: string }> }
export interface Gsc { link: { status: string; account_email: string | null; property: string | null; last_sync_at: string | null; last_error: string | null; window_start: string | null; window_end: string | null; clicks: number; impressions: number; ctr: number | null; position: number | null; sitemap_at: string | null }; vault: boolean; pages: Array<{ path: string; clicks: number; impressions: number; ctr: number | null; position: number | null }>; queries: Array<{ query: string; page: string; clicks: number; impressions: number; position: number | null }>; coverage: Record<string, number>; not_indexed: Array<{ path: string; state: string; inspected_at: string }>; rewrite: Array<{ path: string; reason: string; impressions: number; position: number | null; queries: Array<{ query: string }> }> }
export interface SeoDrafts { waiting: Array<{ id: string; kind: string; target: string; body: string; source: string }>; queued: number; models_without: number }
export interface HowtoFull { slug: string; title: string; summary: string; minutes: number; body_md: string }
const pct1 = (n: number | null) => (n === null ? '' : `${(n * 100).toFixed(1)}%`);
const pos1 = (n: number | null) => (n === null ? '' : Number(n).toFixed(1));
const BUCKET: Record<string, string> = { indexed: 'Indexed', crawled: 'Crawled, not indexed', discovered: 'Found, not crawled', unknown: 'Unknown to Google', other: 'Other' };
export function seoPage(d: Seo, g: Gsc, drafts: SeoDrafts, grid: { indexed: number; total: number; bases: number; places: number } | null, guides: HowtoFull[]): AdminPage {
  const n = (x: number) => x.toLocaleString('en-CA');
  const connected = g.link.status === 'connected';
  const gscBlocks: Block[] = [card('Search Console', connected
    ? [{ t: 'note', kind: 'ok', text: `Connected. ${g.link.property ?? 'Property not picked yet'}, as ${g.link.account_email ?? 'a Google account'}.` },
      p(`${n(g.link.clicks)} clicks, ${n(g.link.impressions)} shown, click rate ${pct1(g.link.ctr) || '0%'}, average position ${pos1(g.link.position) || 'none'}.${g.link.last_sync_at ? ` Last read ${when(g.link.last_sync_at)}, for ${g.link.window_start} to ${g.link.window_end}.` : ' Not read yet: the first read happens within an hour.'}${g.link.sitemap_at ? ` Sitemap sent ${stop(when(g.link.sitemap_at))}` : ''}`),
      ...(g.link.last_error ? [{ t: 'note' as const, kind: 'bad' as const, text: g.link.last_error }] : []), { t: 'btn', act: { key: 'gsc_disconnect', label: 'Disconnect Google', done: 'Google is disconnected.' } }]
    : [p(g.link.status === 'error' ? 'Google no longer accepts the connection. Connect again.' : 'Not connected yet. Once connected, the site reads clicks, searches and index coverage once a day and sends the sitemap.'),
      ...(g.link.last_error ? [{ t: 'note' as const, kind: 'bad' as const, text: g.link.last_error }] : []),
      p('Connecting needs a Google sign-in in a browser. The Admin does that step on the website once; the figures then show here.')])];
  if (connected) gscBlocks.push(
    card('Index coverage', [Object.keys(g.coverage).length === 0 ? p('No page inspected yet. A few pages are inspected each day.') : p(`${Object.entries(g.coverage).map(([b, c]) => `${c} ${BUCKET[b] ?? b}`).join(', ')}.`), rows('', g.not_indexed.map((x) => ({ title: x.path, lines: [`Google says: ${x.state}`, `Checked: ${when(x.inspected_at)}`] })))]),
    card('Top pages', [rows('No figures yet.', g.pages.map((x) => ({ title: x.path, lines: [`Clicks: ${x.clicks}`, `Shown: ${x.impressions}`, `Click rate: ${pct1(x.ctr)}`, `Position: ${pos1(x.position)}`] })))]),
    card('Top searches', [rows('No figures yet.', g.queries.map((x) => ({ title: x.query, lines: [x.page, `Clicks: ${x.clicks}`, `Shown: ${x.impressions}`, `Position: ${pos1(x.position)}`] })))]),
    card('Pages worth writing again', [rows('None right now. A page lands here when it ranks at position 8 to 20, or is shown often and rarely clicked.', g.rewrite.map((x) => ({ title: x.path, lines: [x.reason === 'position' ? 'Close to page one' : 'Shown, rarely clicked', `Shown: ${x.impressions}`, `Searches: ${x.queries.map((q) => q.query).join(', ')}`] })))]));
  return { title: 'Search', purpose: 'Which pages search engines may index. A page is listed only with a current offer price; a place page also needs a local signal. Switches are in Settings, Search.', blocks: [
    { t: 'tiles', items: [{ k: 'Pages in the sitemap', v: String(d.sitemap_urls) }, { k: 'Models with a current price', v: `${d.models_priced} of ${d.models_total}`, warn: d.models_priced < d.models_total }, { k: 'Places loaded', v: String(d.places) }, { k: 'IndexNow waiting', v: String(d.indexnow.waiting) }, { k: 'IndexNow sent, 24 hours', v: String(d.indexnow.sent_24h) }] },
    card('Page openings', [p(`An opening paragraph for each model page, written from our own prices and terms. The assistant drafts it inside its daily allowance (or it is put together from the figures); nothing shows on a page until you approve it. ${drafts.models_without} model pages have no opening; ${drafts.queued} are being written.`),
      { t: 'btn', act: { key: 'seo_draft_queue', label: 'Draft openings for model pages without one', done: 'Queued. Drafts appear here within 15 minutes.' } },
      rows('Nothing waiting.', drafts.waiting.map((x) => ({ title: x.kind === 'model_intro' ? `/worth/${x.target}` : x.target, acts: [
        { key: 'seo_draft_decide', label: 'Approve', hidden: { id: x.id, approve: true }, done: 'On the page.', fields: [text('body', 'Opening', { kind: 'long', max: 700, value: x.body })] },
        { key: 'seo_draft_decide', label: 'Reject', hidden: { id: x.id, approve: false }, done: 'Rejected.' }] })))]),
    ...(grid ? [card('Grid pages', [p(`${n(grid.total)} pages in the sitemaps: ${n(grid.bases)} model, storage and condition pages in ${n(grid.places)} places, alone and for each use case. A place we do not buy from yet says coming soon.`)])] : []),
    ...gscBlocks,
    card('Shipping days by province', [p('Place pages show these days. Until a person confirms them against the carrier, place pages stay out of search (they still work for visitors and say "an estimate").'),
      rows('Nothing here yet.', d.carrier.map((c) => ({ title: c.province, badge: c.confirmed ? { text: 'confirmed', tone: 'ok' as Tone } : { text: 'not confirmed', tone: 'warn' as Tone }, acts: [{ key: 'carrier_days_set', label: 'Save', hidden: { province: c.province }, done: 'Saved.',
        fields: [text('days_min', 'From (business days)', { kind: 'number', value: String(c.days_min) }), text('days_max', 'to (business days)', { kind: 'number', value: String(c.days_max) }), { name: 'confirmed', label: 'I confirmed these with the carrier', kind: 'bool', value: c.confirmed }] }] })))], d.carrier.some((c) => !c.confirmed)),
    card('Redirects', [rows('No redirects. Add one when an address moves.', d.redirects.map((r) => ({ title: r.from, lines: [`To: ${r.to}`] }))), form('redirect', { key: 'redirect_save', label: 'Add redirect', done: 'Saved.', fields: [text('from', 'From', { hint: '/old-page' }), text('to', 'To', { hint: '/devices' })] })]),
    card('Guides', [p('Title 20 to 60 characters, summary 70 to 160, text 400 or more (## for a heading, 1. for a step, **bold** for a button name). Saving dates the guide today and tells search engines.'),
      rows('No guides.', guides.map((x) => ({ title: x.title, acts: [{ key: 'howto_save', label: 'Edit the guide', hidden: { slug: x.slug }, done: 'Saved.', fields: [text('title', 'Title', { max: 60, value: x.title }), text('summary', 'Summary', { max: 160, value: x.summary }), text('minutes', 'Minutes it takes', { kind: 'number', value: String(x.minutes) }), text('body_md', 'Text', { kind: 'long', value: x.body_md })] }] })))])
  ] };
}

// ------------------------------------------------------------------ Health
export interface Health { checks: Array<{ code: string; name: string; ok: boolean; detail: string | null; since: string; checked_at: string }>; jobs: Array<{ name: string; last_at: string; ok: boolean; error: string | null; ms: number | null; done?: number | null; note?: string | null; idle?: boolean; last_work_at?: string | null }>; errors: Array<{ at: string; path: string | null; message: string; count: number }>; bugs: Array<{ id: string; at: string; path: string | null; body: string; status: string; by: string | null }>; outbox: { queued: number; sent_24h: number; failed: number; suppressed: number }; schema: number; data_health: Array<{ code: string; label: string; found: number; sample: string[]; checked_at: string | null }> }
export function healthPage(h: Health): AdminPage {
  return { title: 'Site health', purpose: 'Checks the database runs every five minutes, the scheduled jobs, browser errors and staff bug reports. A check that turns red emails every admin once.', blocks: [
    { t: 'tiles', items: [{ k: 'Emails waiting', v: String(h.outbox.queued), warn: h.outbox.queued > 20 }, { k: 'Sent, 24 hours', v: String(h.outbox.sent_24h) }, { k: 'Failed', v: String(h.outbox.failed), warn: h.outbox.failed > 0 }, { k: 'Suppressed', v: String(h.outbox.suppressed) }, { k: 'Database schema', v: String(h.schema).padStart(4, '0') }] },
    card('Checks', [rows('Nothing here yet.', h.checks.map((c) => ({ title: c.name, badge: c.ok ? { text: 'passing', tone: 'ok' as Tone } : { text: 'failing', tone: 'bad' as Tone }, lines: lines(ln('Detail', c.detail), ln('Since', when(c.since)), ln('Last run', when(c.checked_at))) })))]),
    card('Data health', [p('Records that do not add up, checked every night. Each finding opens one to-do for Admin and closes by itself when it is fixed.'),
      rows('Nothing here yet.', h.data_health.map((x) => ({ title: x.label, badge: x.found ? { text: String(x.found), tone: 'bad' as Tone } : { text: '0', tone: 'ok' as Tone }, lines: lines(ln('Examples', x.sample.join(', ')), ln('Checked', when(x.checked_at))) }))),
      { t: 'btn', act: { key: 'data_health_run', label: 'Check now', done: 'Checked.' } }], h.data_health.some((x) => x.found > 0)),
    card('Scheduled jobs', [rows("No job has run yet. Jobs start within a minute of the server.", h.jobs.map((j) => ({ title: j.name, badge: j.ok ? { text: j.idle ? 'did nothing' : 'ok', tone: (j.idle ? 'warn' : 'ok') as Tone } : { text: j.error ?? 'failed', tone: 'bad' as Tone }, lines: lines(ln('Last run', when(j.last_at)), ln('What it did', didWords(j)), ln('Last did something', when(j.last_work_at ?? null)), j.ms === null ? null : `Took: ${j.ms} ms`) })))]),
    card('Browser errors', [rows('No browser errors recorded.', h.errors.map((e) => ({ title: e.message, lines: lines(ln('Last seen', when(e.at)), ln('Page', e.path), `Times: ${e.count}`) })))]),
    card('Bug reports', [rows('No bug reports.', h.bugs.map((b) => ({ title: b.body, lines: lines(ln('When', when(b.at)), ln('By', b.by), ln('Status', b.status)) })))])
  ] };
}

// ------------------------------------------------------------------ Usage
export interface UsageRow { service: string; label: string; unit: string; used_text: string; limit_text: string; pct: number; level: 'ok' | 'warn' | 'limit'; warn_pct: number; on_limit: 'alert' | 'pause' | 'degrade'; limit_setting: string | null; daily_limit: number | null; money_today: string | null; money_30d: string | null; days: Array<{ day: string; used: number; level: string }> }
const AT_LIMIT: Record<UsageRow['on_limit'], string> = { alert: 'Alert only', pause: 'Pauses until midnight', degrade: 'Search pages serve saved copies' };
export function usagePage(d: { rows: UsageRow[] }): AdminPage {
  return { title: 'Usage', purpose: 'What each service used today against its limit, and what it costs. You get an alert and an email at the warning share and again at the limit. Figures refresh every 10 minutes.', blocks: [
    card('Today', [rows('Nothing here yet.', d.rows.map((r) => ({ title: r.label, badge: { text: `${r.pct}%`, tone: r.level === 'limit' ? 'bad' as Tone : r.level === 'warn' ? 'warn' as Tone : 'ok' as Tone },
      lines: lines(ln('Used', r.used_text), ln('Limit', r.limit_text), ln('Cost today', r.money_today), ln('Cost, 30 days', r.money_30d), ln('At the limit', AT_LIMIT[r.on_limit]))})))]),
    card('Rules', [p('The warning share is the percent of the limit that sends the first alert. The email limit and the assistant allowance are set in Settings, so they are changed there.'),
      rows('Nothing here yet.', d.rows.map((r) => ({ title: r.label, acts: [{ key: 'usage_rule_set', label: 'Save', hidden: { service: r.service, ...(r.limit_setting ? { daily_limit: '1' } : {}) }, done: 'Saved.',
        fields: [text('warn_pct', 'Warning share in percent', { kind: 'number', value: String(r.warn_pct) }), ...(r.limit_setting ? [] : [text('daily_limit', "Daily limit, in the service's own unit", { kind: 'number', value: String(r.daily_limit ?? '') })])] }] }))),
      ...(d.rows.some((r) => r.limit_setting) ? [p('Limit in Settings applies to the services that name it there.')] : [])]),
    card('Last 14 days', [rows('Nothing here yet.', d.rows.map((r) => ({ title: r.label, lines: [`Days at a warning or the limit: ${r.days.filter((x) => x.level !== 'ok').map((x) => x.day.slice(5)).join(', ') || 'none'}`] })))])
  ] };
}

// ------------------------------------------------------------------ API and connector, phone keys
export interface ApiKey { id: string; label: string; tail: string; scope: 'read' | 'write'; who: string; mine: boolean; client: string | null; created_at: string; expires_at: string | null; last_used_at: string | null; calls: number; revoked_at: string | null }
export function apiPage(d: { rows: ApiKey[]; enabled: boolean; per_minute: number; phone_per_minute: number }, appUrl: string): AdminPage {
  return { title: 'API and connector', purpose: "Connect an assistant such as Claude, or give a script a key. Each acts as one person with that person's role, and every change it makes is previewed first and kept in the audit log.", blocks: [
    card('Connect an assistant', [{ t: 'kv', rows: [['Connector address', `${appUrl}/api/mcp`], ['Access', d.enabled ? 'On' : 'Off (Settings, sign-in and API access)'], ['Calls a minute, per key', String(d.per_minute)], ['Calls a minute, per phone', String(d.phone_per_minute)]] },
      p('In the assistant, add a custom connector with the address above. It opens our sign-in page; the person approves read only, or read and change. Every Admin gets an email when something connects.')]),
    card('New API key', [p('A key for a script is made on the website, after your sign-in code: Admin, API and connector. For a phone, each person makes their own key there: Help, My account.')]),
    card('Keys and connected assistants', [rows('Nothing connected yet.', d.rows.map((k) => ({ title: k.label, badge: k.scope === 'write' ? { text: 'read and change', tone: 'warn' as Tone } : { text: 'read only', tone: 'ok' as Tone },
      lines: lines(`${k.client ? 'Connected assistant' : 'Phone or script key'} ending ${k.tail}`, ln('Acts as', k.who), `Last used: ${k.last_used_at ? `${when(k.last_used_at)} (${k.calls} calls)` : 'never'}`, `Ends: ${k.revoked_at ? `Turned off ${when(k.revoked_at)}` : k.expires_at ? when(k.expires_at) : 'when turned off'}`),
      ...(k.revoked_at ? {} : { acts: [{ key: 'api_key_revoke', label: 'Turn off', hidden: { id: k.id }, confirm: 'Turn this off now? Anything using it stops at once.', done: 'Turned off.', danger: true }] }) })))])
  ] };
}

// ------------------------------------------------------------------ Guides and languages
export interface Guides { sections: Array<{ id: string; portal: string; title: string; chars: number }>; rewrites: Array<{ id: string; title: string; portal: string; note: string | null; status: string; source: string | null; draft: string | null; created_at: string }>; shots: { current: number; due: number; failed: number; given_up: number }; problems: Array<{ path: string; section: string; status: string; attempts: number; next_try_at: string; error: string | null }> }
export interface FrIntros { on: boolean; rows: Array<{ model_id: string; name: string; slug: string; body: string; status: string; source: string }> }
export interface Crm { on: boolean; synced: number; failing: number; last: string | null }
export function guidesPage(g: Guides, fr: FrIntros, crm: Crm): AdminPage {
  return { title: 'Guides and languages', purpose: 'Plainer guide sections drafted by the assistant, the guide screenshots after each release, the French model openings and the CRM sync.', blocks: [
    card('Guide rewrites', [p('Ask for a rewrite of any section, or let the weekly upkeep pick the longest ones. Read the draft, then approve it to put it live. The next release copies approved text into the guide files.'),
      form('rewrite', { key: 'guide_rewrite_queue', label: 'Ask for a rewrite', done: 'Queued. The draft shows below within the hour.', fields: [pick('section_id', 'Section', g.sections.map((s): [string, string] => [s.id, `${s.portal}: ${s.title}`])), text('note', 'What to change (optional)', { max: 300, hint: 'Shorter, and start with the button to press' })] }),
      rows('No rewrites yet.', g.rewrites.map((r) => ({ title: `${r.portal}: ${r.title}`, badge: { text: r.status, tone: r.status === 'approved' ? 'ok' as Tone : r.status === 'rejected' ? 'bad' as Tone : 'muted' as Tone },
        lines: lines(ln('Note', r.note), r.draft ?? (r.status === 'written' ? 'No new text (the assistant is off or over its allowance)' : null), ln('Asked', when(r.created_at))),
        ...(r.status === 'written' ? { acts: [{ key: 'guide_rewrite_decide', label: 'Approve', hidden: { id: r.id, approve: true }, done: 'Approved. The guide shows the new text.' }, { key: 'guide_rewrite_decide', label: 'Reject', hidden: { id: r.id, approve: false }, done: 'Rejected.' }] } : {}) })))]),
    card('Guide screenshots', [{ t: 'kv', rows: [['Current', String(g.shots.current)], ['Due after this release', String(g.shots.due)], ['Retrying', String(g.shots.failed)], ['Given up', String(g.shots.given_up)]] },
      p('After each release every page a guide shows is due for a new screenshot. The upkeep script takes them; a failure tries again after an hour, six hours and a day, then waits here with a To do.'),
      rows('No problems.', g.problems.map((x) => ({ title: x.path, lines: lines(ln('Section', x.section), ln('Tries', x.attempts), `State: ${x.status}${x.status === 'failed' ? `, next ${when(x.next_try_at)}` : ''}`, x.error)}))),
      ...(g.shots.failed + g.shots.given_up ? [{ t: 'btn' as const, act: { key: 'guide_shots_retry', label: 'Clear the queue and try them all again', done: 'Queued again.' } }] : [])]),
    card('French model openings', [p(`When a model has an approved English opening, the assistant translates it. Approve it (or correct it first) to show it on the French page.${fr.on ? '' : ' The French pages are switched off in Settings, search.'}`),
      rows('No French openings yet.', fr.rows.map((r) => ({ title: r.name, badge: { text: r.status, tone: r.status === 'approved' ? 'ok' as Tone : r.status === 'rejected' ? 'bad' as Tone : 'muted' as Tone },
        acts: [{ key: 'fr_intro_decide', label: r.status === 'approved' ? 'Save' : 'Approve', hidden: { model_id: r.model_id, approve: 'true' }, done: 'Saved.', fields: [text('body', 'French opening', { kind: 'long', max: 700, value: r.body })] }] })))]),
    card('Partner CRM', [{ t: 'kv', rows: [['Sync', crm.on ? 'On (each lead goes over once the CRM key is set on the server)' : 'Off in Settings, growth'], ['Leads synced', String(crm.synced)], ['Failing', String(crm.failing)], ['Last sync', crm.last ? when(crm.last) : 'not yet']] }])
  ] };
}

// ------------------------------------------------------------------ Self-healing (kit heal, same words as its screen)
export interface HealIncident { id: string; number: number; title: string; detail: string | null; status: 'open' | 'healing' | 'healed' | 'escalated'; money: boolean; last_seen: string; attempts: number; healed_at: string | null; healed_by: string | null; escalation_reason: string | null; resolution_note: string | null; tried: Array<{ at: string; action: string; playbook: string | null; result: string; verified: boolean | null }> }
export interface HealStatusLite { counts: { open: number; escalated: number; healed_7d: number; healed_by_playbook_7d: number; attempts_7d: number }; incidents: HealIncident[]; playbooks: Array<{ id: string; title: string; action_label: string; enabled: boolean; successes: number; failures: number; disabled_reason: string | null }>; actions: Array<{ key: string; label: string }>; server: { reported_at: string | null; web_tag: string | null; web_health: string | null; disk_pct: number | null; cert_days: number | null }; crawlers?: { verdict: string; day: Array<{ engine: string; hits: number; e5xx: number; slow: number; avg_ms: number }>; failing: Array<{ path: string; status: number; count: number; last: string }> }; note: string }
export function healingPage(s: HealStatusLite): AdminPage {
  const c = s.counts;
  const needs = s.incidents.filter((i) => i.status === 'escalated'), fixing = s.incidents.filter((i) => i.status === 'open' || i.status === 'healing'), fixed = s.incidents.filter((i) => i.status === 'healed');
  const tried = (i: HealIncident) => (i.tried.length ? i.tried.map((t) => `${when(t.at)}: ${t.playbook ?? t.action} (${t.verified ? 'cleared' : t.verified === false ? 'did not clear' : t.result})`) : ['Nothing tried yet.']);
  return { title: 'Self-healing', purpose: 'The site fixes its own problems from this library of fixes. What it cannot fix is listed first, with what was tried. Money is never fixed automatically.', blocks: [
    p(`${c.escalated} need you, ${c.open} being fixed, ${c.healed_7d} fixed this week (${c.healed_by_playbook_7d} by a fix), ${c.attempts_7d} fixes run this week.`),
    card('Needs you', [rows('Nothing. Every problem this week cleared by itself or with a fix.', needs.map((i) => ({ title: `#${i.number} ${i.title}`, ...(i.money ? { badge: { text: 'money', tone: 'warn' as Tone } } : {}), lines: lines(i.escalation_reason, i.detail, ...tried(i)),
      acts: [{ key: 'heal_resolve', label: 'Resolve', hidden: { incident: i.id }, done: 'Resolved.', fields: [text('note', 'What fixed it', { required: true, max: 1000 })] },
        ...(i.money ? [] : [{ key: 'heal_save_fix', label: 'Save as fix', hidden: { incident: i.id }, done: 'Saved to the fix library and resolved.', fields: [pick('action', 'Fix to run next time', s.actions.map((a): [string, string] => [a.key, a.label]))] }])] })))]),
    card('Being fixed', [rows('Nothing right now.', fixing.map((i) => ({ title: `#${i.number} ${i.title}`, lines: [`${i.attempts} tried, last seen ${when(i.last_seen)}`] })))]),
    card('Fixed in the last 7 days', [rows('Nothing needed fixing.', fixed.map((i) => ({ title: `#${i.number} ${i.title}`, lines: [`${i.healed_by === 'playbook' ? 'by a fix' : i.healed_by === 'staff' ? `by an Admin: ${i.resolution_note ?? ''}` : 'cleared by itself'}, ${when(i.healed_at)}`] })))]),
    card('Fix library', [rows('No fixes yet.', s.playbooks.map((x) => ({ title: x.title, lines: lines(`${x.action_label}; ${x.successes} fixed, ${x.failures} failed`, x.disabled_reason), badge: x.enabled ? { text: 'on', tone: 'ok' as Tone } : { text: 'off', tone: 'muted' as Tone },
      acts: [{ key: 'heal_toggle', label: x.enabled ? 'Switch off' : 'Switch on', hidden: { id: x.id, enabled: !x.enabled }, done: x.enabled ? 'Switched off.' : 'Switched on.' }] })))]),
    ...(s.crawlers ? [card('Search engine crawlers (24 hours)', [p(s.crawlers.verdict), rows('', s.crawlers.day.map((d) => ({ title: d.engine === 'google' ? 'Googlebot' : 'Bingbot', lines: [`${d.hits} visits, ${d.avg_ms} ms on average, ${d.e5xx} server errors, ${d.slow} slow`] }))), rows('', s.crawlers.failing.map((f) => ({ title: f.path, lines: [`${f.count} answers ${f.status}, last ${when(f.last)}`] })))])] : []),
    card('The server', [p(s.server.reported_at ? `Last report ${when(s.server.reported_at)}: build ${s.server.web_tag ?? 'unknown'}, ${s.server.web_health ?? 'health unknown'}, disk ${s.server.disk_pct ?? '?'}% used, certificate ${s.server.cert_days ?? '?'} days left.` : 'The heal agent on the server has not reported yet. Server fixes wait until it does.'), p(s.note)])
  ] };
}

// ------------------------------------------------------------------ Reply channels (REQ-108, kit reply-watch model: same words as the website table)
export function replyChannelsPage(list: ReplyChannelRow[], now: Date): AdminPage {
  return { title: 'Reply channels', purpose: 'Every message gets a reply within its window. A late one opens a To do.', blocks: [
    card('Channels', [rows('No reply channels yet.', list.map((r) => { const h = replyHealth(r); return { title: r.label, badge: { text: HEALTH_WORDS[h], tone: (h === 'ok' ? 'ok' : h === 'off' ? 'muted' : 'warn') as Tone },
      lines: lines(r.missing && !r.connected ? r.missing : null, `Last message in ${ago(r.last_in, now)}, last reply ${ago(r.last_reply, now)}`, `This week: ${r.code_7d} by code, ${r.assistant_7d} by the assistant, ${r.person_7d} by a person`, `Waiting over ${r.window_minutes} min: ${r.unanswered}`) }; }))])
  ] };
}

// ------------------------------------------------------------------ Agents (REQ-050, same words as the website page)
/** What we tell customers: one list for every agent and the website. What waits for an Admin comes first, what was taken away last. */
function knownCard(k: AgentKnowledge): Block {
  const { differ, asks, topics, off } = knownParts(k);
  const act = (key: 'agent_know_on' | 'agent_know_off', label: string, id: string): Act => ({ key, label, hidden: { id }, done: AGENT_DONE[key.slice(6)]! });
  return card('What we tell customers', [
    rows(topics.length ? '' : 'Nothing yet. The agents add what your team answers.', [
      ...differ.map((r): Row => ({ title: r.ask, badge: { text: 'two answers', tone: 'warn' }, lines: lines(`New: ${r.answer}`, r.instead_of ? `In use now: ${r.instead_of}` : null), acts: [act('agent_know_on', 'Use the new answer', r.id), act('agent_know_off', 'Keep the one in use', r.id)] })),
      ...asks.map((r): Row => ({ title: r.ask, badge: { text: 'for the website too?', tone: 'warn' }, lines: [r.answer], acts: [act('agent_know_on', 'Yes', r.id), act('agent_know_off', 'No, take it away', r.id)] })),
      ...topics.flatMap(([topic, list]) => list.filter((r) => !r.asks).map((r): Row => ({ title: r.ask, lines: [r.answer, `${topic}, ${r.website ? 'agents and website' : 'agents only'}`], acts: [act('agent_know_off', 'Take away', r.id)] }))),
      ...off.map((r): Row => ({ title: r.ask, badge: { text: 'taken away', tone: 'muted' }, lines: [r.answer], acts: [act('agent_know_on', 'Put it back', r.id)] }))]),
    form('known', { key: 'agent_know_add', label: 'Add', done: AGENT_DONE.know_add, fields: [text('topic', 'Topic', { required: true, max: 40 }), text('ask', 'What a customer asks', { required: true, max: 200 }), text('answer', 'What we answer', { kind: 'long', required: true, max: 500 }), { name: 'website', label: 'The website says it too', kind: 'bool', value: true }] })]);
}
export function agentsPage(d: AgentOverview): AdminPage {
  const on = d.roles.filter((r) => r.enabled).flatMap(desksOf), label = (role: string) => agentName(d.roles, role);
  return { title: 'Agent settings', purpose: 'Five agents, each for one part of the work. Ask one for help, and see what it did.', blocks: [
    ...(on.length ? [form('ask', { key: 'agent_ask', label: 'Ask an agent', done: AGENT_DONE.ask, fields: [pick('role', 'Agent', on.map((r): [string, string] => [r.role, label(r.role)])), text('title', 'What should it do', { required: true, max: 200 }), text('detail', 'Details (optional)', { kind: 'long', max: 4000 })] })]
      : [p('No agent is switched on. Switch one on below when it has passed its academy.')]),
    ...d.roles.map((r) => card(r.name ? `${r.name}, ${r.label}` : r.label, [p(`${agentState(r)}.`), p(`Last 7 days: ${r.done_7d} done, ${r.handed_back_7d} given to a person, ${r.failed_7d} failed.${r.waiting !== null ? ` Waiting now: ${r.waiting}.` : ''}${r.preview_only ? ' It prepares changes and never makes them.' : ''}`),
      ...(desksOf(r).length > 1 ? desksOf(r).map((k) => p(`${k.label}: ${k.done_7d} done, ${k.handed_back_7d} given to a person.${k.waiting ? ` Waiting now: ${k.waiting}.` : ''}`)) : []),
      ...(r.enabled || (r.has_key && r.academy.trained) ? [{ t: 'btn' as const, act: { key: 'agent_switch', label: `Switch ${r.name ?? `the ${r.label} agent`} ${r.enabled ? 'off' : 'on'}`, hidden: { role: r.role, on: !r.enabled }, done: AGENT_DONE.switch } }] : []),
      ...desksOf(r).map((k) => form(`note-${k.role}`, { key: 'agent_note', label: 'Save extra instructions', hidden: { role: k.role }, done: AGENT_DONE.note, fields: [text('note', `For ${r.name ? label(k.role) : `the ${k.label} agent`}`, { kind: 'long', max: 2000, value: k.note ?? '' })] }))])),
    ...(d.knowledge ? [knownCard(d.knowledge)] : []),
    card('What the agents did', [rows('Nothing yet.', d.items.map((i): Row => ({ title: i.title, badge: { text: STATUS_WORDS[i.status], tone: (i.status === 'done' ? 'ok' : i.status === 'handed_back' || i.status === 'failed' ? 'bad' : 'muted') as Tone },
      lines: lines(`${i.number}, ${label(i.role)}, ${SOURCE_WORDS[i.source]}${i.asked_by ? ` (${i.asked_by})` : ''}, ${when(i.finished_at ?? i.created_at)}`, i.outcome),
      acts: [...(i.status === 'queued' || i.status === 'running' ? [{ key: 'agent_cancel', label: 'Cancel', hidden: { id: i.id }, done: AGENT_DONE.cancel }] : []), ...(i.status === 'failed' || i.status === 'handed_back' ? [{ key: 'agent_retry', label: 'Run again', hidden: { id: i.id }, done: AGENT_DONE.retry }] : [])] })))]),
    card('What the agents changed', [rows('No changes yet.', changeRows(d).map((c): Row => ({ title: `${c.what}${c.label ? `: ${c.label}` : ''}`, lines: lines(c.meta, ...c.lines, c.end), to: c.path ?? undefined,
      acts: c.undo ? [{ key: 'agent_undo', label: 'Undo', hidden: { id: c.id }, confirm: 'Put back what it was before?', done: AGENT_DONE.undo }] : [] })))])
  ] };
}

// ------------------------------------------------------------------ Lens (REQ-112, kit lens model: same words as the website page; replays, heat maps and the Watch page stay on the website)
export interface LensOverview { totals: { views: number; sessions: number; rage: number; dead: number; avg_depth: number };
  pages: Array<{ path: string; device: LensDevice; views: number; rage: number; dead: number }>; channels: Array<{ channel: string; group: string; sessions: number }> }
export function lensPage(d: LensOverview): AdminPage {
  const n = (x: number, word: string) => `${x} ${word}${x === 1 ? '' : 's'}`;
  return { title: 'Lens', purpose: "Where people click, where they get stuck and how far they read on the public pages. Replays and the Watch page are on the website.", blocks: [
    card('Last 7 days', [p(`${n(d.totals.views, 'page view')} in ${n(d.totals.sessions, 'visit')}, read ${d.totals.avg_depth}% on average`), p(`${n(d.totals.rage, 'rage click')}, ${n(d.totals.dead, 'dead click')}`)]),
    card('Pages where people get stuck', [rows('No page has a stuck click yet.', d.pages.map((x): Row => ({ title: pageName(x), badge: { text: `${n(x.rage, 'rage click')}, ${n(x.dead, 'dead click')}`, tone: 'warn' as Tone }, lines: [n(x.views, 'view')] })))]),
    card('Where visits came from', [rows('No visits kept yet.', d.channels.map((c): Row => ({ title: CHANNEL_LABEL[c.channel] ?? c.channel, lines: [`${n(c.sessions, 'visit')}${c.group === 'ai' ? ', an AI answer engine' : ''}`] })))])
  ] };
}

// ------------------------------------------------------------------ Market prices (REQ-106, same words as the website page; Admin and Sales)
export function marketPricesPage(list: MarketRow[], models: Array<[string, string]>): AdminPage {
  return { title: 'Market prices', purpose: 'What used iPhones sell for on the market, the offer and listing price that gives, and the price we pay now.', blocks: [
    card('Market prices', [
      p('Offer is the market median times the offer factor, listing is the median times the listing factor (both are Admin settings). A row with too few samples is marked and the daily job leaves its table price alone. Pin a table price to stop the job changing it.'),
      rows('No market prices yet. The daily job fills this in, or add a sample below.', list.map((r): Row => ({ title: `${r.model}, ${r.storage}, ${r.condition}`,
        ...(r.pinned ? { badge: { text: 'Pinned', tone: 'ok' as Tone } } : !r.enough ? { badge: { text: 'Few samples', tone: 'warn' as Tone } } : {}),
        lines: lines(`Market median ${exact(r.median_cents)}`, `Samples ${r.samples} (${sourceMix(r.sources)})`, `Updated ${when(r.updated_at)}`, `Offer ${exact(r.offer_cents)}, listing ${exact(r.listing_cents)}`, `In the table: ${r.price_cents === null ? 'not set' : exact(r.price_cents)}`),
        ...(r.price_cents === null ? {} : { acts: [{ key: 'market_pin', label: r.pinned ? 'Unpin' : 'Pin', ...(r.pinned ? { confirm: 'Unpin this price? The daily job may change it again.' } : {}), hidden: { model: r.slug, storage: r.storage, condition: r.condition, pinned: !r.pinned }, done: r.pinned ? 'Unpinned.' : 'Pinned.' }] }) })))]),
    card('Add a Marketplace sample', [
      p('A price you saw on Marketplace or anywhere else. It counts with the other samples at the next daily run.'),
      form('sample', { key: 'market_sample_add', label: 'Add the sample', hidden: { source: 'manual_marketplace' }, done: 'Added. It counts at the next daily run.', fields: [pick('model', 'Model', models), text('storage', 'Storage (for example 128GB)', { max: 8, required: true }), pick('condition', 'Condition', SAMPLE_CONDITIONS.map((c): [string, string] => [c.value, c.label]), 'good'), { name: 'price_cents', label: 'Price in dollars', kind: 'money', required: true }] })])
  ] };
}

// ------------------------------------------------------------------ Investor deck
export interface DeckLite { business: string; title: string; asOf?: string; slides: Array<{ kind: string; title: string; subtitle?: string; points?: string[]; body?: string; figures?: Array<{ label: string; value: string; source: string }>; count?: number; note?: string }> }
export interface UpdateLite { id: string; title: string; date: string | null; summary: string; points: string[] }
export function deckPage(deck: DeckLite, updates: UpdateLite[]): AdminPage {
  const slide = (s: DeckLite['slides'][number], i: number): Block => card(`${i + 1} of ${deck.slides.length}: ${s.title}`, [
    ...(s.kind === 'title' && s.subtitle ? [p(s.subtitle)] : []), ...(s.kind === 'points' && s.points ? [{ t: 'rows' as const, empty: '', rows: s.points.map((x) => ({ title: x })) }] : []), ...(s.kind === 'text' && s.body ? [p(s.body)] : []),
    ...(s.kind === 'figures' && s.figures ? [{ t: 'rows' as const, empty: '', rows: s.figures.map((f) => ({ title: `${f.label}: ${f.value}`, lines: [`Source: ${f.source}`] })) }] : []),
    ...(s.kind === 'updates' ? [updates.length ? { t: 'rows' as const, empty: '', rows: updates.slice(0, s.count ?? 3).map((u) => ({ title: `${u.title}${u.date ? ` (${u.date})` : ''}`, lines: [u.summary] })) } : p('No updates yet.')] : []),
    ...(s.note ? [p(`Notes: ${s.note}`)] : [])]);
  return { title: deck.title, ...(deck.asOf ? { purpose: `As of ${longDay(deck.asOf)}` } : {}), blocks: [...deck.slides.map(slide),
    card('Investor updates', [p('What each release added, newest first.'), rows('No updates yet.', updates.map((u) => ({ title: `${u.title}${u.date ? ` ${u.date}` : ''}`, lines: [...(u.summary ? [u.summary] : []), ...u.points] })))])] };
}

// ------------------------------------------------------------------ Academy setup
export interface AcademyAdmin { settings: { pass_bps: number; gate: boolean }; paths: Array<{ code: string; title: string; roles: string[]; sections: string[] }>; sections: Array<{ slug: string; title: string; blurb: string; edited: boolean; lessons: Array<{ id: string; sort: number; title: string; scenesText: string }>; questions: Array<{ id: string; sort: number; prompt: string; options: string[]; answer: number; explain: string }> }>; progress: Array<{ staff_id: string; name: string; role: string; total: number; passed: number; attempts: number; last_at: string | null }> }
export function academyPage(d: AcademyAdmin): AdminPage {
  const q = (x: { prompt: string; options: string[]; answer: number; explain: string }): Field[] => [text('prompt', 'Question', { max: 400, value: x.prompt }), text('options', 'Options (one per line, 2 to 6)', { kind: 'long', value: x.options.join('\n') }), text('answer', 'Right option (its number in the list)', { kind: 'number', value: String(x.answer + 1) }), text('explain', 'Why (shown after a try)', { max: 600, value: x.explain })];
  return { title: 'Academy setup', purpose: 'New lessons and quizzes arrive with each release. An edit you make here is kept, and the section then shows Edited here.', blocks: [
    card('Pass mark and gate', [form('learn', { key: 'learn_settings', label: 'Save settings', done: 'Saved.', fields: [text('pass_pct', 'Pass mark (%)', { kind: 'number', value: String(Math.round(d.settings.pass_bps / 100)) }), { name: 'gate', label: 'Gate: staff open only the academy and the guide until they pass their path', kind: 'bool', value: d.settings.gate }] })]),
    card('Progress', [rows('No staff yet.', d.progress.map((x) => ({ title: x.name, lines: [`Role: ${x.role}`, `Passed: ${x.passed} of ${x.total}`, `Attempts: ${x.attempts}`, ...(x.last_at ? [`Last try: ${shortDay(x.last_at)}`] : [])] })))]),
    card('Paths', [rows('No path yet. Paths arrive with a release.', d.paths.map((x) => ({ title: x.title, lines: [`for ${x.roles.join(', ')}: ${x.sections.length ? x.sections.join(', ') : 'no sections yet'}`] })))]),
    ...d.sections.map((s) => card(s.title, [
      ...(s.edited ? [{ t: 'note' as const, kind: 'warn' as const, text: 'Edited here' }] : []),
      form(`s-${s.slug}`, { key: 'learn_section', label: 'Save section', hidden: { slug: s.slug }, done: 'Saved.', fields: [text('title', 'Title', { max: 100, value: s.title, required: true }), text('blurb', 'Blurb', { max: 400, value: s.blurb })] }),
      rows('', s.lessons.map((l) => ({ title: `Lesson ${l.sort + 1}: ${l.title}`, acts: [{ key: 'learn_lesson', label: 'Edit lesson', hidden: { id: l.id }, done: 'Saved.', fields: [text('title', 'Title', { max: 100, value: l.title, required: true }), text('scenes', 'Scenes (one per block; first line the caption, "- " lines are points, "Say:" is read aloud)', { kind: 'long', value: l.scenesText, required: true })] }] }))),
      rows('', s.questions.map((x) => ({ title: `Question ${x.sort + 1}: ${x.prompt}`, acts: [{ key: 'learn_question', label: 'Edit question', hidden: { id: x.id }, done: 'Saved.', fields: q(x) }, { key: 'learn_question_delete', label: 'Delete question', hidden: { id: x.id }, confirm: 'Delete this question?', done: 'Deleted.', danger: true }] }))),
      form(`add-${s.slug}`, { key: 'learn_question_add', label: 'Add question', hidden: { slug: s.slug }, done: 'Added.', fields: q({ prompt: '', options: [], answer: 0, explain: '' }) })]))
  ] };
}

// ------------------------------------------------------------------ Staff pages (0110)
export function staffPagesPage(d: StaffPagesData): AdminPage {
  const s = d.settings.page, free = d.settings.plans.find((x) => x.key === 'free')?.limits.items ?? 10;
  return { title: 'Staff pages', purpose: "Each person in Sales can publish one page with today's prices and a form. A suspended person's page is hidden at once.", blocks: [
    card('People and their pages', [rows('Nobody has the Sales role yet.', d.rows.map((r): Row => ({ title: r.name, ...(r.live && r.handle ? { to: `/p/${r.handle}` } : {}),
      badge: r.taken_down ? { text: 'taken down', tone: 'bad' } : r.live ? { text: 'live', tone: 'ok' } : { text: !r.handle ? 'no page yet' : r.may ? 'not published' : 'hidden: not in Sales now', tone: 'muted' },
      lines: lines(ln('Page', r.handle ? `/p/${r.handle}` : null), ln('Taken down because', r.taken_down ? r.reason : null), ln('Own address', r.domain ? `${r.domain}, ${r.domain_live ? 'on' : 'off'}` : null), ln('Messages', r.leads),
        ln('Plan', `${r.plan === 'pro' ? 'Pro' : 'Free'}${r.granted ? `, included${r.last_day ? `, last day ${longDay(r.last_day)}` : ''}` : ''}`), ln('Note', r.note)),
      acts: [
        ...(r.taken_down ? [{ key: 'page_takedown', label: 'Allow the page again', hidden: { id: r.id, on: false }, done: 'They can publish it again.' }] : r.handle ? [{ key: 'page_takedown', label: 'Take the page down', hidden: { id: r.id, on: true }, danger: true, done: 'Taken down. They have been told.', fields: [text('reason', 'Reason (they read it)', { required: true, max: 300 })] }] : []),
        ...(r.granted ? [{ key: 'plan_grant_end', label: 'End the included Pro', hidden: { id: r.id }, confirm: 'End Pro for this person? Their page goes back to the Free plan now.', done: 'Ended.' }] : r.may ? [{ key: 'plan_grant', label: 'Include Pro at no charge', hidden: { id: r.id }, done: 'Pro is on.', fields: [text('until', 'Last day (empty: no end)', { hint: '2027-01-31', max: 10 }), text('note', 'Note for Admins (optional)', { max: 300 })] }] : [])
      ] })))]),
    card('Rules of the pages', [p('Pro is never sold here: BuyBack Program takes no card payments. An Admin includes it for a person above.'),
      form('rules', { key: 'page_settings', label: 'Save the rules', done: 'Saved.', fields: [{ name: 'on', label: 'Staff pages are on', kind: 'bool', value: s.on }, text('items', 'Devices on a Free page', { kind: 'number', value: String(free) }), text('ref_days', 'Days a visit counts for a lead', { kind: 'number', value: String(s.ref_days) }),
        text('reserved', 'Page addresses nobody may use, with a comma between', { kind: 'long', value: s.reserved.join(', ') }), text('blocked_words', 'Words nobody may use, with a comma between', { kind: 'long', value: s.blocked_words.join(', ') })] })])
  ] };
}

// ------------------------------------------------------------------ Investors (Admin side)
export interface InvestorAdminLite { library: { kinds: Array<{ key: string; label: string; items: Array<{ id: string; title: string; version: number; file_kind: string; updated_on: string; archived?: boolean; history?: Array<{ id: string; version: number; created_at: string; uploaded_by: string | null; note: string | null }> }> }> }; investors: Array<{ id: string; name: string; email: string; status: string; note: string | null; last_seen_at: string | null }> }
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function longDay(s: string | null | undefined): string { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s ?? ''); return m ? `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}` : ''; }
export const versionLine = (i: { version: number; updated_on: string }) => `Version ${i.version}, updated ${longDay(i.updated_on)}`;
export function investorsAdminPage(d: InvestorAdminLite): AdminPage {
  const kinds = d.library.kinds;
  return { title: 'Investors', blocks: [
    card('Documents', [p('A replacement is a new version: every earlier one stays here. Every active investor is emailed once per version. Add a PDF from this phone, or a link to a deck (https).'),
      ...kinds.map((k) => card(k.label, [rows('Nothing in this section yet.', k.items.flatMap((i): Row[] => [{ title: i.title, ...(i.archived ? { badge: { text: 'Hidden', tone: 'muted' as Tone } } : {}), lines: [versionLine(i)],
        acts: [{ key: 'investor_archive', label: i.archived ? 'Show to investors' : 'Hide from investors', hidden: { item: i.id, archived: !i.archived }, done: i.archived ? 'Shown to investors again.' : 'Hidden from investors.' },
          { key: 'investor_save_document', label: `Add version ${i.version + 1}`, hidden: { item: i.id }, done: 'Saved.', fields: i.file_kind === 'link' ? [text('link_url', 'A link to the deck (https)', { hint: 'https://', required: true }), text('note', 'What changed (optional)', { max: 500 })] : [pdfField('Choose the new PDF'), text('note', 'What changed (optional)', { max: 500 })] }] },
        ...(i.history ?? []).map((h): Row => ({ title: `Version ${h.version}, ${longDay(h.created_at)}`, lines: lines(h.uploaded_by, h.note), doc: { item: h.id, kind: i.file_kind === 'link' ? 'link' : 'pdf' } }))]))])),
      form('doc', { key: 'investor_save_document', label: 'Add the document', done: 'Saved.', fields: [pick('kind', 'Section', [...kinds.map((k): [string, string] => [k.key, k.label]), ['_new', 'A new section']]), text('kind_label', 'New section name (only for a new section)', { max: 60 }), text('title', 'Title', { required: true, max: 120 }), pdfField('Choose a PDF'), text('link_url', 'Or a link to the deck (https)', { hint: 'https://' }), text('note', 'What changed (optional)', { max: 500 })] })]),
    card('People', [p('An investor signs in with a one-time link emailed to them. Pausing or ending an investor signs them out at once.'),
      rows('No investors yet.', d.investors.map((v): Row => ({ title: v.name, badge: { text: v.status, tone: v.status === 'active' ? 'ok' as Tone : 'muted' as Tone }, lines: [`${v.email}${v.last_seen_at ? `, last seen ${longDay(v.last_seen_at)}` : ', not signed in yet'}`],
        acts: [...(v.status === 'active' ? [{ key: 'investor_send_link', label: 'Send sign-in link', hidden: { id: v.id, name: v.name }, done: 'Sign-in link sent.' }] : []), { key: 'investor_save', label: v.status === 'active' ? 'Pause' : 'Let in again', hidden: { id: v.id, status: v.status === 'active' ? 'paused' : 'active' }, done: 'Saved.' }] }))),
      form('inv', { key: 'investor_save', label: 'Add and send the portal link', done: 'The investor was added and sent a sign-in link.', fields: [text('name', 'Name', { required: true, max: 120 }), text('email', 'Email', { kind: 'email', required: true, max: 254 }), text('note', 'Note (optional, staff only)', { max: 500 })] })])
  ] };
}
