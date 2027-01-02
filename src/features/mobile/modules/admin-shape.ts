import { amountText } from '@almash/kit/native-app/typing';
// REQ-094, Admin slice: the page model the app draws and the list of actions it may run. Pure code (no server or React
// Native import) so it runs in unit tests. A page is a list of blocks built from the same door reads as the website page;
// an action is one of the site's own door calls, with the same field conversions as the site's staff forms
// (src/features/portal/actions.ts: n: whole numbers, b: booleans, $: dollars to cents, j: JSON). The database still
// checks the Admin role on every call; this list only says which calls the app may name.

export type Tone = 'ok' | 'warn' | 'bad' | 'muted';
export interface Opt { value: string; label: string }
export interface Field { name: string; label: string; kind?: 'text' | 'long' | 'number' | 'money' | 'pick' | 'bool' | 'time' | 'email' | 'pdf'; options?: Opt[]; value?: string | number | boolean; hint?: string; required?: boolean; max?: number }
export interface Act { key: string; label: string; hidden?: Record<string, string | number | boolean>; fields?: Field[]; confirm?: string; done?: string; show?: string; danger?: boolean; /** Moves money out or sends to many people: the app asks for Face ID and the authenticator code, then runs it on /admin/money/do. */ money?: true }
export interface Row { doc?: { item: string; kind: 'pdf' | 'link' }; title: string; lines?: string[]; badge?: { text: string; tone: Tone }; to?: string; acts?: Act[] }
export type Block =
  | { t: 'tiles'; items: Array<{ k: string; v: string; warn?: boolean; to?: string }> }
  | { t: 'p'; text: string }
  | { t: 'kv'; rows: Array<[string, string]> }
  | { t: 'rows'; empty: string; rows: Row[] }
  | { t: 'form'; id: string; act: Act }
  | { t: 'btn'; act: Act }
  | { t: 'note'; kind: 'ok' | 'warn' | 'bad'; text: string }
  | { t: 'card'; title: string; warn?: boolean; blocks: Block[] };
export interface AdminPage { title: string; purpose?: string; blocks: Block[] }

type Kind = 's' | 'n' | 'b' | '$' | 'a' | 't' | 'l';
export interface ActionDef { call: 'admin_do' | 'staff_do'; name: string; types: Record<string, Kind> }
const def = (call: 'admin_do' | 'staff_do', name: string, types: Record<string, Kind> = {}): ActionDef => ({ call, name, types });

