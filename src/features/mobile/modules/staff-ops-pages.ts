// The staff pages of the website as app pages (staff-ops-model.ts): the same titles, words, tables and forms, built from the
// same database reads. Pure: no server import, so each builder is unit tested with sample data.
import { extra } from '../../greetings/words.ts';
import { shortDay, stop } from '../../../lib/dates.ts';
import { STATE_WORD, stateLine, type DocRow, type DocView } from '@almash/kit/sign-docs';
import { agentName, agentState, desksOf, SOURCE_WORDS, STATUS_WORDS, type AgentOverview } from '@almash/kit/agents';
import { DONE as AGENT_DONE } from '../../agents/words.ts';
import { newsLines, type ShopNewsStats } from '../../shop/news-stats.ts';
import type { Act, Block, Field, Item, Page, Tone } from './staff-ops-model';
import { csvCell, monthLabel, monthOf, when } from './staff-ops-shape.ts';
import { cadExact, exact } from '../../../lib/cad.ts';
import { commissionPaid } from '../../payout-run/run.ts';
import { ADDED, CHECK_INTRO, COMPANY, dollars, draftLine, expensesCsv, paidWords, receiptWords, type Expense, type ExpenseView } from '../../expenses/words.ts';
import { LIST_VIEWS, METHODS, STATES, TONE, personLabel, taxLabel, type Form as InvoiceForm, type Invoice, type List as InvoiceList } from '../../invoices/doc.ts';
import { bankVerifyAct, banksSwitch, commissionAdmin, moneyAdmin, payoutAdminActs, reviewAdmin, type Me } from './staff-ops-admin.ts';

const tone = (t: 'ok' | 'warm' | 'bad' | 'muted' | 'hot'): Tone => (t === 'ok' ? 'ok' : t === 'bad' || t === 'hot' ? 'bad' : t === 'warm' ? 'warn' : 'quiet');
const badge = (text: string, t: Parameters<typeof tone>[0]) => ({ text, tone: tone(t) });
const f = (key: string, label: string, kind: Field['kind'] = 'text', more: Partial<Field> = {}): Field => ({ key, label, kind, ...more });
const words = (s: string) => s.replace(/_/g, ' ');

