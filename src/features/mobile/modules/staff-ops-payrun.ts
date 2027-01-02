// Partner statements and the payout run in the phone app (0183): the same words and the same rules for who sees which action as the
// website's pages (features/partner-statements, features/payout-run). Pure: unit tested.
import { cadExact } from '../../../lib/cad.ts';
import { shortDay, shortWhen } from '../../../lib/dates.ts';
import { KINDS, LIST_VIEWS, WAYS, monthLabel, outcome, stateOf, sums, type List, type StaffStatement } from '../../partner-statements/doc.ts';
import { KIND, STATES, mayApprove, mayLeaveOut, mayPutBack, mayTick, now, payTo, promise, rhythm, rowState, sumOf, title, type View } from '../../payout-run/run.ts';
import type { Act, Block, Field, Page, Tone } from './staff-ops-model.ts';

const TONE: Record<'muted' | 'warm' | 'ok', Tone> = { muted: 'quiet', warm: 'warn', ok: 'ok' };
const why = (label = 'Why'): Field => ({ key: 'reason', label, kind: 'text', required: true });
const correction = (values: Act['values'], partners: Field[] = []): Block => ({ t: 'form', title: 'Add a correction', intro: 'It is its own line. The partner reads the reason.', act: { name: 'partner_correction_add', label: 'Add the correction', done: 'Added.', values,
  fields: [...partners, { key: 'way', label: 'What to do', kind: 'pick', value: 'off', options: WAYS.map(([value, label]) => ({ value, label })) }, { key: 'cents', label: 'Amount, $', kind: 'money', required: true }, why('What it corrects')] } });

export function statementsPage(d: List, view: string): Page {
  const blocks: Block[] = [{ t: 'tiles', items: [{ k: 'To check', v: String(d.totals.draft), warn: d.totals.draft > 0 }, { k: 'To approve', v: String(d.totals.checked), warn: d.totals.checked > 0 }, { k: 'To pay', v: cadExact(d.totals.to_pay_cents) }] },
    { t: 'list', title: LIST_VIEWS.find(([v]) => v === view)?.[1] ?? '', empty: view === 'open' ? 'Nothing to check or approve.' : view === 'pay' ? 'No approved statement waits to be paid.' : 'No statements here yet.',
      items: d.rows.map((s) => { const x = stateOf(s); return { key: s.id, title: `${s.partner}, ${monthLabel(s.month)}`, to: `/staff/partner-statements/${s.id}`, badges: [{ text: x.text, tone: TONE[x.tone] }], lines: [`Earned ${cadExact(s.earned_cents)}`, outcome(s)] }; }) },
    { t: 'form', title: 'Draft what is missing', act: { name: 'partner_statement_draft', label: 'Draft what is missing', kind: 'quiet', done: 'Done.' } }];
  if (d.partners.length) blocks.push(correction({}, [{ key: 'partner_id', label: 'Partner', kind: 'pick', required: true, options: d.partners.map((p) => ({ value: p.id, label: p.name })) }]));
  return { title: 'Partner statements', purpose: `Drafted on day ${d.day} of each month. Under ${cadExact(d.min_cents)} is carried over.`, tabs: { param: 'view', current: view, items: LIST_VIEWS.map(([value, label]) => ({ value, label })) }, blocks };
}

