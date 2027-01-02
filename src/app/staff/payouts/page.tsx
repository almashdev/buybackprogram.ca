import { shortDay } from '@/lib/dates';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ActForm } from '@/features/portal/Act';
import { Badge, Card, Head, Table, Tabs, Tiles, when } from '@/features/portal/ui';
import { cadExact, exact } from '@/lib/cad';
import { ask, requireStaff } from '@/server/staff';

interface P { id: string; sale_id: string; sale_code: string; title: string; kind: string; amount_cents: number; method: string | null; status: string; needs_approval: boolean; due_at: string; prepared_by: string | null; prepared_name: string | null; approved_name: string | null;
  sent_at: string | null; reference: string | null; fail_reason: string | null; note: string | null; seller_name: string | null; detail: string | null; blockers: string[]; late: boolean
  bank_ready: boolean; awx: { queued: boolean; status: string | null; transfer_id: string | null; request_id: string | null; error: string | null; claimed: boolean } | null }
interface Banks { on: boolean; banks: Array<{ id: string; seller_id: string; seller_name: string; holder: string; institution_no: string; transit_no: string; last4: string; verified: boolean; verified_name: string | null; created_at: string; phone: string | null }> }
interface D { limit_cents: number; me: string; awx_on: boolean; rows: P[]; totals: { due_cents: number; due_count: number; to_approve: number; sent_today_cents: number; sent_30d_cents: number }; days: Array<{ day: string; ledger_cents: number; count: number; bank_cents: number | null; matched: boolean | null; note: string | null }> }
interface PartnerOwed { id: string; name: string; owed_cents: number; pay_cents: number; held_cents: number; why: string | null }
const VIEWS = [['open', 'To pay'], ['late', 'Late'], ['approve', 'To approve'], ['sent', 'Sent'], ['days', 'Days and reconciliation'], ['banks', 'Bank accounts']] as const;
// Airwallex states in plain words (direct deposit, migration 0077)
// how the seller is paid, in words; a bank account already says what it is
const WAYS: Record<string, string> = { etransfer: 'Interac e-Transfer', cash: 'Cash', cheque: 'Cheque', bank: 'Bank transfer', store_credit: 'Store credit' };
const payTo = (m: string | null | undefined, d: string | null | undefined): string => (m === 'bank' && d ? d : [m ? WAYS[m] ?? m.replace(/_/g, ' ') : '', d].filter(Boolean).join(': '));
const AWX = (a: NonNullable<P['awx']>): string => a.queued ? (a.transfer_id ? `Airwallex is sending it (${(a.status ?? 'made').toLowerCase()})` : a.error ? `Airwallex: ${a.error}` : 'On Airwallex: sends within minutes') : a.error ?? ''
// The payout ledger. Finance prepares and sends; above the Finance limit an Admin who did not prepare it approves first.
export default async function Payouts({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const me = await requireStaff('/staff/payouts');
  if (me.role !== 'admin' && me.role !== 'finance') redirect('/staff');
  const asked = (await searchParams).view;
  const view = VIEWS.some(([v]) => v === asked) ? asked! : 'open';
  const [partners, d, b] = await Promise.all([view === 'open' ? ask<PartnerOwed[]>('staff_read', 'payout_partners') : [], ask<D>('staff_read', 'payouts_list', { view: view === 'days' || view === 'banks' ? 'sent' : view }), view === 'banks' ? ask<Banks>('staff_read', 'payout_banks') : null]);
  return (
    <>
      <Head title="Payouts" purpose={`Finance sends up to ${exact(d.limit_cents)} alone. Above that, an Admin who did not prepare it approves first.`}><Link className="pb" href="/staff/payout-run">Payout run</Link><form action="/staff/payouts/export" method="get"><button className="pb">Download the ledger (CSV)</button></form></Head>
      <Tiles items={[{ k: 'To pay', v: <>{d.totals.due_count} <small>{exact(d.totals.due_cents)}</small></>, warn: d.totals.due_count > 0 }, { k: 'To approve', v: d.totals.to_approve, warn: d.totals.to_approve > 0, href: '/staff/payouts?view=approve' }, { k: 'Sent today', v: exact(d.totals.sent_today_cents) }, { k: 'Sent in 30 days', v: exact(d.totals.sent_30d_cents) }]} />
      <Tabs current={`/staff/payouts?view=${view}`} items={VIEWS.map(([v, l]) => [`/staff/payouts?view=${v}`, l] as [string, string])} />
      {view === 'banks' && b ? <>
        <Card title="Direct deposit through Airwallex">
          <p className="pm">Airwallex payouts are <b>{b.on ? 'on' : 'off'}</b>.{b.on ? ' Sellers can choose direct deposit, and a payout to a verified account can be sent through Airwallex.' : ' Direct deposit is not offered and every payout is sent by hand.'}</p>
          {me.role === 'admin' && <ActForm call="admin_do" name="payout_switch" hidden={{ on: b.on ? 'false' : 'true' }} label={b.on ? 'Turn Airwallex payouts off' : 'Turn Airwallex payouts on'} inline done="Saved." />}
        </Card>
        <Card title="Bank accounts"><Table caption="Seller bank accounts" rows={b.banks} empty="No seller has given a bank account yet." cols={[
          { head: 'Seller', cell: (x) => (me.role === 'admin' ? <Link href={`/admin/sellers/${x.seller_id}`}>{x.seller_name}</Link> : x.seller_name) }, { head: 'Account', cell: (x) => `${x.holder}: institution ${x.institution_no}, transit ${x.transit_no}, ending ${x.last4}` },
          { head: 'Added', cell: (x) => when(x.created_at) },
          { head: 'State', cell: (x) => x.verified ? <Badge tone="ok">verified{x.verified_name ? ` by ${x.verified_name}` : ''}</Badge> : <Badge tone="warm">to verify</Badge> },
          { head: 'Do', cell: (x) => !x.verified && me.role === 'admin' ? <ActForm call="admin_do" name="payout_bank_verify" hidden={{ id: x.id }} label="Verified with the seller" inline confirm="Did you call the seller and read back the institution, transit and last four digits?" done="Verified." /> : null }]} />
          <p className="pm" style={{ marginTop: '.5rem' }}>Call the seller on the number in their account, read back the numbers, then verify. Airwallex never pays an account nobody verified.</p></Card></>
      : view === 'days' ? <>
        <Card title="Days"><Table caption="Payout days" rowKey={(x) => x.day} rows={d.days} empty="No payouts sent in the last 45 days." cols={[{ head: 'Day', cell: (x) => shortDay(x.day) }, { head: 'Payouts', num: true, cell: (x) => x.count }, { head: 'Ledger total', num: true, cell: (x) => exact(x.ledger_cents) }, { head: 'Bank total', num: true, cell: (x) => x.bank_cents === null ? '' : exact(x.bank_cents) },
          { head: 'State', cell: (x) => x.matched === null ? <Badge tone="warm">not reconciled</Badge> : x.matched ? <Badge tone="ok">matches</Badge> : <Badge tone="bad">does not match</Badge> },
          { head: 'Reconcile', cell: (x) => <ActForm call="staff_do" name="payout_day_reconcile" hidden={{ day: x.day }} label="Save" inline done="Saved."><label className="sr-only" htmlFor={`b-${x.day}`}>Bank total in dollars</label><input id={`b-${x.day}`} name="$:bank_cents" className="pi" inputMode="decimal" style={{ width: '7rem' }} placeholder="Bank total" /></ActForm> }]} /></Card></>
        : <Card title={VIEWS.find(([v]) => v === view)![1]}>
          <Table caption="Payouts" rows={d.rows} empty={view === 'open' ? 'Nothing to pay right now.' : view === 'late' ? 'Every payout is inside the promised time.' : 'Nothing here.'} cols={[
            { head: 'Sale', cell: (y) => <><Link href={`/staff/sales/${y.sale_id}`}>{y.sale_code}</Link>{y.kind === 'correction' ? <> <Badge>correction</Badge></> : null}{y.late ? <> <Badge tone="bad">late</Badge></> : null}</> },
            { head: 'Seller', cell: (y) => y.seller_name ?? '' }, { head: 'Amount', num: true, cell: (y) => exact(y.amount_cents) }, { head: 'Pay to', cell: (y) => payTo(y.method, y.detail) },
            { head: 'State', cell: (y) => y.awx && y.status !== 'sent' ? <>{AWX(y.awx)}</> : y.status === 'sent' ? `Sent ${when(y.sent_at)}, ref ${y.reference}` : y.blockers.length ? <span className="pf__err">{y.blockers.join('. ')}</span> : y.status === 'failed' ? `Failed: ${y.fail_reason}` : y.status === 'ready' && y.needs_approval ? `Prepared by ${y.prepared_name}, waiting for an Admin` : y.status === 'approved' ? `Approved by ${y.approved_name}` : y.status },
            { head: 'Do', cell: (y) => y.status === 'sent' ? <ActForm call="staff_do" name="payout_fail" hidden={{ id: y.id }} label="It came back" inline confirm="Mark this payout as failed? The seller is asked to check their payout details."><label className="sr-only" htmlFor={`fr-${y.id}`}>Reason</label><input id={`fr-${y.id}`} name="reason" className="pi" placeholder="Reason" style={{ width: '9rem' }} /></ActForm>
              : y.blockers.length && !y.awx?.queued ? null
              : y.status === 'due' || y.status === 'failed' ? <ActForm call="staff_do" name="payout_prepare" hidden={{ id: y.id }} label="Checked: ready to send" inline done="Ready." />
              : y.status === 'ready' && y.needs_approval ? (me.role === 'admin' && y.prepared_by !== d.me ? <ActForm call="staff_do" name="payout_approve" hidden={{ id: y.id }} label="Approve" variant="primary" inline done="Approved." /> : <span className="pm">Needs an Admin who did not prepare it</span>)
              : y.awx?.queued ? (me.role === 'admin' && (!y.awx.transfer_id || y.awx.status?.startsWith('APPROVAL_')) ? <ActForm call="admin_do" name="payout_awx_release" hidden={{ id: y.id }} label="Take it off Airwallex" inline done="Taken off.">{y.awx.claimed ? <label className="pm"><input type="checkbox" name="b:checked" /> {y.awx.transfer_id ? <>Transfer {y.awx.transfer_id} is cancelled in Airwallex</> : <>No transfer with request {y.awx.request_id} in Airwallex</>}</label> : null}</ActForm> : null)
              : <>{d.awx_on && y.bank_ready && y.amount_cents > 0 ? <ActForm call="staff_do" name="payout_awx_queue" hidden={{ id: y.id }} label="Send through Airwallex" variant="primary" inline confirm="Send this payout to the seller's verified bank account through Airwallex?" done="On Airwallex. It is recorded as sent when Airwallex pays it." /> : null}
                <ActForm call="staff_do" name="payout_send" hidden={{ id: y.id }} label="Mark as sent" variant={d.awx_on && y.bank_ready ? 'ghost' : 'primary'} inline done="Sent. The seller has been told."><label className="sr-only" htmlFor={`ref-${y.id}`}>Bank reference</label><input id={`ref-${y.id}`} name="reference" className="pi" placeholder="Bank reference" style={{ width: '10rem' }} /></ActForm></> }]} />
          <p className="pm" style={{ marginTop: '.5rem' }}>Send the money from the bank first, then record it here with the bank's reference: the seller is emailed. With <b>Send through Airwallex</b> both happen by themselves once it pays.</p></Card>}
      {partners.length ? <Card title="Owed to partners"><Table caption="Partners" rows={partners} cols={[{ head: 'Partner', cell: (x) => (me.role === 'admin' ? <Link href={`/admin/growth?on=${x.id}`}>{x.name}</Link> : x.name) }, { head: 'Owed', num: true, cell: (x) => cadExact(x.owed_cents) },
        { head: 'To pay now', num: true, cell: (x) => cadExact(x.pay_cents) }, { head: 'Waits', cell: (x) => x.why ? <span className="pf__err">{cadExact(x.held_cents)}: {x.why}</span> : '' }]} />
        <p className="pm" style={{ marginTop: '.5rem' }}>They are paid by an approved monthly statement, with the payout run. What waits is paid once the partner signs.</p></Card> : null}
    </>
  );
}