// ---- Alerts
const monthWord = (d: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', month: 'short', year: 'numeric' }).format(new Date(`${d.slice(0, 7)}-01T00:00:00Z`));
const PAY_BY: Record<string, string> = { etransfer: 'Interac e-Transfer', bank: 'direct deposit', cash: 'cash', cheque: 'cheque', paypal: 'PayPal', crypto: 'crypto' };
export interface AlertRow { id: string; tier: string; title: string; url: string; created_at: string; read_at: string | null }
export function alertsPage(d: { unread: number; rows: AlertRow[] }): Page {
  const items: Item[] = d.rows.map((a) => ({ key: a.id, title: a.title, lines: [when(a.created_at)], to: a.url.startsWith('/') ? a.url : undefined,
    badges: [...(a.tier === 'urgent' ? [badge('urgent', 'hot')] : [{ text: a.tier, tone: 'quiet' as Tone }]), a.read_at ? { text: 'Read', tone: 'quiet' as Tone } : badge('new', 'warm')] }));
  return { title: 'Alerts', purpose: 'New leads, unclaimed leads, hot visitors and site checks. Each also went to your email.',
    blocks: [...(d.unread ? [{ t: 'form', title: 'Mark all read', act: { name: 'alerts_read', label: 'Mark all read', done: 'Done.' } } as Block] : []), { t: 'list', title: 'Alerts', empty: 'No alerts yet.', items }] };
}

// ---- Identity
export interface IdCheck { id: string; created_at: string; status: string; reason: string | null; reviewed_at: string | null; seller_name: string | null; signer_name: string | null; address: Record<string, string | null>; sale_id: string | null; sale_code: string | null; docs: string[]; asked?: string | null; fixes?: Array<{ code: string; label: string; fix: string }> | null }
export function identityPage(rows: IdCheck[]): Page {
  const pending = rows.filter((r) => r.status === 'pending'), done = rows.filter((r) => r.status !== 'pending');
  const blocks: Block[] = pending.length ? pending.map((c): Block => ({ t: 'list', title: `${c.signer_name ?? c.seller_name ?? 'Seller'}, sale ${c.sale_code ?? ''}`, empty: '', warn: true, items: [{
    key: c.id, title: `Signed as: ${c.signer_name ?? 'not signed'}`,
    lines: [...(c.asked ? [`Sent again. You asked: ${c.asked}`] : []), `Address given: ${[c.address.line1, c.address.city, c.address.province, c.address.postal].filter(Boolean).join(', ') || 'none'}`, `Uploaded ${stop(when(c.created_at))}`, ...(c.docs.length ? [] : ['The image is no longer stored.'])],
    to: c.sale_id ? `/staff/sales/${c.sale_id}` : undefined, images: c.docs.map((id) => ({ id, alt: 'The uploaded ID' })),
    acts: [{ name: 'identity_review', label: 'Approve: the name matches', kind: 'primary', done: 'Approved.', values: { id: c.id, approve: true } },
      { name: 'identity_review', label: 'Ask for a new picture', kind: 'danger', done: 'The seller has been told.', values: { id: c.id, approve: false }, fields: [f('fix', 'What is the one thing to fix?', 'pick', { options: [{ value: '', label: 'Choose one' }, ...(c.fixes ?? []).map((x) => ({ value: x.code, label: x.label }))], value: '' }), f('reason', 'In your own words (optional, the seller reads this too)')] }] }] }))
    : [{ t: 'list', title: 'Waiting for review', empty: 'No ID is waiting.', items: [] }];
  blocks.push({ t: 'list', title: 'Reviewed in the last 14 days', empty: 'None.', items: done.map((c) => ({ key: c.id, title: `${when(c.reviewed_at)}: ${c.seller_name ?? 'Seller'}`, lines: c.reason ? [c.reason] : [], badges: [badge(c.status, c.status === 'approved' ? 'ok' : 'bad')] })) });
  return { title: 'ID checks', purpose: 'Compare the ID with the name on the bill of sale. Approve when the name matches and the ID is a real, current government photo ID. A payout stays blocked until then.', blocks };
}

// ---- Money
interface Line { gl: string; label: string; side: 'in' | 'out'; cents: number; count: number }
export interface MoneyData extends ExpenseView { month: string; status: 'live' | 'draft' | 'final'; statement: { lines: Line[]; in_cents: number; out_cents: number }; finalised_at: string | null; months: Array<{ month: string; status: string }> }
export interface Tips { people: Array<{ name: string; cents: number; n: number }>; rows: Array<{ code: string; cents: number; at: string; shares: Array<{ name: string; cents: number }> | null }> }
const PAID_FROM = [{ value: '1010', label: 'Bank account' }, { value: '1020', label: 'Cash' }];
const noReceipt = (id: string): Act => ({ name: 'expense_no_receipt', label: 'There is no receipt', kind: 'quiet', done: 'Saved.', values: { id }, fields: [f('why', 'Why? For example: bank fee on the statement', 'text', { required: true })] });
/** What waits for Finance over every month: the list the monthly To do opens. */
function expenseCheck(d: MoneyData): Block[] {
  const { drafts, missing } = d.waiting;
  return [...(drafts.length ? [{ t: 'list' as const, title: 'Repeating costs that wait', empty: '', warn: true, items: drafts.map((x): Item => ({ key: `d${x.id}`, title: x.vendor, lines: [x.category, draftLine(x), `Who paid: ${x.paid_by ?? COMPANY}`], acts: [
      { name: 'expense_draft_confirm', label: 'Confirm', kind: 'primary', done: 'In the books. Add its receipt next.', values: { id: x.id }, fields: [f('spent_on', 'Date paid', 'date', { required: true, value: x.due_on }), f('amount_cents', 'Total paid in dollars, tax included', 'money', { required: true, value: dollars(x.amount_cents) }), f('tax_cents', 'GST/HST on the bill (optional)', 'money', x.tax_cents ? { value: dollars(x.tax_cents) } : {})] },
      { name: 'expense_draft_skip', label: 'Not this month', confirm: 'Skip this one? It comes back next month.', done: 'Skipped.', values: { id: x.id } }] })) }] : []),
    ...(missing.length ? [{ t: 'list' as const, title: 'Expenses without a receipt', empty: '', warn: true, items: missing.map((x): Item => ({ key: `m${x.id}`, title: x.vendor, lines: [x.spent_on, x.category, cadExact(x.amount_cents)], receipt: { expense: x.id }, acts: [noReceipt(x.id)] })) }] : [])];
}
/** The steps on one expense, in the order of the website. */
function expenseActs(e: Expense, final: boolean): Act[] {
  return [...(e.paid_by && !e.mine ? [e.paid_back_on ? { name: 'expense_paid_back_undo', label: 'Not paid back', kind: 'quiet' as const, confirm: 'Undo this? The books owe the person again.', done: 'Undone.', values: { id: e.id } }
      : { name: 'expense_paid_back', label: 'Record the pay back', kind: 'quiet' as const, done: 'Recorded.', values: { id: e.id }, fields: [f('on', 'Day it was paid back (this only records it)', 'date', { required: true, hint: 'YYYY-MM-DD' }), f('from', 'From', 'pick', { options: PAID_FROM, value: '1010' })] }] : []),
    ...(!e.receipt && !e.no_receipt_why ? [noReceipt(e.id)] : []),
    ...(!final && !e.paid_back_on ? [{ name: 'expense_remove', label: 'Remove', kind: 'danger' as const, confirm: 'Remove this expense?', done: 'Removed.', values: { id: e.id } }] : [])];
}
/** `check`: only what waits, as the To do of the first working day opens it. */
export function moneyPage(d: MoneyData, tips: Tips, month: string, today = new Date(), me: Me | null = null, check = false): Page {
  const waits = expenseCheck(d);
  if (check) return { title: 'Expenses to check', purpose: 'What is missing over every month.', blocks: waits.length ? [{ t: 'text', text: CHECK_INTRO }, ...waits] : [{ t: 'note', kind: 'ok', text: 'Nothing waits. Every expense has its receipt and every repeating cost is confirmed.' }] };
  const months = d.months.some((m) => m.month === month) ? d.months : [{ month, status: d.status }, ...d.months];
  const stmt = [['account', 'line', 'items', 'in', 'out'].join(','), ...d.statement.lines.map((l) => [l.gl, csvCell(l.label), l.count, l.side === 'in' ? (l.cents / 100).toFixed(2) : '', l.side === 'out' ? (l.cents / 100).toFixed(2) : ''].join(','))].join('\n');
  const exp = expensesCsv(d.expenses);
  const blocks: Block[] = [...waits,
    { t: 'table', title: `${monthLabel(month)}: ${d.status === 'live' ? 'so far' : d.status}`, head: ['Account', 'Line', 'Items', 'In', 'Out'], empty: 'Nothing here yet.', rows: d.statement.lines.map((l) => [l.gl, l.label, String(l.count), l.side === 'in' ? exact(l.cents) : '', l.side === 'out' ? exact(l.cents) : '']) },
    { t: 'text', text: `In ${exact(d.statement.in_cents)}, out ${exact(d.statement.out_cents)}. Device purchases are stock until resold, so this is cash for the month, not profit.` }
  ];
  if (d.status !== 'final') blocks.push({ t: 'form', title: 'Add the expense', act: { name: 'expense_add', label: 'Add the expense', done: ADDED, fields: [
    f('spent_on', 'Date paid', 'date', { required: true, hint: monthOf(today).slice(0, 8) + String(today.getDate()).padStart(2, '0') }), f('category', 'Category', 'pick', { options: d.categories.map((c) => ({ value: c.slug, label: c.label })), value: d.categories[0]?.slug }),
    f('amount_cents', 'Total paid in dollars, tax included', 'money', { required: true }), f('tax_cents', 'GST/HST on the bill (optional)', 'money'),
    f('paid_by', 'Who paid', 'pick', { options: [{ value: '', label: COMPANY }, ...d.people.map((p) => ({ value: p.id, label: `${p.name}, with their own money` }))], value: '' }),
    f('paid_from', 'Paid from', 'pick', { options: PAID_FROM, value: '1010' }), f('vendor', 'Paid to', 'text', { required: true }), f('note', 'Note (optional)'), f('repeat', 'It comes back every month: wait for me to confirm the next one', 'bool')] } });
  blocks.push({ t: 'list', title: 'Expenses', empty: 'No expenses this month.', items: d.expenses.map((e) => ({ key: e.id, title: e.vendor + (e.note ? `: ${e.note}` : ''), lines: [e.spent_on, `${e.category} (${e.gl})`, cadExact(e.amount_cents), `Who paid: ${paidWords(e)}`, `Receipt: ${receiptWords(e)}`, ...(e.mine && !e.paid_back_on ? ['A colleague records that you were paid back.'] : [])],
    receipt: { expense: e.id, ...(e.receipt ? { doc: e.receipt } : {}) }, acts: expenseActs(e, d.status === 'final') })) });
  if (d.repeats.length) blocks.push({ t: 'list', title: 'Costs that come back every month', empty: '', items: d.repeats.map((r) => ({ key: `r${r.id}`, title: r.vendor, lines: [r.category, cadExact(r.amount_cents), `Who pays: ${r.paid_by ?? COMPANY}`, `Next: ${r.next_on}`], acts: [{ name: 'expense_repeat_stop', label: 'Stop', kind: 'danger', confirm: 'Stop this cost? No new draft comes.', done: 'Stopped.', values: { id: r.id } }] })) });
  blocks.push({ t: 'text', title: 'Tips from sellers', text: "Taken from the seller's payout and owed to staff (Tips payable, 2220), paid with pay." });
  blocks.push({ t: 'table', title: 'Tips by person', head: ['Person', 'Tips', 'Total'], empty: 'No tips yet.', rows: tips.people.map((r) => [r.name, String(r.n), exact(r.cents)]) });
  if (tips.rows.length) blocks.push({ t: 'table', title: 'Latest tips', head: ['Sale', 'Tip', 'Split', 'When'], empty: '', rows: tips.rows.slice(0, 20).map((r) => [r.code, exact(r.cents), (r.shares ?? []).map((x) => `${x.name} ${exact(x.cents)}`).join(', '), when(r.at)]) });
  blocks.push(...moneyAdmin(d.status, month, monthOf(today), me));
  return { title: 'Money', purpose: "Money in and out by ledger account for a month, and the expenses behind it (each is posted to the books at once; the GST/HST on a bill is an input tax credit). Last month's statement is drafted on the 1st; an Admin finalises it, and a final month takes no more changes.",
    tabs: { param: 'month', current: month, items: months.map((m) => ({ value: m.month, label: `${monthWord(m.month)}, ${m.status}` })) },
    pdfs: [{ label: 'Statement PDF', title: `Statement ${month.slice(0, 7)}`, what: { kind: 'statement', month } }],
    share: [{ label: 'Statement CSV', filename: `buyback-statement-${month.slice(0, 7)}.csv`, text: stmt }, { label: 'Expenses CSV', filename: `buyback-expenses-${month.slice(0, 7)}.csv`, text: exp }], primary: 'Add the expense', blocks };
}

// ---- Payouts
export interface Payout { id: string; sale_id: string; sale_code: string; title: string; kind: string; amount_cents: number; method: string | null; status: string; needs_approval: boolean; due_at: string; prepared_by: string | null; prepared_name: string | null; approved_name: string | null;
  sent_at: string | null; reference: string | null; fail_reason: string | null; note: string | null; seller_name: string | null; detail: string | null; blockers: string[]; late: boolean; bank_ready: boolean;
  awx: { queued: boolean; status: string | null; transfer_id: string | null; request_id: string | null; error: string | null; claimed: boolean } | null }
export interface PartnerOwed { id: string; name: string; owed_cents: number; pay_cents: number; held_cents: number; why: string | null }
export interface PayoutsData { limit_cents: number; me: string; awx_on: boolean; rows: Payout[]; totals: { due_cents: number; due_count: number; to_approve: number; sent_today_cents: number; sent_30d_cents: number };
  days: Array<{ day: string; ledger_cents: number; count: number; bank_cents: number | null; matched: boolean | null; note: string | null }> }
export interface Banks { on: boolean; banks: Array<{ id: string; seller_id: string; seller_name: string; holder: string; institution_no: string; transit_no: string; last4: string; verified: boolean; verified_name: string | null; created_at: string; phone: string | null }> }
export const PAYOUT_VIEWS = [['open', 'To pay'], ['late', 'Late'], ['approve', 'To approve'], ['sent', 'Sent'], ['days', 'Days and reconciliation'], ['banks', 'Bank accounts']] as const;
const awx = (a: NonNullable<Payout['awx']>): string => (a.queued ? (a.transfer_id ? `Airwallex is sending it (${(a.status ?? 'made').toLowerCase()})` : a.error ? `Airwallex: ${a.error}` : 'On Airwallex: sends within minutes') : a.error ?? '');
/** The state line the website shows for a payout. */
export function payoutState(y: Payout): string {
  if (y.awx && y.status !== 'sent') return awx(y.awx);
  if (y.status === 'sent') return `Sent ${when(y.sent_at)}${y.reference ? `, reference ${y.reference}` : ''}`;
  if (y.blockers.length) return y.blockers.join('. ');
  if (y.status === 'failed') return `Failed: ${y.fail_reason}`;
  if (y.status === 'ready' && y.needs_approval) return `Prepared by ${y.prepared_name}, waiting for an Admin`;
  if (y.status === 'approved') return `Approved by ${y.approved_name}`;
  return y.status;
}
/** The actions on one payout for Finance and Admin. An Admin's own (approve, take off Airwallex): payoutAdminActs. */
export function payoutActs(y: Payout, awxOn: boolean): Act[] {
  // Same order as the website's Payouts table. Sending, marking sent or failed and the Airwallex queue move money out: the app runs
  // them only after Face ID and the authenticator code (money: true). Above the limit the database needs a second person, an Admin.
  if (y.status === 'sent') return [{ name: 'payout_fail', label: 'It came back', kind: 'danger', money: true, confirm: 'Mark this payout as failed? The seller is asked to check their payout details.', done: 'Marked as failed.', values: { id: y.id }, fields: [{ key: 'reason', label: 'Reason', kind: 'text' }] }];
  if (y.blockers.length) return [];
  if (y.status === 'due' || y.status === 'failed') return [{ name: 'payout_prepare', label: 'Checked: ready to send', done: 'Ready.', values: { id: y.id } }];
  if ((y.status === 'ready' && y.needs_approval) || y.awx?.queued) return [];
  const queue = awxOn && y.bank_ready && y.amount_cents > 0;
  const send: Act = { name: 'payout_send', label: 'Mark as sent', kind: queue ? 'quiet' : 'primary', money: true, done: 'Sent. The seller has been told.', values: { id: y.id }, fields: [{ key: 'reference', label: 'Bank reference', kind: 'text' }] };
  const awx: Act[] = queue ? [{ name: 'payout_awx_queue', label: 'Send through Airwallex', kind: 'primary', money: true, confirm: "Send this payout to the seller's verified bank account through Airwallex?", done: 'On Airwallex. It is recorded as sent when Airwallex pays it.', values: { id: y.id } }] : [];
  return [...awx, send];
}
export function payoutsCsv(rows: Array<Record<string, string | number | null>>): string {
  const cols = ['sale_code', 'kind', 'status', 'amount_cents', 'method', 'seller_name', 'due_at', 'sent_at', 'reference', 'prepared_name', 'approved_name', 'note'];
  return [cols.join(','), ...rows.map((r) => cols.map((c) => (c === 'amount_cents' ? (Number(r[c]) / 100).toFixed(2) : csvCell(r[c]))).join(','))].join('\n');
}
export function payoutsPage(d: PayoutsData, view: string, banks: Banks | null, csv: string | null, me: Me | null = null, partners: PartnerOwed[] = []): Page {
  const v = PAYOUT_VIEWS.some(([x]) => x === view) ? view : 'open';
  const blocks: Block[] = [{ t: 'tiles', items: [{ k: 'To pay', v: `${d.totals.due_count}\n${exact(d.totals.due_cents)}`, warn: d.totals.due_count > 0 }, { k: 'To approve', v: String(d.totals.to_approve), warn: d.totals.to_approve > 0 }, { k: 'Sent today', v: exact(d.totals.sent_today_cents) }, { k: 'Sent in 30 days', v: exact(d.totals.sent_30d_cents) }] }];
  if (v === 'banks' && banks) {
    blocks.push({ t: 'text', title: 'Direct deposit through Airwallex', text: `Airwallex payouts are ${banks.on ? 'on' : 'off'}.${banks.on ? ' Sellers can choose direct deposit, and a payout to a verified account can be sent through Airwallex.' : ' Direct deposit is not offered and every payout is sent by hand.'}` });
    blocks.push({ t: 'list', title: 'Bank accounts', empty: 'No seller has given a bank account yet.', items: banks.banks.map((x) => ({ key: x.id, title: x.seller_name, lines: [`${x.holder}: institution ${x.institution_no}, transit ${x.transit_no}, ending ${x.last4}`, `Added ${when(x.created_at)}`], badges: [x.verified ? badge(`verified${x.verified_name ? ` by ${x.verified_name}` : ''}`, 'ok') : badge('to verify', 'warm')], acts: bankVerifyAct(x.id, x.verified, me) })) });
    blocks.push(...banksSwitch(banks.on, me));
    blocks.push({ t: 'text', text: 'Call the seller on the number in their account, read back the numbers, then verify. Airwallex never pays an account nobody verified.' });
  } else if (v === 'days') {
    blocks.push({ t: 'list', title: 'Days', empty: 'No payouts sent in the last 45 days.', items: d.days.map((x) => ({ key: x.day, title: x.day, lines: [`Payouts: ${x.count}`, `Ledger total: ${exact(x.ledger_cents)}`, ...(x.bank_cents === null ? [] : [`Bank total: ${exact(x.bank_cents)}`])],
      badges: [x.matched === null ? badge('not reconciled', 'warm') : x.matched ? badge('matches', 'ok') : badge('does not match', 'bad')],
      acts: [{ name: 'payout_day_reconcile', label: 'Reconcile', done: 'Saved.', values: { day: x.day }, fields: [f('bank_cents', 'Bank total in dollars', 'money', { required: true })] }] })) });
  } else {
    blocks.push({ t: 'list', title: PAYOUT_VIEWS.find(([x]) => x === v)![1], empty: v === 'open' ? 'Nothing to pay right now.' : v === 'late' ? 'Every payout is inside the promised time.' : 'Nothing here.', items: d.rows.map((y) => ({
      key: y.id, title: y.sale_code, to: `/staff/sales/${y.sale_id}`,
      badges: [...(y.kind === 'correction' ? [{ text: 'correction', tone: 'quiet' as Tone }] : []), ...(y.late ? [badge('late', 'bad')] : [])],
      lines: [...(y.seller_name ? [y.seller_name] : []), `Amount: ${exact(y.amount_cents)}`, ...([y.method, y.detail].filter(Boolean).length ? [`Pay by ${PAY_BY[String(y.method)] ?? y.method}${y.detail ? `: ${y.detail}` : ''}`] : []), payoutState(y), ...(y.status === 'ready' && y.needs_approval ? ['Needs an Admin who did not prepare it'] : [])],
      acts: [...payoutActs(y, d.awx_on), ...payoutAdminActs(y, me)] })) });
    blocks.push({ t: 'text', text: "Check each payout here. Sending the money or marking it sent asks for Face ID and your authenticator code first." });
    if (partners.length) blocks.push({ t: 'list', title: 'Owed to partners', empty: '', items: partners.map((x) => ({ key: x.id, title: x.name, ...(me?.role === 'admin' ? { to: `/admin/growth?on=${x.id}` } : {}), badges: x.why ? [badge('waits', 'bad')] : [],
      lines: [`Owed: ${cadExact(x.owed_cents)}`, `To pay now: ${cadExact(x.pay_cents)}`, ...(x.why ? [`Waits: ${cadExact(x.held_cents)}. ${x.why}`] : [])] })) },
      { t: 'text', text: 'They are paid by an approved monthly statement, with the payout run. What waits is paid once the partner signs.' });
  }
  return { title: 'Payouts', purpose: `Every dollar paid to sellers. Finance sends up to ${exact(d.limit_cents)} alone; above that an Admin who did not prepare the payout approves it first.`,
    tabs: { param: 'view', current: v, items: PAYOUT_VIEWS.map(([value, label]) => ({ value, label })) }, share: csv ? [{ label: 'Download the ledger (CSV)', filename: 'buyback-payouts.csv', text: csv }] : undefined, blocks };
}

// ---- Commissions
export interface CommissionsData { month: string; locked: boolean; paid?: Record<string, { cents: number; paid_at: string | null }>; rows: Array<{ staff_id: string; name: string; devices: number; per_device: number; cents: number; taken_back: number }>; tiers: Array<{ min_devices: number; per_device_cents: number }>;
  lines: Array<{ sale_code: string; sale_id: string; devices: number; cents: number; kind: string; note: string | null; at: string }> }
export function commissionsPage(d: CommissionsData, month: string, me: { id: string; role: string }): Page {
  const mine = d.rows.find((r) => r.staff_id === me.id);
  const blocks: Block[] = [];
  if (mine) blocks.push({ t: 'kv', title: `${monthLabel(month)}${d.locked ? ' (locked)' : ''}`, rows: [['Paid devices', String(mine.devices)], ['Per device this month', exact(mine.per_device)], ['Taken back', exact(-mine.taken_back)], ['Commission', exact(mine.cents)], ...(d.paid?.[mine.staff_id] ? [['Paid', commissionPaid(d.paid[mine.staff_id])] as [string, string]] : [])] });
  else if (me.role === 'sales') blocks.push({ t: 'text', title: `${monthLabel(month)}${d.locked ? ' (locked)' : ''}`, text: 'No paid devices on your sales yet this month.' });
  if (me.role === 'admin') blocks.push({ t: 'table', title: `${monthLabel(month)}${d.locked ? ' (locked)' : ''}`, head: ['Person', 'Devices', 'Per device', 'Taken back', 'Commission', 'Paid'], empty: 'No commissions this month.', rows: d.rows.map((r) => [r.name, String(r.devices), exact(r.per_device), exact(-r.taken_back), exact(r.cents), commissionPaid(d.paid?.[r.staff_id])]) });
  blocks.push({ t: 'list', title: 'Your sales behind it', empty: 'Nothing yet.', items: d.lines.map((l, i) => ({ key: `${l.sale_id}-${i}`, title: l.sale_code, to: `/staff/sales/${l.sale_id}`, lines: [...(l.note ? [l.note] : []), when(l.at)], badges: [l.kind === 'earned' ? badge(`${l.devices} paid devices`, 'ok') : badge(`${exact(-l.cents)} taken back`, 'warm')] })) });
  blocks.push({ t: 'table', title: 'Tiers', head: ['From devices in the month', 'Per device'], empty: 'Nothing here yet.', rows: d.tiers.map((t) => [String(t.min_devices), exact(t.per_device_cents)]) });
  blocks.push(...commissionAdmin(d.locked, month, me));
  const prev = new Date(`${month}T12:00:00Z`); prev.setUTCMonth(prev.getUTCMonth() - 1);
  const pm = `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, '0')}-01`;
  return { title: 'Commissions', purpose: 'An amount for every paid device on the sales you own. The more devices in the month, the higher the amount for all of them. A payout corrected down later takes the same share back.',
    tabs: { param: 'month', current: month, items: [{ value: monthOf(new Date()), label: 'This month' }, { value: pm, label: 'Previous month' }].filter((x, i, a) => a.findIndex((y) => y.value === x.value) === i) }, blocks };
}

// ---- Disputes
export const KIND: Record<string, string> = { payout: 'Payout question from a seller', chargeback: 'Card chargeback on a shop sale', small_claims: 'Small claims court' };
export const REASON: Record<string, string> = { not_received: 'Says it was not received', deduction: 'Disputes a price change', wrong_amount: 'Wrong amount', fraud: 'Fraud', not_recognized: 'Not recognised',
  not_as_described: 'Not as described', credit_not_processed: 'Credit not processed', duplicate: 'Charged twice', other: 'Other' };
const opts = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }));
export interface DisputeRow { id: string; number: string; kind: string; reason: string; amount_cents: number; status: string; respond_by: string; ref: string | null; opened_at: string }
const TZ = 'America/Toronto';
/** Documents to sign (kit sign-docs): a PDF is prepared and downloaded on the website; here staff follow it, remind and withdraw. */
export function documentsPage(rows: DocRow[]): Page {
  return { title: 'Documents to sign', purpose: 'Upload a PDF and mark its places on the website. Here you follow it until everyone has signed.', blocks: [
    { t: 'list', title: 'Documents', empty: 'No documents yet.', items: rows.map((r) => ({ key: r.id, title: r.title, to: `/staff/documents/${r.id}`, lines: [`${r.number}, ${r.signers.map((x) => x.name).join(', ')}`, stateLine(r, TZ)],
      badges: [badge(STATE_WORD[r.state], r.state === 'signed' ? 'ok' : r.state === 'expired' ? 'bad' : r.state === 'draft' || r.state === 'withdrawn' ? 'muted' : 'warm')] })) }] };
}
export function documentPage(d: DocView): Page {
  const live = ['sent', 'opened', 'part', 'expired'].includes(d.state), b: Block[] = [
    { t: 'kv', rows: kv([['Number', d.number], ['Where it stands', stateLine(d, TZ)], ['Made by', d.by], ['Why withdrawn', d.withdrawn_why]]) }];
  if (d.state === 'draft') b.push({ t: 'text', text: 'Mark the places and send it on the website.' });
  if (d.state === 'signed') b.push({ t: 'text', text: 'The signed PDF is on this page of the website.' });
  b.push({ t: 'list', title: 'Who signs', empty: '', items: d.signers.map((x) => ({ key: x.id, title: x.name, lines: [x.email, x.signed_at ? `Signed ${when(x.signed_at)}` : x.ended ? 'The link has ended' : x.opened_at ? `Opened ${when(x.opened_at)}` : d.sent_at ? 'Not opened yet' : 'Not sent yet'],
    acts: live && x.can_remind ? [{ name: 'sign_remind', label: 'Send a reminder', kind: 'quiet', done: 'Reminder sent.', values: { id: d.id, signer: x.id } }] : [] })) });
  if (live) b.push({ t: 'form', title: 'Withdraw it', intro: 'Its links stop working. A document that everyone signed stays.', act: { name: 'sign_withdraw', label: 'Withdraw', kind: 'danger', done: 'Withdrawn. Its links do not work any more.', values: { id: d.id },
    fields: [f('note', d.any_signed ? 'Why (those who signed read it)' : 'Why (optional)', 'text', d.any_signed ? { required: true } : {})] } });
  return { title: d.title, blocks: b };
}
export function disputesPage(rows: DisputeRow[], now = Date.now()): Page {
  const t = (s: string) => (s === 'won' ? 'ok' : s === 'lost' ? 'bad' : s === 'open' ? 'warm' : 'muted') as 'ok' | 'bad' | 'warm' | 'muted';
  return { title: 'Disputes', purpose: 'Payout disputes, card chargebacks on shop sales and small claims. Open one the day it arrives: the pack gathers the evidence and writes the cover letter.', primary: 'Open a dispute', blocks: [
    { t: 'form', title: 'Open a dispute', act: { name: 'dispute_open', label: 'Open the dispute', kind: 'primary', done: 'Opened. The pack is ready below.', fields: [
      f('kind', 'Kind', 'pick', { options: opts(KIND), value: 'payout' }), f('reason', 'What they say', 'pick', { options: opts(REASON), value: 'not_received' }), f('ref', 'Sale code (BB-...) or shop item number'),
      f('amount_cents', 'Amount in dispute, in dollars', 'money'), f('respond_by', 'Answer due by', 'date'), f('provider_ref', 'Card or court reference (optional)'), f('claim', 'Their words, as received', 'long')] } },
    { t: 'list', title: 'All disputes', empty: 'No disputes. Good.', items: rows.map((r) => ({ key: r.id, title: r.number, to: `/staff/disputes/${r.id}`,
      lines: [KIND[r.kind] ?? r.kind, REASON[r.reason] ?? r.reason, ...(r.ref ? [`Sale or item: ${r.ref}`] : []), `Amount: ${exact(r.amount_cents)}`, `Answer by ${r.respond_by}`, `Opened ${when(r.opened_at)}`],
      badges: [badge(r.status, t(r.status)), ...(r.status === 'open' && new Date(r.respond_by).getTime() - now < 3 * 86400e3 ? [badge('soon', 'hot')] : [])] })) }] };
}
type J = Record<string, unknown>;
export interface Pack { dispute: { id: string; number: string; kind: string; reason: string; amount_cents: number; status: string; respond_by: string; claim: string; provider_ref: string | null; outcome_note: string | null; ref: string | null };
  letter: string; sale: (J & { id: string; code: string; title: string; offer_cents: number; final_cents: number | null; final_offer_reason: string | null }) | null;
  agreement: { kind: string; signer: string; signed_at: string; sha256: string; version: number; declarations: J; device: string | null; network_key: string | null } | null; identity: { status: string; at: string } | null;
  devices: Array<{ n: number; model: string; storage: string | null; quoted: string; graded: string | null; offered_cents: number; final_cents: number | null; note: string | null; imei: string | null; serial: string | null; imei_check: string; imei_check_note: string | null; imei_checked_at: string | null; lock_state: string; wiped: boolean; graded_at: string | null; graded_by: string | null }>;
  deductions: { missing_count: number } | null; photos: Array<{ id: string; kind: string; at: string; device_n: number | null; sha256: string }>; shop_item: J | null; shop_photos: Array<{ id: string }>;
  buyer: { name: string | null; email: string | null; phone: string | null; created_at: string; notes: Array<{ at: string; kind: string; body: string }> } | null;
  notices: Array<{ code: string; to: string; status: string; at: string; sent_at: string | null; provider: string | null; message_id: string | null }>; texts: Array<{ at: string; status: string; body: string; outcome: string | null }>;
  payouts: Array<{ kind: string; amount_cents: number; tip_cents: number; method: string | null; status: string; reference: string | null; sent_at: string | null; sent_by: string | null; approved_by: string | null }>;
  messages: Array<{ at: string; from: string; body: string }>; history: Array<{ at: string; from_status: string | null; to_status: string; actor: string | null }>; other_sales: Array<{ code: string; status: string; paid_at: string | null }> }