/** Every door call the app may run as a plain action, keyed by the key the page gives it. Names are the website's own. */
export const ACTIONS: Record<string, ActionDef> = {
  seller_merge: def('admin_do', 'seller_merge', { keep_id: 's', merge_email: 's', reason: 's' }),
  staff_restore: def('admin_do', 'staff_restore', { staff_id: 's' }),
  setting_set: def('admin_do', 'setting_set', { key: 's', value: 'a' }),
  legal_approve: def('admin_do', 'legal_approve', { code: 's', version: 'n', sign_by: 's' }),
  legal_save: def('admin_do', 'legal_save', { code: 's', title: 's', body_md: 's' }),
  partner_end: def('admin_do', 'partner_end', { id: 's' }),
  partner_keep: def('admin_do', 'partner_keep', { id: 's' }),
  kpi_target_set: def('admin_do', 'kpi_target_set', { kpi: 's', target: 's' }),
  game_prize_save: def('admin_do', 'game_prize_save', { id: 's', cents: '$', min_sale_cents: '$', weight: 's' }),
  social_save: def('admin_do', 'social_save', { body: 's', link: 's', image_url: 's', channels: 'l', publish_at: 't' }),
  social_cancel: def('admin_do', 'social_cancel', { id: 's' }),
  social_decide: def('admin_do', 'social_decide', { id: 's', do: 's', caption: 's', url: 's' }),
  partner_save: def('admin_do', 'partner_save', { name: 's', slug: 's', contact_email: 's', commission_cents: '$' }),
  campaign_save: def('admin_do', 'campaign_save', { subject: 's', heading: 's', body: 's', button_label: 's', button_path: 's', audience: 's' }),
  event_save: def('admin_do', 'event_save', { title: 's', slug: 's', summary: 's', body: 's', starts_at: 't', ends_at: 't', place_name: 's', address: 's', town: 's' }),
  event_status: def('admin_do', 'event_status', { id: 's', status: 's' }),
  video_draft: def('admin_do', 'video_draft', { model: 's', seconds: 's' }),
  video_schedule: def('admin_do', 'video_schedule', { id: 's' }),
  video_cancel: def('admin_do', 'video_cancel', { id: 's' }),
  marketing_photo_queue: def('admin_do', 'marketing_photo_queue', { model: 's', scene: 's' }),
  drive_import_start: def('admin_do', 'drive_import_start', { folder: 's' }),
  marketing_photo_decide: def('admin_do', 'marketing_photo_decide', { id: 's', approve: 's' }),
  ad_save: def('admin_do', 'ad_save', { channel: 's', kind: 's', model: 's', headline: 's', body: 's', daily_cents: '$' }),
  ad_status: def('admin_do', 'ad_status', { id: 's', status: 's' }),
  directory_set: def('admin_do', 'directory_set', { slug: 's', status: 's', listing_url: 's' }),
  channel_add: def('admin_do', 'channel_add', { name: 's', format: 's' }),
  channel_off: def('admin_do', 'channel_off', { id: 's' }),
  usage_rule_set: def('admin_do', 'usage_rule_set', { service: 's', daily_limit: 's', warn_pct: 's' }),
  api_key_revoke: def('staff_do', 'api_key_revoke', { id: 's' }),
  seo_draft_queue: def('admin_do', 'seo_draft_queue'),
  seo_draft_decide: def('admin_do', 'seo_draft_decide', { id: 's', approve: 'b', body: 's' }),
  carrier_days_set: def('admin_do', 'carrier_days_set', { province: 's', days_min: 'n', days_max: 'n', confirmed: 'b' }),
  redirect_save: def('admin_do', 'redirect_save', { from: 's', to: 's' }),
  howto_save: def('admin_do', 'howto_save', { slug: 's', title: 's', summary: 's', minutes: 's', body_md: 's' }),
  gsc_disconnect: def('admin_do', 'gsc_disconnect'),
  market_pin: def('staff_do', 'price_market_pin', { model: 's', storage: 's', condition: 's', pinned: 'b' }),
  market_sample_add: def('staff_do', 'price_market_sample', { model: 's', storage: 's', condition: 's', price_cents: '$', source: 's' }),
  // 0110: the public pages of Sales, and Pro included at no charge
  page_takedown: def('admin_do', 'page_takedown', { id: 's', on: 'b', reason: 's' }),
  plan_grant: def('admin_do', 'plan_grant', { id: 's', until: 's', note: 's' }),
  plan_grant_end: def('admin_do', 'plan_grant_end', { id: 's' }),
  page_settings: def('admin_do', 'page_settings', { on: 'b', items: 's', ref_days: 's', reserved: 's', blocked_words: 's' }),
  data_health_run: def('admin_do', 'data_health_run'),
  guide_rewrite_queue: def('admin_do', 'guide_rewrite_queue', { section_id: 's', note: 's' }),
  guide_shots_retry: def('admin_do', 'guide_shots_retry'),
  fr_intro_decide: def('admin_do', 'fr_intro_decide', { model_id: 's', approve: 's', body: 's' })
};

/** Money out and mass send. Never in ACTIONS: they run only on POST /admin/money/do, which needs the five minute elevation token. */
export const MONEY_ACTIONS: Record<string, ActionDef> = {
  partner_pay: def('admin_do', 'partner_pay', { id: 's', reference: 's' }),
  campaign_send: def('admin_do', 'campaign_send', { id: 's' })
};

