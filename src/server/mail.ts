import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { FakeSender, markTogether, runOutbox, sesConfig, sesSender, type MailSender, type OutboxRow, type Outcome } from '@almash/kit/email';
import { render, renderText } from '../../emails/src/engine.mjs';
import { GO_ALONE } from '../../emails/src/together.mjs';
import templates from '@/emails/templates.generated.json';
import { callInvite, type Invite } from '@/features/calls/model';
import { env } from '@/lib/env';
import { rpc } from './db';
import { siteFacts } from './site';

type Template = { subject: string; html: string; text: string; from: string; reply_to: string; category: string };
const TEMPLATES = templates as Record<string, Template>;

// One-click unsubscribe links are signed, so nobody can unsubscribe someone else by guessing.
const sign = (email: string) => createHmac('sha256', env.unsubscribeSecret || 'dev').update(email.toLowerCase()).digest('base64url').slice(0, 32);
export const unsubscribeToken = (email: string): string => `${Buffer.from(email.toLowerCase()).toString('base64url')}.${sign(email)}`;
export function readUnsubscribeToken(token: string): string | null {
  const [b, s] = token.split('.');
  if (!b || !s) return null;
  const email = Buffer.from(b, 'base64url').toString('utf8');
  const want = Buffer.from(sign(email)), got = Buffer.from(s);
  return want.length === got.length && timingSafeEqual(want, got) && /^[^@\s]+@[^@\s]+$/.test(email) ? email : null;
}

/** Fill one template in the brand theme. Strict: a missing value throws, so a half-filled email is never sent. */
export async function renderEmail(code: string, vars: Record<string, unknown>, to: string) {
  const t = TEMPLATES[code];
  if (!t) throw new Error(`no template ${code}`);
  const site = await siteFacts();
  // an email queued before the device list existed carries no list
  const list = { has_list: false, has_ask: false, list_total: '', device_rows: [] };
  const values = { ...list, contact_email: site.site_email, reply_time: site.reply_time_text, company_address: site.company_address, unsubscribe_url: `${env.appUrl}/unsubscribe/${unsubscribeToken(to)}`, ...vars };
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
  const due = await rpc<{ rows: Array<OutboxRow & { from: string | null; signin?: boolean; invite?: Invite | null }>; signin_reserve: number; customer_reserve: number; suppressed: string[]; unsubscribed: string[]; sent_today: { ses: number }; daily_cap: number; ses_enabled: boolean; quiet_from: number; quiet_until: number }>('outbox_due', { p_limit: BATCH });
  const s = senders();
  const offset = -new Date().getTimezoneOffset();
  const toronto = Math.round((new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Toronto' })).getTime() - new Date(new Date().toLocaleString('en-US', { timeZone: 'UTC' })).getTime()) / 60000);
  void offset;
  const out: Outcome[] = [];
  const byFrom = new Map<string, OutboxRow[]>();
  // an email about a booked call carries its calendar file, so it is sent in a run of its own
  const files = new Map<string, ReturnType<typeof callInvite>>();
  // sign-in mail is kept apart: everything else stops the reserve short of the daily limit, so a seller can always sign in.
  // Staff notices and marketing stop earlier still, so a customer's own email is never the one that waits for tomorrow.
  for (const r of due.rows) { const k = `${r.signin ? 'S' : r.category === 'transactional' ? 'C' : 'O'}${r.from ?? SALES}${r.invite ? `\n${r.id}` : ''}`; if (r.invite) try { files.set(k, callInvite(r.invite, { to: r.to, origin: env.appUrl, sales: SALES })); } catch { /* the words of the email hold the time: it goes without the file */ } (byFrom.get(k) ?? byFrom.set(k, []).get(k)!).push({ ...r, unsubscribeUrl: r.unsubscribeUrl ?? undefined, replyTo: r.replyTo ?? undefined }); }
  let sesUsed = due.sent_today.ses;
  for (const [key, rows] of byFrom) {
    const from = key.slice(1).split('\n')[0]!, file = files.get(key), kept = key.startsWith('S') ? 0 : due.signin_reserve + (key.startsWith('C') ? 0 : due.customer_reserve), cap = Math.max(due.daily_cap - kept, 0);
    // the category picks the provider (kit 0.1.2): every category through SES (kit 0.3.0)
    const res = await runOutbox(rows, from, file && s.ses ? { ses: { send: (m) => s.ses!.send({ ...m, attachments: [file] }) } } : s, { now: Date.now(), suppressed: new Set(due.suppressed), unsubscribed: new Set(due.unsubscribed), sesUsedToday: sesUsed, sesDailyCap: cap, sesEnabled: due.ses_enabled,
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