const kv = (rows: Array<[string, unknown]>): Array<[string, string]> => rows.filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== false).map(([k, v]) => [k, String(v)]);
/** One dispute's evidence pack, in the order the website shows it. */
export function disputePage(p: Pack): Page {
  const d = p.dispute, s = p.sale, b: Block[] = [];
  b.push({ t: 'text', title: 'Their claim', text: d.claim + (d.provider_ref ? `\nReference: ${d.provider_ref}` : '') });
  b.push({ t: 'text', title: 'Cover letter', text: p.letter });
  if (s) b.push({ t: 'kv', title: `Sale ${s.code}`, rows: kv([['Device', s.title], ['Offer accepted', exact(s.offer_cents)], ['Final price', s.final_cents !== null ? exact(s.final_cents) : null], ['Why lower', s.final_offer_reason], ['Offer sent', when(s.offered_at as string)], ['Accepted', when(s.accepted_at as string)],
    ['Received', when(s.received_at as string)], ['Inspected', when(s.inspected_at as string)], ['Final offer answered', when(s.final_decided_at as string)], ['Paid', when(s.paid_at as string)], ['Seller', s.seller], ['Email', s.email]]) });
  if (p.agreement) b.push({ t: 'kv', title: 'Signed bill of sale', rows: kv([['Signed by', p.agreement.signer], ['Signed', when(p.agreement.signed_at)], ['Version', p.agreement.version], ['Fingerprint (SHA-256)', p.agreement.sha256],
    ['Declarations', Object.entries(p.agreement.declarations).filter(([, v]) => v === true).map(([k]) => words(k)).join(', ')], ['Signed on', p.agreement.device], ['Network key', p.agreement.network_key], ['ID check', p.identity ? `${p.identity.status}, ${when(p.identity.at)}` : 'none']]) });
  if (p.devices.length) {
    b.push({ t: 'list', title: 'Devices, grading and checks', empty: '', items: p.devices.map((x) => ({ key: String(x.n), title: `${x.n}. ${x.model}${x.storage ? `, ${x.storage}` : ''}`, lines: [`Described / found: ${x.quoted} / ${x.graded ?? 'not graded'}`, `Offered / paid: ${exact(x.offered_cents)} / ${x.final_cents !== null ? exact(x.final_cents) : ''}`,
      ...(x.note ? [`Found: ${x.note}`] : []), ...(x.imei ?? x.serial ? [`IMEI or serial: ${x.imei ?? x.serial}`] : []), `Blacklist and finance check: ${x.imei_check}${x.imei_check_note ? `: ${x.imei_check_note}` : ''}${x.imei_checked_at ? `, ${when(x.imei_checked_at)}` : ''}`,
      `Lock: ${x.lock_state.replace('_', ' ')}`, `Erased: ${x.wiped ? 'yes' : 'no'}`, `Graded: ${when(x.graded_at)}${x.graded_by ? `, ${x.graded_by}` : ''}`] })) });
    if (p.deductions) b.push({ t: 'note', kind: p.deductions.missing_count ? 'bad' : 'ok', text: p.deductions.missing_count ? `evidence missing on ${p.deductions.missing_count} price change(s)` : 'every price change has its evidence' });
  }
  if (p.photos.length) b.push({ t: 'list', title: 'Photos', empty: '', items: p.photos.map((x, i) => ({ key: x.id, title: `${x.kind === 'intake_photo' ? 'Inspection' : 'Seller'} photo ${i + 1}${x.device_n ? `, device ${x.device_n}` : ''}`, lines: [`${when(x.at)}, SHA-256 ${x.sha256.slice(0, 16)}`], images: [{ id: x.id, alt: `Photo ${i + 1}` }] })) });
  if (p.shop_item) b.push({ t: 'kv', title: 'Shop sale', rows: Object.entries(p.shop_item).map(([k, v]): [string, string] => [words(k), k.endsWith('_cents') ? exact(v as number) : k.endsWith('_at') ? when(v as string) : String(v ?? '')]).filter(([, v]) => v !== '') });
  if (p.buyer) { b.push({ t: 'kv', title: 'The buyer', rows: kv([['Name', p.buyer.name], ['Email', p.buyer.email], ['Phone', p.buyer.phone], ['First contact', when(p.buyer.created_at)]]) });
    if (p.buyer.notes.length) b.push({ t: 'list', title: 'Buyer notes', empty: '', items: p.buyer.notes.map((n, i) => ({ key: `n${i}`, title: `${when(n.at)} (${n.kind})`, lines: [n.body] })) }); }
  if (p.payouts.length) b.push({ t: 'table', title: 'Payouts', head: ['Kind', 'Amount', 'Tip left', 'Method', 'Status', 'Reference', 'Sent', 'Approved by'], empty: '', rows: p.payouts.map((y) => [y.kind, exact(y.amount_cents), y.tip_cents ? exact(y.tip_cents) : '', y.method ?? '', y.status, y.reference ?? '', `${when(y.sent_at)}${y.sent_by ? `, ${y.sent_by}` : ''}`, y.approved_by ?? '']) });
  if (p.notices.length) b.push({ t: 'table', title: 'Notices sent', head: ['Notice', 'To', 'Status', 'Sent', 'Delivery id'], empty: '', rows: p.notices.map((n) => [words(n.code), n.to, n.status, when(n.sent_at), n.message_id ?? '']) });
  if (p.messages.length || p.texts.length) b.push({ t: 'list', title: 'Messages and texts', empty: '', items: [...p.messages.map((m, i) => ({ key: `m${i}`, title: `${when(m.at)} ${m.from}`, lines: [m.body] })), ...p.texts.map((x, i) => ({ key: `t${i}`, title: `${when(x.at)} text (${x.status}${x.outcome ? `, ${x.outcome}` : ''})`, lines: [x.body] }))] });
  if (p.history.length) b.push({ t: 'list', title: 'Steps of the sale', empty: '', items: p.history.map((h, i) => ({ key: `h${i}`, title: `${when(h.at)}: ${words(h.to_status)}`, lines: h.actor ? [/^[0-9a-f-]{36}$/.test(h.actor) ? 'Staff' : h.actor] : [] })) });
  if (p.other_sales.length) b.push({ t: 'list', title: "The seller's other sales", empty: '', items: p.other_sales.map((o) => ({ key: o.code, title: `${o.code}: ${words(o.status)}`, lines: o.paid_at ? [`paid ${when(o.paid_at)}`] : [] })) });
  b.push({ t: 'form', title: 'Update', act: { name: 'dispute_update', label: 'Save', done: 'Saved.', values: { id: d.id }, fields: [
    f('status', 'Status', 'pick', { options: ['open', 'submitted', 'won', 'lost', 'settled', 'closed'].map((x) => ({ value: x, label: x })), value: d.status }), f('note', 'How it ended or what was sent', 'long', { value: d.outcome_note ?? '' })] } });
  return { title: `Dispute ${d.number}`, purpose: `${KIND[d.kind] ?? d.kind}: ${REASON[d.reason] ?? d.reason}. ${exact(d.amount_cents)}, answer by ${d.respond_by}.`, blocks: [{ t: 'note', kind: d.status === 'won' ? 'ok' : 'warn', text: `Status: ${d.status}` }, ...b] };
}