/** Actions that need more than one database call or a kit function: the server runs them by key (see admin.ts). */
export const SPECIAL = ['guide_rewrite_decide', 'heal_resolve', 'heal_save_fix', 'heal_toggle', 'email_rule_set', 'investor_save', 'investor_send_link', 'investor_save_document', 'investor_archive', 'learn_settings', 'learn_section', 'learn_lesson', 'learn_question', 'learn_question_add', 'learn_question_delete', 'agent_ask', 'agent_cancel', 'agent_retry', 'agent_undo', 'agent_switch', 'agent_note', 'agent_know_add', 'agent_know_on', 'agent_know_off'] as const;

/** A time typed as "2026-12-01 14:30" (or with a T) as the site's date-time field sends it: "2026-12-01T14:30". Null when not a time. */
export function localTime(v: string): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}):(\d{2})$/.exec(v.trim());
  if (!m || Number(m[2]) > 23 || Number(m[3]) > 59) return null;
  return `${m[1]}T${m[2]!.padStart(2, '0')}:${m[3]}`;
}

const label = (k: string) => k.replace(/_/g, ' ');
/** The door parameters for one action from the values the app sent. Same conversions and messages as the site's doorAction. */
export function buildParams(def: ActionDef, values: Record<string, unknown>): { ok: true; p: Record<string, unknown> } | { ok: false; message: string } {
  const p: Record<string, unknown> = {};
  for (const [k, kind] of Object.entries(def.types)) {
    const v = values[k];
    if (v === undefined || v === null) continue;
    if (kind === 's') { if (typeof v === 'string' || typeof v === 'number') p[k] = String(v).slice(0, 8000); }
    else if (kind === 'n') {
      const t = String(v).trim(); if (t === '') continue;
      const n = Number(t); if (!Number.isInteger(n)) return { ok: false, message: `${label(k)} must be a whole number.` };
      p[k] = n;
    } else if (kind === 'b') p[k] = v === true || v === 'true' || v === 'on';
    else if (kind === '$') {
      const t = String(v).trim(); if (t === '') continue;
      const n = Number(amountText(t)); if (!Number.isFinite(n)) return { ok: false, message: 'Enter the price in dollars.' };
      p[k] = Math.round(n * 100);
    } else if (kind === 't') {
      const t = String(v).trim(); if (t === '') continue;
      const x = localTime(t); if (!x) return { ok: false, message: 'Enter the time like 2026-12-01 14:30.' };
      p[k] = x;
    } else if (kind === 'l') {
      const list = (Array.isArray(v) ? v : String(v).split(',')).map((x) => String(x).trim()).filter(Boolean);
      if (!list.length || list.length > 2 || !list.every((x) => x === 'facebook' || x === 'instagram')) return { ok: false, message: 'That value is not valid.' };
      p[k] = list;
    } else if (kind === 'a') {
      if (typeof v === 'boolean' || typeof v === 'number') p[k] = v;
      else if (typeof v === 'string') p[k] = v.slice(0, 300);
      else if (Array.isArray(v) && v.length <= 4 && v.every((x) => typeof x === 'string' && x.length <= 20)) p[k] = v;
      else return { ok: false, message: 'That value is not valid.' };
    }
  }
  return { ok: true, p };
}

/** The body of POST /admin/do: the action key and the values (the page's hidden values and the typed fields). */
export function readDo(b: unknown, money = false): { ok: true; key: string; values: Record<string, unknown> } | { ok: false; message: string } {
  const o = b && typeof b === 'object' ? (b as Record<string, unknown>) : {};
  const key = typeof o.action === 'string' ? o.action : '';
  const known = money ? Object.prototype.hasOwnProperty.call(MONEY_ACTIONS, key) : (Object.prototype.hasOwnProperty.call(ACTIONS, key) || (SPECIAL as readonly string[]).includes(key));
  if (!known) return { ok: false, message: 'That action is not available.' };
  const v = o.values && typeof o.values === 'object' && !Array.isArray(o.values) ? (o.values as Record<string, unknown>) : {};
  const values: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) if (/^[a-z_]{1,40}$/.test(k) && (typeof x === 'string' || typeof x === 'number' || typeof x === 'boolean' || Array.isArray(x))) values[k] = x;
  return { ok: true, key, values };
}