export function statementPage(s: StaffStatement, role: string, origin: string): Page {
  const values = { id: s.id }, admin = role === 'admin', own = s.checked_id === s.me ? 'You checked this statement, so another Admin approves it.' : s.my_correction ? 'You made a correction on it, so another Admin approves it.' : null, b: Block[] = [];
  if (s.status === 'draft') b.push({ t: 'form', title: 'Check it', intro: 'Read every line first. An Admin is asked to approve.', act: { name: 'partner_statement_check', label: `Checked: ${cadExact(s.net_cents)} is right`, kind: 'primary', done: 'Checked. An Admin approves it now.', values: { ...values, net_cents: s.net_cents } } });
  if (s.status === 'checked') {
    if (admin && !own) b.push({ t: 'form', title: 'Approve it', intro: `Checked by ${s.checked_by}. The partner gets it by email when you approve.`, act: { name: 'partner_statement_approve', label: 'Approve it', kind: 'primary', admin: true, confirm: `Approve this statement? ${s.partner} gets it by email.`, done: 'Approved. The partner has it.', values } });
    else b.push({ t: 'note', kind: 'ok', text: own && admin ? own : `Checked by ${s.checked_by}. It waits for an Admin.` });
    b.push({ t: 'form', title: 'Something is wrong', act: { name: 'partner_statement_reopen', label: 'Back to draft', kind: 'quiet', done: 'It is a draft again.', values } });
  }
  b.push({ t: 'list', title: 'Lines', empty: 'Nothing on it yet.', items: s.lines.map((l, i) => ({ key: String(i), title: l.label, ...(l.earning && s.sales[l.earning] ? { to: `/staff/sales/${s.sales[l.earning]!.id}` } : {}), lines: [`${KINDS[l.kind]}, ${shortDay(l.on)}`, cadExact(l.cents), ...(l.why ? [l.why] : [])],
    acts: s.status === 'draft' && l.correction ? [{ name: 'partner_correction_drop', label: 'Take it off', kind: 'danger' as const, confirm: 'Take this correction off?', done: 'Taken off.', values: { id: l.correction } }] : [] })) });
  b.push({ t: 'kv', title: 'Sums', rows: sums(s) });
  if (s.status === 'draft') b.push(correction({ partner_id: s.partner_id }));
  const rows: Array<[string, string | null]> = [['Checked', s.checked_by ? `${s.checked_by}, ${shortWhen(s.checked_at)}` : null], ['Approved', s.approved_by ? `${s.approved_by}, ${shortWhen(s.approved_at)}` : null], ['Void', s.void_reason], ['Email', s.email ?? 'None: add it on Growth, or it cannot be paid']];
  b.push({ t: 'kv', title: 'About it', rows: rows.filter((r): r is [string, string] => Boolean(r[1])) });
  if (admin && s.status === 'approved' && !s.paid_at) b.push({ t: 'form', title: 'Void it', act: { name: 'partner_statement_void', label: 'Void this statement', kind: 'danger', admin: true, confirm: 'Void it? A new draft for the month takes its place.', done: 'Void. A new draft is ready.', values, fields: [why()] } });
  if (s.others.length) b.push({ t: 'list', title: 'Other months', empty: '', items: s.others.map((o) => ({ key: o.id, title: monthLabel(o.month), to: `/staff/partner-statements/${o.id}`, lines: [`${stateOf(o).text}, ${cadExact(o.pay_cents)}`] })) });
  return { title: `${s.partner}, ${monthLabel(s.month)}`, purpose: outcome(s), pdfs: [{ label: 'Open the PDF', title: `Statement, ${monthLabel(s.month)}`, what: { kind: 'partner_statement', id: s.id } }], share: [{ label: 'Share the partner\'s page', filename: 'partner-page.txt', text: origin + s.link }], blocks: b };
}

