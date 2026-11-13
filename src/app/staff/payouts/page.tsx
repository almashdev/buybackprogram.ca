import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ActForm } from '@/features/portal/Act';
import { Badge, Card, Head, Table, Tabs, Tiles, cad, when } from '@/features/portal/ui';
import { ask, requireStaff } from '@/server/staff';

interface P { id: string; sale_id: string; sale_code: string; title: string; kind: string; amount_cents: number; method: string | null; status: string; needs_approval: boolean; due_at: string; prepared_by: string | null; prepared_name: string | null; approved_name: string | null;
  sent_at: string | null; reference: string | null; fail_reason: string | null; note: string | null; seller_name: string | null; detail: string | null; blockers: string[]; late: boolean }
interface D { limit_cents: number; me: string; rows: P[]; totals: { due_cents: number; due_count: number; to_approve: number; sent_today_cents: number; sent_30d_cents: number }; days: Array<{ day: string; ledger_cents: number; count: number; bank_cents: number | null; matched: boolean | null; note: string | null }> }
const VIEWS = [['open', 'To pay'], ['approve', 'To approve'], ['sent', 'Sent'], ['days', 'Days and reconciliation']] as const;
// The payout ledger. Finance prepares and sends; above the Finance limit an Admin who did not prepare it approves first.
export default async function Payouts({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const me = await requireStaff('/staff/payouts');
  if (me.role !== 'admin' && me.role !== 'finance') redirect('/staff');
  const asked = (await searchParams).view;
  const view = VIEWS.some(([v]) => v === asked) ? asked! : 'open';
  const d = await ask<D>('staff_read', 'payouts_list', { view: view === 'days' ? 'sent' : view });
  return (
    <>
      <Head title="Payouts" purpose={`Every dollar paid to sellers. Finance sends up to ${cad(d.limit_cents)} alone; above that an Admin who did not prepare the payout approves it first.`}><form action="/staff/payouts/export" method="get"><button className="pb">Download the ledger (CSV)</button></form></Head>
      <Tiles items={[{ k: 'To pay', v: `${d.totals.due_count} (${cad(d.totals.due_cents)})`, warn: d.totals.due_count > 0 }, { k: 'To approve', v: d.totals.to_approve, warn: d.totals.to_approve > 0, href: '/staff/payouts?view=approve' }, { k: 'Sent today', v: cad(d.totals.sent_today_cents) }, { k: 'Sent in 30 days', v: cad(d.totals.sent_30d_cents) }]} />
      <Tabs current={`/staff/payouts?view=${view}`} items={VIEWS.map(([v, l]) => [`/staff/payouts?view=${v}`, l] as [string, string])} />
      {view === 'days' ? <>
        <Card title="Days"><Table caption="Payout days" rows={d.days} empty="No payouts sent in the last 45 days." cols={[{ head: 'Day', cell: (x) => x.day }, { head: 'Payouts', num: true, cell: (x) => x.count }, { head: 'Ledger total', num: true, cell: (x) => cad(x.ledger_cents) }, { head: 'Bank total', num: true, cell: (x) => x.bank_cents === null ? '' : cad(x.bank_cents) },
          { head: 'State', cell: (x) => x.matched === null ? <Badge tone="warm">not reconciled</Badge> : x.matched ? <Badge tone="ok">matches</Badge> : <Badge tone="bad">does not match</Badge> },
          { head: 'Reconcile', cell: (x) => <ActForm call="staff_do" name="payout_day_reconcile" hidden={{ day: x.day }} label="Save" inline done="Saved."><label className="sr-only" htmlFor={`b-${x.day}`}>Bank total in dollars</label><input id={`b-${x.day}`} name="$:bank_cents" className="pi" style={{ width: '7rem' }} placeholder="Bank total" /></ActForm> }]} /></Card></>
        : <Card title={VIEWS.find(([v]) => v === view)![1]}>
          <Table caption="Payouts" rows={d.rows} empty={view === 'open' ? 'Nothing to pay right now.' : 'Nothing here.'} cols={[
            { head: 'Sale', cell: (y) => <><Link href={`/staff/sales/${y.sale_id}`}>{y.sale_code}</Link>{y.kind === 'correction' ? <> <Badge>correction</Badge></> : null}{y.late ? <> <Badge tone="bad">late</Badge></> : null}</> },
            { head: 'Seller', cell: (y) => y.seller_name ?? '' }, { head: 'Amount', num: true, cell: (y) => cad(y.amount_cents) }, { head: 'Pay to', cell: (y) => [y.method, y.detail].filter(Boolean).join(': ') },
            { head: 'State', cell: (y) => y.status === 'sent' ? `Sent ${when(y.sent_at)}, ref ${y.reference}` : y.blockers.length ? <span className="pf__err">{y.blockers.join('. ')}</span> : y.status === 'failed' ? `Failed: ${y.fail_reason}` : y.status === 'ready' && y.needs_approval ? `Prepared by ${y.prepared_name}, waiting for an Admin` : y.status === 'approved' ? `Approved by ${y.approved_name}` : y.status },
            { head: 'Do', cell: (y) => y.status === 'sent' ? <ActForm call="staff_do" name="payout_fail" hidden={{ id: y.id }} label="It came back" inline confirm="Mark this payout as failed? The seller is asked to check their payout details."><label className="sr-only" htmlFor={`fr-${y.id}`}>Reason</label><input id={`fr-${y.id}`} name="reason" className="pi" placeholder="Reason" style={{ width: '9rem' }} /></ActForm>
              : y.blockers.length ? null
              : y.status === 'due' || y.status === 'failed' ? <ActForm call="staff_do" name="payout_prepare" hidden={{ id: y.id }} label="Checked: ready to send" inline done="Ready." />
              : y.status === 'ready' && y.needs_approval ? (me.role === 'admin' && y.prepared_by !== d.me ? <ActForm call="staff_do" name="payout_approve" hidden={{ id: y.id }} label="Approve" variant="primary" inline done="Approved." /> : <span className="pm">Needs an Admin who did not prepare it</span>)
              : <ActForm call="staff_do" name="payout_send" hidden={{ id: y.id }} label="Mark as sent" variant="primary" inline done="Sent. The seller has been told."><label className="sr-only" htmlFor={`ref-${y.id}`}>Bank reference</label><input id={`ref-${y.id}`} name="reference" className="pi" placeholder="Bank reference" style={{ width: '10rem' }} /></ActForm> }]} />
          <p className="pm" style={{ marginTop: '.5rem' }}>Send the money from the bank first, then record it here with the bank's reference. The seller is emailed at that moment.</p></Card>}
    </>
  );
}
