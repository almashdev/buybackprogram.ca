import Link from 'next/link';
import { stop } from '@almash/kit/time';
import { notFound, redirect } from 'next/navigation';
import { KINDS, monthLabel, outcome, stateOf, sums, type StaffStatement } from '@/features/partner-statements/doc';
import { CorrectionFields } from '@/features/partner-statements/Correction';
import { ActForm, Live } from '@/features/portal/Act';
import { Badge, Card, Head, Kv, Table, when } from '@/features/portal/ui';
import { cadExact } from '@/lib/cad';
import { shortDay } from '@/lib/dates';
import { ask, requireStaff } from '@/server/staff';

// One partner statement: every line with the sale it came from, then the check and the approval by two people.
export default async function PartnerStatementOne({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireStaff('/staff/partner-statements');
  if (me.role !== 'admin' && me.role !== 'finance') redirect('/staff');
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const s = await ask<StaffStatement | null>('staff_read', 'partner_statement_get', { id });
  if (!s) notFound();
  const x = stateOf(s), admin = me.role === 'admin', own = s.checked_id === s.me ? 'You checked this statement, so another Admin approves it.' : s.my_correction ? 'You made a correction on it, so another Admin approves it.' : null;
  return (
    <>
      <Live topics={['payouts']} />
      <Head title={`${s.partner}, ${monthLabel(s.month)}`} purpose={outcome(s)}><Badge tone={x.tone}>{x.text}</Badge><a className="pb" href={`/staff/partner-statements/${id}/pdf`} target="_blank" rel="noopener">PDF</a></Head>
      <div className="pgrid">
        <div>
          {s.status === 'draft' ? <Card title="Check it" warn><p className="pm" style={{ marginBottom: '.6rem' }}>Read every line. The lines stay as they are once you press the button, and an Admin is asked to approve.</p>
            <ActForm call="staff_do" name="partner_statement_check" hidden={{ id, 'n:net_cents': String(s.net_cents) }} label={`Checked: ${cadExact(s.net_cents)} is right`} variant="primary" inline done="Checked. An Admin approves it now." /></Card> : null}
          {s.status === 'checked' ? <Card title="Approve it" warn><p className="pm" style={{ marginBottom: '.6rem' }}>Checked by {s.checked_by}, {stop(when(s.checked_at))} {!admin ? 'It waits for an Admin.' : own ?? 'The partner gets it by email when you approve. The money goes out with the next payout run.'}</p>
            <div className="pf__end">{admin && !own ? <ActForm call="admin_do" name="partner_statement_approve" hidden={{ id }} label="Approve it" variant="primary" inline confirm={`Approve this statement? ${s.partner} gets it by email.`} done="Approved. The partner has it." /> : null}
              <ActForm call="staff_do" name="partner_statement_reopen" hidden={{ id }} label="Back to draft" inline done="It is a draft again." /></div></Card> : null}
          <Card title="Lines"><Table caption="Statement lines" list={{ tools: false }} rows={s.lines} rowKey={(l) => l.earning ?? l.correction ?? l.label} empty="Nothing on it yet." cols={[
            { head: 'For', cell: (l) => { const sale = l.earning ? s.sales[l.earning] : null; return <>{l.label}{sale ? <> <Link className="pm underline" href={`/staff/sales/${sale.id}`}>{sale.code}</Link></> : null}{l.why ? <><br /><span className="pf__err">{l.why}</span></> : null}</>; } },
            { head: 'What', cell: (l) => KINDS[l.kind] }, { head: 'Date', cell: (l) => shortDay(l.on) }, { head: 'Amount', num: true, cell: (l) => (l.kind === 'waiting' ? <span className="pm">{cadExact(l.cents)}</span> : cadExact(l.cents)) },
            { head: '', cell: (l) => s.status === 'draft' && l.correction ? <ActForm call="staff_do" name="partner_correction_drop" hidden={{ id: l.correction }} label="Take it off" inline confirm="Take this correction off?" done="Taken off." /> : null }]} />
            <div style={{ marginTop: '.75rem' }}><Kv rows={sums(s)} /></div></Card>
          {s.status === 'draft' ? <Card title="Add a correction"><p className="pm" style={{ marginBottom: '.5rem' }}>It is its own line. The partner reads the reason.</p>
            <ActForm call="staff_do" name="partner_correction_add" hidden={{ partner_id: s.partner_id }} label="Add the correction" done="Added."><CorrectionFields /></ActForm></Card> : null}
        </div>
        <div>
          <Card title="About it"><Kv rows={[['Pays', cadExact(s.pay_cents)], ['Carried over', s.carried_out_cents ? cadExact(s.carried_out_cents) : null], ['Smallest payment', s.min_cents ? cadExact(s.min_cents) : null], ['Checked', s.checked_by ? `${s.checked_by}, ${when(s.checked_at)}` : null], ['Approved', s.approved_by ? `${s.approved_by}, ${when(s.approved_at)}` : null],
            ['Paid', s.paid_at ? `${when(s.paid_at)}, reference ${s.paid_ref ?? ''}${s.paid_by ? `, by ${s.paid_by}` : ''}` : null], ['Void', s.void_reason ? `${when(s.voided_at)}: ${s.void_reason}` : null], ['Email', s.email ?? 'None: add it on Growth, or it cannot be paid'], ['Their page', <a key="l" className="underline" href={s.link} target="_blank" rel="noopener">Open</a>]]} />
            {admin && s.status === 'approved' && !s.paid_at ? <details style={{ marginTop: '.75rem' }}><summary className="pm">Void it</summary><ActForm call="admin_do" name="partner_statement_void" hidden={{ id }} label="Void this statement" variant="danger" confirm="Void it? A new draft for the month takes its place." done="Void. A new draft is ready."><label className="pl" htmlFor="pv-r">Why</label><input id="pv-r" name="reason" className="pi" required minLength={5} maxLength={300} /></ActForm></details> : null}</Card>
          {s.others.length ? <Card title="Other months"><ul className="plist">{s.others.map((o) => <li key={o.id}><Link href={`/staff/partner-statements/${o.id}`}>{monthLabel(o.month)}</Link> <span className="pm">{stateOf(o).text}, {cadExact(o.pay_cents)}</span></li>)}</ul></Card> : null}
        </div>
      </div>
    </>
  );
}