// ---- Risk
export interface RiskRow { device_id: string; sale_id: string; sale_code: string; sale_status: string; model: string; imei_tail: string | null; serial_tail: string | null; check: 'pending' | 'clear' | 'flagged'; note: string | null; source: string | null; lock: string; at: string | null; cleared_reason: string | null; cleared_at: string | null; held_cents: number | null }
export function riskPage(d: { rows: RiskRow[]; flagged: number; waiting: number }): Page {
  return { title: 'Risk', purpose: 'Devices flagged as lost, stolen, financed or locked are held: nothing is paid until an Admin clears the hold on the sale, with a reason.', blocks: [
    { t: 'kv', title: 'Now', rows: [['On hold', String(d.flagged)], ['Waiting for the check', String(d.waiting)]] },
    { t: 'list', title: 'Devices', empty: 'Nothing on hold and nothing waiting.', items: d.rows.map((r) => ({ key: r.device_id, title: `${r.sale_code}: ${r.model}${r.imei_tail ? `, IMEI ending ${r.imei_tail}` : r.serial_tail ? `, serial ending ${r.serial_tail}` : ''}`, to: `/staff/sales/${r.sale_id}`,
      lines: [`${r.note ?? ''}${r.source ? ` (${r.source === 'provider' ? 'device check provider' : 'staff'})` : ''}`.trim(), ...(r.cleared_reason ? [`Lifted ${when(r.cleared_at)}: ${r.cleared_reason}`] : []), ...(r.check === 'flagged' ? [`Held: ${exact(r.held_cents)}`] : []), when(r.at)].filter(Boolean),
      badges: [badge(r.check === 'clear' && r.cleared_at ? 'hold lifted' : r.check, r.check === 'flagged' ? 'bad' : r.check === 'clear' ? 'ok' : 'warm')] })) }] };
}