export function payoutRunPage(v: View): Page {
  const u = v.run, b: Block[] = [];
  if (!u) {
    b.push({ t: 'text', title: 'No run waits now', text: v.due.count ? `Due now: ${v.due.count}, ${cadExact(v.due.cents)} in all.` : 'Nothing is due right now.' });
    if (v.due.count) b.push({ t: 'form', title: 'Start a run', act: { name: 'payout_run_start', label: 'Start a run now', kind: 'primary', done: 'Collected.' } });
  } else {
    const values = { id: u.id };
    b.push({ t: 'tiles', items: [{ k: u.status === 'approved' ? 'Still to pay' : 'In the run', v: `${u.in_count}\n${cadExact(u.in_cents)}`, warn: u.status === 'approved' && u.in_count > 0 }, { k: 'Paid', v: `${u.paid_count}\n${cadExact(u.paid_cents)}` }] });
    b.push({ t: 'text', title: `${title(u)}: ${STATES[u.status].text}`, text: now(v, u) });
    if (mayApprove(v, u)) b.push({ t: 'form', title: 'Approve the run', intro: sumOf(u), act: { name: 'payout_run_approve', label: `Approve ${cadExact(u.in_cents)}`, kind: 'primary', money: true, confirm: `Approve this run of ${cadExact(u.in_cents)}?${v.awx_on ? ' Sellers with a verified bank account are paid through Airwallex.' : ''}`, done: 'Approved.', values: { ...values, cents: u.in_cents } } });
    b.push({ t: 'list', title: 'Payments', empty: 'Nothing is in this run.', items: u.rows.map((r) => { const state = rowState(r, mayApprove(v, u)), acts: Act[] = [
      ...(mayTick(u, r) ? [{ name: 'payout_run_pay', label: 'Paid', kind: 'primary' as const, money: true as const, confirm: `Did you send ${cadExact(r.cents)} to ${r.who}?`, done: 'Paid and recorded.', values: { id: r.id }, fields: [{ key: 'reference', label: 'Payment reference', kind: 'text' as const, required: true }] }] : []),
      ...(mayLeaveOut(u, r) ? [{ name: 'payout_run_out', label: 'Leave it out', kind: 'quiet' as const, done: 'Left out.', values: { id: r.id }, fields: [why()] }] : []), ...(mayPutBack(u, r) ? [{ name: 'payout_run_back', label: 'Put it back', kind: 'quiet' as const, done: 'It is in the run again.', values: { id: r.id } }] : [])];
      return { key: r.id, title: `${r.who}: ${cadExact(r.cents)}`, to: r.url, badges: [{ text: KIND[r.kind], tone: 'quiet' as Tone }, ...(r.state === 'paid' ? [{ text: 'paid', tone: 'ok' as Tone }] : r.state === 'dropped' ? [{ text: 'dropped out', tone: 'bad' as Tone }] : r.state === 'out' ? [{ text: 'left out', tone: 'quiet' as Tone }] : r.blockers.length ? [{ text: 'waits', tone: 'bad' as Tone }] : [])],
        lines: [payTo(r), ...r.reasons, ...(state ? [state] : [])].filter(Boolean), acts }; }) });
    if (u.status === 'open') b.push({ t: 'form', title: 'Send it on for approval', intro: sumOf(u), act: { name: 'payout_run_prepare', label: `Checked: send on ${cadExact(u.in_cents)}`, kind: 'primary', confirm: 'Is every row right? An Admin approves the run next.', done: 'Sent on for approval.', values } },
      { t: 'form', title: 'Collect again', ...(u.more ? { intro: `${u.more} new since it was collected.` } : {}), act: { name: 'payout_run_start', label: 'Collect again', kind: 'quiet', done: 'Collected.' } });
    if (u.status === 'prepared') b.push({ t: 'form', title: 'Something is wrong', act: { name: 'payout_run_reopen', label: 'Send it back', kind: 'quiet', done: 'It is open again.', values, fields: [{ key: 'reason', label: 'What to change (optional)', kind: 'text' }] } });
    const rows: Array<[string, string | null]> = [['Collected', `${shortWhen(u.made_at)}${u.made_by ? ` by ${u.made_by}` : ''}`], ['Prepared', u.prepared_by ? `${u.prepared_by}, ${shortWhen(u.prepared_at)}` : null], ['Approved', u.approved_by ? `${u.approved_by}, ${shortWhen(u.approved_at)}` : null], ['Done', u.done_at ? shortWhen(u.done_at) : null]];
    b.push({ t: 'kv', title: 'Who and when', rows: rows.filter((r): r is [string, string] => Boolean(r[1])) });
    if (u.status !== 'done') b.push({ t: 'form', title: 'End this run', intro: 'What is not paid comes again with the next run.', act: { name: 'payout_run_close', label: 'End this run', kind: 'danger', confirm: 'End it? What is not paid comes again with the next run.', done: 'Ended.', values, fields: [why()] } });
  }
  b.push({ t: 'text', text: promise(v) });
  if (v.past.length) b.push({ t: 'list', title: 'Runs before', empty: '', items: v.past.map((r) => ({ key: r.id, title: title(r), to: `/staff/payout-run?run=${r.id}`, lines: [`${r.paid_count} paid, ${cadExact(r.paid_cents)}`, ...(r.left_out ? [`${r.left_out} left out`] : []), ...(r.approved_by ? [`Approved by ${r.approved_by}`] : [])] })) });
  return { title: 'Payout run', purpose: rhythm(v), blocks: b };
}
