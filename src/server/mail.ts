import 'server-only';
import { createCipheriv, createDecipheriv, createHmac } from 'node:crypto';
import { FakeSender, markTogether, runOutbox, sesConfig, sesSender, type MailSender, type OutboxRow, type Outcome } from '@almash/kit/email';
import { icsAttachment } from '@almash/kit/calendar';
import { inviteEvent, type Invite } from '@/features/calendar/dropoff';
import { render, renderText } from '../../emails/src/engine.mjs';
import { GO_ALONE } from '../../emails/src/together.mjs';
import templates from '@/emails/templates.generated.json';
import { callInvite, type Invite as CallInvite } from '@/features/calls/model';
import { env } from '@/lib/env';
import { rpc } from './db';
import { siteFacts } from './site';

type Template = { subject: string; html: string; text: string; from: string; reply_to: string; category: string };
const TEMPLATES = templates as Record<string, Template>;

// The one-click unsubscribe link and the link to a person's choices carry their address, sealed (AES-256-GCM): nobody can guess one
// for someone else, and no address stands in a URL or a log. The same address always gives the same link.
const sealKey = (what: string) => createHmac('sha256', env.unsubscribeSecret || 'dev').update(what).digest();
export function unsubscribeToken(email: string): string {
  const e = email.toLowerCase(), iv = createHmac('sha256', sealKey('mail-link-iv')).update(e).digest().subarray(0, 12);
  const c = createCipheriv('aes-256-gcm', sealKey('mail-link'), iv);
  const body = Buffer.concat([c.update(e, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
}
export function readUnsubscribeToken(token: string): string | null {
  const b = Buffer.from(token, 'base64url');
  if (b.length < 31) return null;
  try {
    const d = createDecipheriv('aes-256-gcm', sealKey('mail-link'), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    const email = Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
    return /^[^@\s]+@[^@\s]+$/.test(email) ? email : null;
  } catch { return null; }
}

/** Fill one template in the brand theme. Strict: a missing value throws, so a half-filled email is never sent. */
export async function renderEmail(code: string, vars: Record<string, unknown>, to: string) {
  const t = TEMPLATES[code];
  if (!t) throw new Error(`no template ${code}`);
  const site = await siteFacts();
  // an email queued before the device list existed carries no list
  const list = { has_list: false, has_ask: false, list_total: '', device_rows: [] };
  const invite = { dropoff_moved: false, dropoff_cancelled: false }; // and one queued before the calendar invites (0174)
  // the emails about new shop devices have their own stop link (their own consent)
  const unsubscribe_url = typeof vars.news_token === 'string' ? `${env.appUrl}/shop-news/${vars.news_token}` : `${env.appUrl}/unsubscribe/${unsubscribeToken(to)}`;
  const choices_url = `${env.appUrl}/email-choices/${unsubscribeToken(to)}`; // the person's own page of choices, no sign-in (0180)
  const values = { ...list, ...invite, contact_email: site.site_email, reply_time: site.reply_time_text, company_address: site.company_address, unsubscribe_url, choices_url, ...vars };
  // a price alert has its own stop link (its own consent), never the one for offers and news
  const stop = t.category === 'marketing' ? values.unsubscribe_url : typeof vars.stop_token === 'string' ? `${env.appUrl}/price-alerts/${vars.stop_token}` : null;
  const fix = (s: string) => s.replaceAll('https://buybackprogram.ca', env.appUrl);
  return { subject: renderText(t.subject, values), html: markTogether(fix(render(t.html, values)), code, t.category, GO_ALONE), text: fix(renderText(t.text, values)), from: t.from, reply_to: t.reply_to, unsubscribe_url: stop };
}


const fake = new FakeSender();
export const fakeOutbox = () => fake.sent;
function senders(): { ses?: MailSender } {
  if (env.emailFake) return { ses: fake };
  const ses = sesConfig(env.raw);
  return ses ? { ses: sesSender(ses) } : {};
}

const SALES = 'BuyBack Program <sales@buybackprogram.ca>';
type Attach = ReturnType<typeof icsAttachment>;
/** The calendar file of a drop-off or a booked call. The kit's outbox run sends no files, so such an email goes in a run of its own. */
function fileOf(r: { to: string; invite?: Invite | null; call?: CallInvite | null }): Attach | null {
  try {
    if (r.call) return callInvite(r.call, { to: r.to, origin: env.appUrl, sales: SALES });
    return r.invite ? icsAttachment(inviteEvent(r.invite, { origin: env.appUrl, to: r.to }), r.invite.method === 'CANCEL' ? 'cancelled.ics' : 'invite.ics') : null;
  } catch { return null; } // the words of the email hold the time: it goes without the file
}
const BATCH = 50, ROUNDS = 8;
/** The outbox run of the minute tick: render what is waiting in the brand theme, then send what is due. A backlog
 *  (a busy hour, a provider outage) is worked through in batches of 50 within the same tick, up to 400 emails, so a
 *  seller's email never waits behind older ones for the next minute. */
export async function runMail(): Promise<{ rendered: number; sent: number; held: number; stuck: number; failed: number }> {
  await rpc('outbox_drop_late');
  const total = { rendered: 0, sent: 0, held: 0, stuck: 0, failed: 0 };
  for (let round = 0; round < ROUNDS; round++) {
    const r = await mailRound();
    total.rendered += r.rendered; total.sent += r.sent; total.held += r.held; total.stuck += r.stuck; total.failed += r.failed;
    if (r.waiting < BATCH && r.due - r.held < BATCH) break;
  }
  return total;
}

async function mailRound(): Promise<{ rendered: number; sent: number; held: number; stuck: number; failed: number; waiting: number; due: number }> {
  const waiting = await rpc<Array<{ id: string; code: string; vars: Record<string, unknown>; to: string }>>('outbox_unrendered', { p_limit: BATCH });
  let rendered = 0;
  const bad: Array<Record<string, unknown>> = [];
  for (const w of waiting) {
    try { await rpc('outbox_rendered', { p: { id: w.id, ...(await renderEmail(w.code, w.vars, w.to)) } }); rendered++; }
    catch (e) { bad.push({ id: w.id, status: 'failed', error: `render: ${e instanceof Error ? e.message : 'error'}`.slice(0, 200) }); }
  }
  if (bad.length) await rpc('outbox_result', { p: bad });
  const due = await rpc<{ rows: Array<OutboxRow & { from: string | null; signin?: boolean; invite?: Invite | null; call?: CallInvite | null; news?: boolean }>; signin_reserve: number; customer_reserve: number; suppressed: string[]; unsubscribed: string[]; sent_today: { ses: number }; daily_cap: number; ses_enabled: boolean; quiet_from: number; quiet_until: number }>('outbox_due', { p_limit: BATCH });
  const s = senders();
  const offset = -new Date().getTimezoneOffset();
  const toronto = Math.round((new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Toronto' })).getTime() - new Date(new Date().toLocaleString('en-US', { timeZone: 'UTC' })).getTime()) / 60000);
  void offset;
  const out: Outcome[] = [];
  const byFrom = new Map<string, { from: string; file: Attach | null; rows: OutboxRow[] }>();
  // sign-in mail is kept apart: everything else stops the reserve short of the daily limit, so a seller can always sign in.
  // Staff notices and marketing stop earlier still, so a customer's own email is never the one that waits for tomorrow.
  // shop news has its own yes and its own stop (0174): a general unsubscribe of before does not hold it back
  for (const r of due.rows) {
    const from = r.from ?? SALES, k = `${r.news ? 'N' : r.signin ? 'S' : r.category === 'transactional' ? 'C' : 'O'}${from}${r.invite || r.call ? ` ${r.id}` : ''}`;
    const g = byFrom.get(k) ?? { from, file: fileOf(r), rows: [] };
    g.rows.push({ ...r, unsubscribeUrl: r.unsubscribeUrl ?? undefined, replyTo: r.replyTo ?? undefined }); byFrom.set(k, g);
  }
  let sesUsed = due.sent_today.ses;
  for (const [key, { from, file, rows }] of byFrom) {
    const kept = key.startsWith('S') ? 0 : due.signin_reserve + (key.startsWith('C') ? 0 : due.customer_reserve), cap = Math.max(due.daily_cap - kept, 0);
    // the category picks the provider (kit 0.1.2): every category through SES (kit 0.3.0)
    const res = await runOutbox(rows, from, file && s.ses ? { ses: { send: (m) => s.ses!.send({ ...m, attachments: [file] }) } } : s, { now: Date.now(), suppressed: new Set(due.suppressed), unsubscribed: new Set(key.startsWith('N') ? [] : due.unsubscribed), sesUsedToday: sesUsed, sesDailyCap: cap, sesEnabled: due.ses_enabled,
      quiet: { from: due.quiet_from, until: due.quiet_until, offsetMinutes: toronto } });
    for (const o of res) if (o.status === 'sent') sesUsed++;
    out.push(...res);
  }
  const results = out.map((o) => o.status === 'held' ? { id: o.id, status: 'held' } : o.status === 'sent' ? { id: o.id, status: 'sent', provider: o.provider, message_id: o.messageId }
    : o.status === 'retry' ? { id: o.id, status: 'retry', error: o.error, retry_in_ms: Math.max(60_000, o.retryAt - Date.now()) }
    : o.status === 'failed' ? { id: o.id, status: 'failed', error: o.error } : { id: o.id, status: 'suppressed' });
  if (results.length) await rpc('outbox_result', { p: results });
  return { rendered, sent: out.filter((o) => o.status === 'sent').length, held: out.filter((o) => o.status === 'held').length, stuck: out.filter((o) => o.status === 'held' && o.reason === 'no_provider').length, failed: out.filter((o) => o.status === 'failed').length + bad.length,
    waiting: waiting.length, due: due.rows.length };
}