// ---- Reviews and bonus codes
const FROM = { site: 'our review form', profile: 'the business profile', outside: 'added by an Admin' } as const;
export interface Review { id: string; rating: number; body: string; display_name: string; status: 'pending' | 'published' | 'hidden'; hidden_reason: string | null; created_at: string; sale_id: string | null; sale_code: string | null; source?: 'site' | 'profile' | 'outside'; review_url?: string | null; match_note?: string | null; model: string | null }
export interface Code { code: string; cents: number; bps?: number | null; min_sale_cents: number; source: string; label: string | null; has_email: boolean; expires_at: string; uses: number; max_uses: number; created_at: string }
export function reviewsPage(r: { rows: Review[]; stats: { published: number; pending: number; hidden: number; average: number | null; asked: number } }, codes: Code[], me: Me | null = null): Page {
  const page: Page = { title: 'Reviews and bonus codes', purpose: 'Every review comes from a seller we paid. Publish it as written; hide only abuse, private details or a review of the wrong business, with a reason.', primary: 'Make a code', blocks: [
    { t: 'kv', title: 'Reviews', rows: [['Waiting for you', String(r.stats.pending)], ['Published', String(r.stats.published)], ['Hidden', String(r.stats.hidden)], ['Average published', r.stats.average !== null ? `${r.stats.average} of 5` : 'none yet'], ['Sellers asked', String(r.stats.asked)]] },
    { t: 'list', title: 'Reviews', empty: 'No reviews yet. Sellers are asked a few days after their payout.', items: r.rows.map((x) => ({ key: x.id, title: x.body, to: x.sale_id ? `/staff/sales/${x.sale_id}` : undefined,
      lines: [`${x.display_name}${x.model ? `, ${x.model}` : ''}, ${x.sale_id ? x.sale_code : 'no sale matched'}, ${when(x.created_at)}, from ${FROM[x.source ?? 'site']}`, `${x.status}${x.hidden_reason ? `: ${x.hidden_reason}` : ''}`],
      badges: [badge(`${x.rating} of 5`, x.rating >= 4 ? 'ok' : x.rating <= 2 ? 'bad' : 'warm')],
      acts: [...(x.status !== 'published' ? [{ name: 'review_decide', label: 'Publish as written', done: 'Published.', values: { id: x.id, publish: true } }] : []),
        ...(x.status !== 'hidden' ? [{ name: 'review_decide', label: 'Hide it', kind: 'danger' as const, done: 'Hidden.', values: { id: x.id, publish: false }, fields: [f('reason', 'Reason (kept in the audit log)')] }] : [])] })) },
    { t: 'text', title: 'Bonus codes', text: "A bonus code adds money to a seller's offer when it is made: the seller types it on the sell request, or it is matched by their email address. One use per sale unless you allow more. Prize codes from the game show here too." },
    { t: 'form', title: 'Make a code', act: { name: 'bonus_code_make', label: 'Make a code', done: 'Made. It is at the top of the list.', fields: [
      f('cents', 'Bonus in dollars (1 to 200)', 'money'), f('min_sale_cents', 'Smallest sale it applies to, in dollars (optional)', 'money'), f('email', 'For one person only: their email address (optional)'),
      f('days', 'Days it stays good', 'int', { value: '30' }), f('max_uses', 'How many sales may use it', 'int', { value: '1' }), f('label', 'What it is for (shown on the offer)', 'text', { hint: 'For example: Thank you for coming back' })] } },
    { t: 'list', title: 'Bonus codes', empty: 'No codes yet.', items: codes.map((c) => ({ key: c.code, title: c.code, lines: [`Bonus: ${c.bps ? extra(c.bps, c.cents) : exact(c.cents)}`, `From: ${c.source}${c.has_email ? ', one person' : ''}`, ...(c.min_sale_cents ? [`Min. sale: ${exact(c.min_sale_cents)}`] : []), c.bps ? `Used: ${c.uses}, once a person` : `Used: ${c.uses} of ${c.max_uses}`, `Good until ${when(c.expires_at)}`] })) }] };
  page.blocks.push(...reviewAdmin(me));
  return page;
}

// ---- Shop
export interface ShopItem { id: string; number: string; title: string; storage: string | null; condition: string; condition_label: string; colour: string | null; description: string | null; price_cents: number; status: 'draft' | 'listed' | 'reserved' | 'sold'; from_sale: boolean; updated_at: string; photos: Array<{ id: string }> }
export interface ShopData { items: ShopItem[]; ready: Array<{ id: string; model_name: string; storage: string | null; condition: string; sale_code: string }>; conditions: Array<{ id: string; label: string }>; photos_max: number; news?: ShopNewsStats }
const NEXT: Record<ShopItem['status'], Array<[ShopItem['status'], string]>> = { draft: [['listed', 'List in the shop']], listed: [['reserved', 'Reserve'], ['sold', 'Mark sold'], ['draft', 'Take off the shop']], reserved: [['sold', 'Mark sold'], ['listed', 'Back to listed']], sold: [] };
const STATE_TONE = { draft: 'muted', listed: 'ok', reserved: 'warm', sold: 'muted' } as const;
export function shopPage(d: ShopData): Page {
  const cond = (value?: string): Field => f('condition', 'Condition', 'pick', { options: d.conditions.map((c) => ({ value: c.id, label: c.label })), value: value ?? 'good' });
  const blocks: Block[] = d.news ? [{ t: 'text', title: 'New devices by email', text: newsLines(d.news).join('\n') }] : [];
  if (d.ready.length) blocks.push({ t: 'form', title: 'Bought devices ready to sell', act: { name: 'resale_save', label: 'Add to the shop list', done: 'Added as a draft. Add photos, then list it.', fields: [
    f('device_id', 'Device', 'pick', { options: d.ready.map((r) => ({ value: r.id, label: `${r.model_name}${r.storage ? `, ${r.storage}` : ''} (${r.condition}), sale ${r.sale_code}` })), value: d.ready[0]!.id }), f('price_cents', 'Price in dollars', 'money'), f('colour', 'Colour (optional)')] } });
  blocks.push({ t: 'form', title: 'Add a device by hand', act: { name: 'resale_save', label: 'Add to the shop list', done: 'Added as a draft. Add photos, then list it.', fields: [
    f('title', 'Model', 'text', { hint: 'For example iPhone 13 Pro' }), f('storage', 'Storage (optional)', 'text', { hint: '128GB' }), cond(), f('colour', 'Colour (optional)'), f('price_cents', 'Price in dollars', 'money'), f('description', 'About this device (optional)', 'long')] } });
  if (!d.items.length) blocks.push({ t: 'text', text: 'No devices in the shop list yet.' });
  for (const i of d.items) blocks.push({ t: 'list', title: `${i.number}: ${i.title}${i.storage ? `, ${i.storage}` : ''}`, empty: '', items: [{ key: i.id, title: `${exact(i.price_cents)}, ${i.condition_label}${i.colour ? `, ${i.colour}` : ''}${i.from_sale ? ', bought from a seller' : ''}`,
    lines: [`Changed ${stop(when(i.updated_at))}`, ...(i.status !== 'sold' && !i.photos.length ? ['No photos yet. A device needs one before it is listed.'] : [])], badges: [badge(i.status, STATE_TONE[i.status])],
    images: i.photos.map((p, n) => ({ id: p.id, alt: `Photo ${n + 1}`, shop: true })), ...(i.status === 'sold' ? {} : { photoFor: i.id, photoMax: d.photos_max }),
    acts: i.status === 'sold' ? [] : [{ name: 'resale_save', label: 'Change the details', kind: 'quiet', done: 'Saved.', values: { id: i.id }, fields: [f('title', 'Model', 'text', { value: i.title }), f('storage', 'Storage', 'text', { value: i.storage ?? '' }), cond(i.condition), f('colour', 'Colour', 'text', { value: i.colour ?? '' }),
        f('price_cents', 'Price in dollars', 'money', { value: String(i.price_cents / 100) }), f('description', 'About this device', 'long', { value: i.description ?? '' })] },
      ...NEXT[i.status].map(([to, label]): Act => ({ name: 'resale_status', label, kind: to === 'listed' ? 'primary' : 'quiet', done: 'Done.', values: { id: i.id, to }, confirm: to === 'sold' ? `Mark ${i.number} as sold? It leaves the shop for good.` : undefined }))] }] });
  return { title: 'Shop', purpose: 'Devices for sale on the public shop. A device is listed once it has a photo; a request to buy arrives in Leads.', primary: 'Add a device by hand', blocks };
}

// ---- Connect an assistant
export interface ApiKey { id: string; label: string; tail: string; scope: 'read' | 'write'; who: string; mine: boolean; client: string | null; created_at: string; expires_at: string | null; last_used_at: string | null; calls: number; revoked_at: string | null }
export function connectPage(d: { rows: ApiKey[]; enabled: boolean }, address: string): Page {
  const rows = d.rows.filter((k) => k.mine && k.client);
  return { title: 'Connect an assistant', purpose: 'An assistant such as Claude can read your leads, sales and prices and, if you allow it, add notes, To dos and messages for you. It has exactly your access, and shows you every change before making it.', blocks: [
    { t: 'kv', title: 'How to connect', rows: [['Connector address', address], ['Access', d.enabled ? 'On' : 'Switched off by an Admin']] },
    { t: 'text', text: 'Add a custom connector in the assistant with this address, sign in here when it asks, and choose read only or read and change. Payouts and holds always stay in the portal.' },
    { t: 'list', title: 'What you connected', empty: 'Nothing connected yet.', items: rows.map((k) => keyItem(k, 'Turn this off now? Anything using it stops at once.')) }] };
}
const keyItem = (k: ApiKey, confirm: string): Item => ({ key: k.id, title: k.label, lines: [`${k.client ? 'Connected assistant' : 'Key'} ending ${k.tail}`, k.last_used_at ? `Last used ${when(k.last_used_at)} (${k.calls} calls)` : 'Last used: never', k.revoked_at ? `Turned off ${when(k.revoked_at)}` : k.expires_at ? `Ends ${when(k.expires_at)}` : 'Ends when turned off'],
  badges: [badge(k.scope === 'write' ? 'read and change' : 'read only', k.scope === 'write' ? 'warm' : 'ok')],
  acts: k.revoked_at ? [] : [{ name: 'api_key_revoke', label: 'Turn off', kind: 'danger', confirm, done: 'Turned off.', values: { id: k.id } }] });

// ---- My account (0111): a phone key and the money codes are made on the website, after a fresh second step; here is what stands and how to stop it
export interface AccountData { money: boolean; money_since: string | null; enabled: boolean }
export function accountPage(a: AccountData, keys: ApiKey[]): Page {
  return { title: 'My account', purpose: 'Your sign-in for this app and your codes for sending money.', blocks: [
    { t: 'text', title: 'Phone app', text: a.enabled ? 'To sign in on another phone, make a key for it on the website: Help, My account.' : 'App sign-in is switched off by an Admin.' },
    { t: 'list', title: 'Your phones and keys', empty: 'No key yet.', items: keys.filter((k) => k.mine && !k.client).map((k) => keyItem(k, 'Turn this off now? The phone with this key is signed out, also when it is this one.')) },
    ...(a.money ? [{ t: 'text', title: 'Money codes', text: a.money_since ? `Set up ${stop(when(a.money_since))} Lost the authenticator? Another Admin clears the codes on Staff access, then you set up new ones on the website.` : 'Not set up yet. To send money from this app, set them up on the website: Help, My account, Money codes.' } as Block] : [])] };
}

// ---- Accounting
export interface LedgerTable { title: string; head: string[]; rows: string[][] }
export function accountingPage(views: Record<string, string>, view: string, d: { from?: unknown; to?: unknown; problems?: unknown; accounts?: unknown; periods?: unknown }, tables: LedgerTable[], csv: string, q: { from?: string; to?: string; account?: string }, role: string): Page {
  const accounts = Array.isArray(d.accounts) ? (d.accounts as Array<{ code: string; name: string }>) : [];
  const periods = Array.isArray(d.periods) ? (d.periods as Array<{ month: string; closed_at: string; by: string | null }>) : [];
  const asOf = view === 'tb' || view === 'bs';
  const blocks: Block[] = [{ t: 'kv', title: views[view] ?? view, rows: [[asOf ? 'As of' : 'From', shortDay(String(asOf ? d.to ?? '' : d.from ?? ''))], ...(asOf ? [] : [['To', shortDay(String(d.to ?? ''))] as [string, string]]), ...(q.account ? [['Account', q.account] as [string, string]] : [])] }];
  if (Number(d.problems) > 0) blocks.push({ t: 'note', kind: 'warn', text: `${Number(d.problems)} money events could not be posted. They are on the To do list for Finance.` });
  for (const t of tables) blocks.push({ t: 'table', title: t.title, head: t.head, rows: t.rows, empty: 'Nothing in this period.' });
  if (view === 'journal') {
    const lines = ['1', '2', '3', '4'];
    const accOpts = [{ value: '', label: 'None' }, ...accounts.map((a) => ({ value: a.code, label: `${a.code} ${a.name}` }))];
    blocks.push({ t: 'form', title: 'Write a manual entry', intro: 'For what the books do not post themselves: a GST/HST remittance, an opening balance, a device written off, a correction. Debits must equal credits. Entries are never changed; reverse one instead. Expenses are added on Money.',
      act: { name: 'ledger_entry', label: 'Post the entry', done: 'Posted.', fields: [f('posted_on', 'Date', 'date'), f('memo', 'What it is for', 'text', { required: true }), f('ref', 'Reference (optional)'),
        ...lines.flatMap((i) => [f(`account_${i}`, `Account ${i}`, 'pick', { options: accOpts, value: '' }), f(`debit_${i}`, `Debit ${i}`, 'money'), f(`credit_${i}`, `Credit ${i}`, 'money')])] } });
    blocks.push({ t: 'form', title: 'Reverse an entry', act: { name: 'ledger_entry', label: 'Reverse it', confirm: 'Post a reversing entry?', done: 'Reversed.', values: { action: 'reverse' }, fields: [f('id', 'Entry number', 'int', { required: true })] } });
    blocks.push({ t: 'form', title: 'Close a month', intro: 'A closed month takes no manual entry or expense; anything posted for it by itself lands on the first open day after. Close a month once the bank statement matches.',
      act: { name: 'ledger_period', label: 'Close the month', confirm: 'Close this month?', done: 'Closed.', fields: [f('month', 'Month (any day in it)', 'date', { required: true })] } });
    blocks.push({ t: 'list', title: 'Closed months', empty: 'No month is closed yet.', items: periods.map((p) => ({ key: String(p.month), title: monthWord(String(p.month)), lines: [`closed ${shortDay(String(p.closed_at))}${p.by ? ` by ${p.by}` : ''}`],
      acts: role === 'admin' ? [{ name: 'ledger_period', label: 'Reopen', kind: 'quiet', done: 'Reopened.', values: { action: 'reopen', month: String(p.month) } }] : [] })) });
  }
  return { title: 'Accounting', purpose: 'BuyBack keeps its own books. Every payout, fee, correction, shop sale, commission and expense is posted as a balanced entry within five minutes, once. Amounts in CAD.',
    tabs: { param: 'view', current: view, items: Object.entries(views).map(([value, label]) => ({ value, label })) }, share: [{ label: 'Download CSV', filename: `buyback-${view}-${String(d.from)}-${String(d.to)}.csv`, text: csv }],
    pdfs: [{ label: 'Download PDF', title: views[view] ?? 'Accounting', what: { kind: 'accounting', view, ...(typeof d.from === 'string' ? { from: d.from } : {}), ...(typeof d.to === 'string' ? { to: d.to } : {}), ...(q.account ? { account: q.account } : {}) } }], primary: view === 'journal' ? 'Write a manual entry' : undefined, blocks };
}

// ---- Data checks (REQ-029): sellers and sales with something missing or not matching, with the answers and the reminder
export interface CheckIssue { key: string; severity: string; message: string; fix: string }
export interface CheckRow { id: string; name?: string; code?: string; title?: string; sale_id?: string; issues: CheckIssue[]; reminded_at: string | null; no_seller?: boolean }
export function checkActs(i: CheckIssue, subjectId: string): Act[] {
  return i.severity === 'blocking' ? [] : [
    { name: 'data_check_answer', label: 'Remind me later', kind: 'quiet', done: 'Put off for now.', values: { key: i.key, subject_id: subjectId, answer: 'later' } },
    { name: 'data_check_answer', label: 'It is correct', kind: 'quiet', done: 'Marked correct.', values: { key: i.key, subject_id: subjectId, answer: 'correct' }, fields: [f('reason', 'Why it is correct', 'text', { required: true })] }];
}
const remindAct = (subject: 'seller' | 'sale', id: string): Act => ({ name: 'data_check_remind', label: 'Email the seller what to fix', done: 'Reminder sent.', values: { id, subject } });
export function dataChecksPage(d: { sellers: CheckRow[]; sales: CheckRow[] }, may: boolean): Page { // Intake reads them; Sales, Finance and Admin answer
  const items = (rows: CheckRow[], subject: 'seller' | 'sale'): Item[] => rows.flatMap((r) => [
    ...r.issues.map((i) => ({ key: `${r.id}:${i.key}`, title: `${subject === 'sale' ? `${r.code}: ${r.title}` : r.name ?? 'Seller'}: ${i.message}`, lines: [i.fix],
      to: subject === 'sale' ? `/staff/sales/${r.id}` : r.sale_id ? `/staff/sales/${r.sale_id}` : undefined,
      badges: [badge(i.severity === 'blocking' ? 'must fix' : 'check', i.severity === 'blocking' ? 'bad' : 'warm')], acts: may ? checkActs(i, r.id) : [] })),
    ...(!may || r.no_seller ? [] : [{ key: `${r.id}:remind`, title: `${subject === 'sale' ? r.code : r.name ?? 'Seller'}: remind the seller`, lines: [r.reminded_at ? `Last reminder ${stop(when(r.reminded_at))}` : 'Not reminded yet.'], acts: [remindAct(subject, r.id)] }])]);
  return { title: 'Data checks', purpose: 'Details that are missing or do not match. Must fix ones stop the payout; the others are warnings to check with the seller.', blocks: [
    { t: 'list', title: 'Sales', empty: 'Every sale under way checks out.', items: items(d.sales, 'sale') },
    { t: 'list', title: 'Sellers', empty: 'Every seller with a recent sale checks out.', items: items(d.sellers, 'seller') }] };
}

// ---- Agents (REQ-050): the person's own role's agent, and what they asked. An Admin switches agents on their own page
export function agentsPage(d: AgentOverview): Page {
  const on = d.roles.filter((r) => r.enabled).flatMap(desksOf);
  return { title: 'Agents', purpose: 'Five agents, each for one part of the work. Ask one for help, and see what it did.', ...(on.length ? { primary: 'Ask an agent' } : {}), blocks: [
    ...(on.length ? [{ t: 'form', title: 'Ask an agent', act: { name: 'agent_ask', label: 'Ask', done: AGENT_DONE.ask!, fields: [f('role', 'Agent', 'pick', { options: on.map((r) => ({ value: r.role, label: agentName(d.roles, r.role) })), value: on[0]!.role }), f('title', 'What should it do', 'text', { required: true }), f('detail', 'Details (optional)', 'long')] } } as Block]
      : [{ t: 'note', kind: 'warn', text: 'No agent is switched on. An Admin switches them on.' } as Block]),
    { t: 'kv', title: 'Agents', rows: d.roles.map((r) => [r.name ? `${r.name}, ${r.label}` : r.label, agentState(r)]) },
    { t: 'list', title: 'Your requests', empty: 'Nothing yet.', items: d.items.map((i): Item => ({ key: i.id, title: i.title, badges: [badge(STATUS_WORDS[i.status], i.status === 'done' ? 'ok' : i.status === 'handed_back' || i.status === 'failed' ? 'bad' : 'muted')],
      lines: [`${i.number}, ${SOURCE_WORDS[i.source]}, ${when(i.finished_at ?? i.created_at)}`, ...(i.outcome ? [i.outcome] : [])],
      acts: i.status === 'queued' || i.status === 'running' ? [{ name: 'agent_cancel', label: 'Cancel', kind: 'quiet', done: AGENT_DONE.cancel!, values: { id: i.id } }] : [] })) }] };
}

// ---- Invoices (0177)
const toFields = (d?: Invoice['doc']): Field[] => { const v = (x: string | null | undefined) => (x ? { value: x } : {}); return [f('to_name', 'Name', 'text', v(d?.to.name)), f('to_company', 'Company', 'text', v(d?.to.company)), f('to_email', 'Email', 'text', v(d?.to.email)), f('to_address', 'Address (optional)', 'long', v(d?.to.address)), f('due_on', 'Due date (optional)', 'date', v(d?.due_on)), f('notes', 'Note on the invoice (optional)', 'long', v(d?.notes))]; };
export function invoicesPage(d: InvoiceList, view: string, form: InvoiceForm | null): Page {
  const blocks: Block[] = [{ t: 'tiles', items: [{ k: 'Owed to us', v: cadExact(d.totals.owed_cents) }, { k: 'Late', v: cadExact(d.totals.late_cents), warn: d.totals.late > 0 }, { k: 'Drafts', v: String(d.totals.drafts) }, { k: 'Received, 30 days', v: cadExact(d.totals.paid_30d_cents) }] }];
  if (form) blocks.push({ t: 'form', title: 'New invoice', intro: 'Save who it is for, then open it to add the lines and send it.', act: { name: 'invoice_save', label: 'New invoice', kind: 'primary', done: 'Saved as a draft. Open it below.',
    fields: [f('party', 'A lead or a partner (optional)', 'pick', { options: [{ value: '', label: 'Somebody else' }, ...form.people.map((p) => ({ value: p.id, label: personLabel(p) }))] }), ...toFields()] } });
  blocks.push({ t: 'list', title: LIST_VIEWS.find(([v]) => v === view)?.[1] ?? 'All', empty: view === 'late' ? 'Nothing is late.' : 'No invoices here yet.', items: d.rows.map((i) => ({ key: i.id, title: `${i.number}: ${i.who}`, to: `/staff/invoices/${i.id}`,
    lines: [...(i.person ? [i.person] : []), `Total: ${cadExact(i.total_cents)}`, ...(i.owed_cents ? [`Still owed: ${cadExact(i.owed_cents)}`] : []), ...(i.due_on ? [`Due: ${shortDay(i.due_on)}`] : [])], badges: [i.late ? badge('late', 'bad') : badge(STATES[i.state], TONE[i.state]), ...(i.changing ? [badge('change not sent', 'warm')] : [])] })) });
  return { title: 'Invoices', purpose: d.may_write ? 'Write, send and collect. An invoice is never deleted.' : 'Invoices of your own leads. Finance writes them.', tabs: { param: 'view', current: view, items: LIST_VIEWS.map(([value, label]) => ({ value, label })) }, ...(form ? { primary: 'New invoice' } : {}), blocks };
}
export function invoicePage(i: Invoice, form: InvoiceForm | null, origin: string): Page {
  const d = i.doc, w = i.draft, sent = i.versions.length > 0, show = w ?? d, id = i.id, edit = i.may_write && i.status !== 'void' && !!form, b: Block[] = [];
  if (w && sent) b.push({ t: 'note', kind: 'warn', text: `Version ${w.version} waits to be sent. They still have version ${d.version}, ${cadExact(d.total_cents)}.` });
  if (w?.hst_cents && form && !form.hst_ready) b.push({ t: 'note', kind: 'bad', text: 'It charges HST, and our GST/HST number is not in Settings yet. An Admin adds it, or take HST off the lines.' });
  b.push({ t: 'kv', rows: kv([['For', [show.to.company, show.to.name].filter(Boolean).join(', ')], ['Email', show.to.email], ['State', d.late ? 'late' : STATES[d.state]], ['Date', shortDay(d.issued_on)], ['Due', shortDay(show.due_on)], ['Before tax', show.hst_cents ? cadExact(show.subtotal_cents) : null], [taxLabel(show.hst_bps), show.hst_cents ? cadExact(show.hst_cents) : null],
    ['Total', cadExact(show.total_cents)], ['Paid', d.paid_cents ? cadExact(d.paid_cents) : null], ['Still owed', i.status === 'sent' ? cadExact(d.owed_cents) : null], ['Note', show.notes], ['Lead', i.lead?.name], ['Partner', i.partner], ['Shop devices', i.shop.join(', ')], ['Emailed', i.mailed_at ? `${when(i.mailed_at)} to ${i.sent_to}` : null],
    ['Reminders', i.reminders ? `${i.reminders}, last ${shortDay(i.reminded_on)}` : null], ['Void', i.void_reason]]) });
  b.push({ t: 'list', title: 'Lines', empty: 'No lines yet.', items: show.lines.map((l, n) => ({ key: `l${n + 1}`, title: l.description, lines: [`${l.quantity} x ${cadExact(l.unit_cents)}: ${cadExact(l.amount_cents)}`, l.hst ? 'HST added' : 'No HST'],
    acts: edit ? [{ name: 'invoice_line_set', label: 'Take it off', kind: 'quiet', done: 'Taken off.', values: { id, drop: String(n + 1) }, ...(sent && !w ? { confirm: 'This starts a new version. Nothing is sent yet.' } : {}) }] : [] })) });
  if (edit && form) {
    b.push({ t: 'form', title: 'Add a line', act: { name: 'invoice_line_set', label: 'Add a line', done: 'Added.', values: { id }, fields: [...(form.items.length ? [f('item_id', 'A device sold in the shop (optional)', 'pick', { options: [{ value: '', label: 'No device' }, ...form.items.map((x) => ({ value: x.id, label: `${x.number}: ${x.title}, ${cadExact(x.price_cents)}` }))], hint: 'It brings its name and price.' })] : []),
      f('description', 'For'), f('quantity', 'Quantity', 'money', { value: '1' }), f('unit_cents', 'Price each, before tax', 'money'), f('hst', 'HST', 'pick', { value: String(form.hst_on), options: [{ value: 'true', label: 'Add HST' }, { value: 'false', label: 'No HST' }] })] } });
    b.push({ t: 'form', title: 'Who it is for', act: { name: 'invoice_save', label: 'Change who, when or the note', kind: 'quiet', done: 'Saved.', values: { id }, fields: toFields(show) } });
    if (w) b.push({ t: 'form', title: sent ? `Send version ${w.version}` : 'Send it', intro: `${cadExact(w.total_cents)}${w.to.email ? ` to ${w.to.email}` : ''}`, act: { name: 'invoice_send', label: 'Send the invoice', kind: 'primary', done: 'Sent.', confirm: `Send this invoice of ${cadExact(w.total_cents)}?`, values: { id }, fields: [f('by', 'How', 'pick', { value: 'email', options: [{ value: 'email', label: 'By email' }, { value: 'hand', label: 'I hand it over myself' }] })] } });
    if (w && sent) b.push({ t: 'form', title: 'Drop the change', act: { name: 'invoice_change_drop', label: 'Drop the change', kind: 'quiet', done: 'Dropped.', confirm: 'Drop this change? The sent version stays.', values: { id } } });
    if (i.status === 'sent' && d.owed_cents > 0) b.push({ t: 'form', title: 'Record a payment', intro: `${cadExact(d.owed_cents)} owed.`, act: { name: 'invoice_pay', label: 'Record a payment', kind: 'primary', done: 'Recorded.', values: { id }, fields: [f('amount_cents', 'Amount that arrived', 'money', { required: true }),
      f('method', 'How', 'pick', { value: 'etransfer', options: opts(METHODS).filter((o) => o.value !== 'cash' || i.cash) }), f('received_on', 'Day it arrived', 'date', { value: i.today }), f('reference', 'Bank reference (optional)')] } });
  }
  if (i.payments.length) b.push({ t: 'list', title: 'Payments', empty: '', items: i.payments.map((p) => ({ key: p.id, title: `${cadExact(p.amount_cents)}, ${METHODS[p.method]}`, lines: [shortDay(p.received_on), ...(p.reference ? [`Reference: ${p.reference}`] : []), ...(p.by ? [`Recorded by: ${p.by}`] : []), ...(p.undone_at ? [`Undone ${stop(when(p.undone_at))} ${p.undone_why ?? ''}`] : [])], badges: p.undone_at ? [badge('undone', 'muted')] : [],
    acts: edit && !p.undone_at ? [{ name: 'invoice_pay_undo', label: 'Undo this payment', kind: 'danger', done: 'Undone.', values: { id, payment: p.id }, fields: [f('why', 'Why', 'text', { required: true })] }] : [] })) });
  if (edit && i.status === 'sent') b.push({ t: 'form', title: 'Email it again', act: { name: 'invoice_resend', label: 'Email it again', kind: 'quiet', done: 'Sent again.', values: { id }, fields: [f('to', 'Email', 'text', { required: true, ...(i.sent_to ?? d.to.email ? { value: (i.sent_to ?? d.to.email)! } : {}) })] } });
  if (edit && !d.paid_cents) b.push({ t: 'form', title: 'Void it', act: { name: 'invoice_void', label: 'Void this invoice', kind: 'danger', done: 'Void.', confirm: 'Void it? This cannot be taken back.', values: { id }, fields: [f('why', 'Why', 'text', { required: true })] } });
  b.push({ t: 'list', title: 'History', empty: '', items: i.history.map((h, n) => ({ key: `h${n}`, title: h.what, lines: [`${when(h.at)}, ${h.who}`] })) });
  return { title: sent ? `Invoice ${d.number}` : 'Invoice, draft', ...(i.link ? { share: [{ label: 'Share the private link', filename: `${d.number}.txt`, text: origin + i.link }] } : {}),
    pdfs: [{ label: 'Open the PDF', title: sent ? `Invoice ${d.number}` : 'Invoice, draft', what: { kind: 'invoice', id } }, ...(w && sent ? [{ label: 'PDF of the change', title: 'New version', what: { kind: 'invoice', id, version: 'draft' } }] : [])], blocks: b };
}
