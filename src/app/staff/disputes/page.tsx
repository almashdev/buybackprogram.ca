import { shortDay } from '@/lib/dates';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ActForm } from '@/features/portal/Act';
import { Badge, Card, Head, Table, cad, when } from '@/features/portal/ui';
import { ask, requireStaff } from '@/server/staff';
import { KIND, REASON } from '@/features/portal/disputes';

interface Row { id: string; number: string; kind: string; reason: string; amount_cents: number; status: string; respond_by: string; ref: string | null; opened_at: string }
// The dispute kit (ported from CarmaCars release 48, dispute-pack.ts): every payout dispute, shop chargeback or small
// claim, with its answer date. Each opens to the evidence pack and its cover letter, ready to print or save as PDF.
export default async function Disputes() {
  const me = await requireStaff('/staff/disputes');
  if (me.role !== 'admin' && me.role !== 'finance') redirect('/staff');
  const rows = await ask<Row[]>('staff_read', 'disputes');
  return (
    <>
      <Head title="Disputes" purpose="Payout disputes, card chargebacks on shop sales and small claims. Open one the day it arrives: the pack gathers the evidence and writes the cover letter." />
      <Card title="Open a dispute">
        <ActForm call="staff_do" name="dispute_open" label="Open the dispute" variant="primary" done="Opened. The pack is ready below.">
          <label className="pl" htmlFor="dp-kind">Kind</label><select id="dp-kind" name="kind" className="pi">{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <label className="pl" htmlFor="dp-reason">What they say</label><select id="dp-reason" name="reason" className="pi">{Object.entries(REASON).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <label className="pl" htmlFor="dp-ref">Sale code (BB-...) or shop item number</label><input id="dp-ref" name="ref" className="pi" maxLength={20} />
          <label className="pl" htmlFor="dp-amt">Amount in dispute, in dollars</label><input id="dp-amt" name="$:amount_cents" className="pi" inputMode="decimal" style={{ width: '9rem' }} />
          <label className="pl" htmlFor="dp-by">Answer due by</label><input id="dp-by" name="respond_by" type="date" className="pi" style={{ width: '11rem' }} />
          <label className="pl" htmlFor="dp-pref">Card or court reference (optional)</label><input id="dp-pref" name="provider_ref" className="pi" maxLength={80} />
          <label className="pl" htmlFor="dp-claim">Their words, as received</label><textarea id="dp-claim" name="claim" rows={3} className="pi" maxLength={2000} />
        </ActForm>
      </Card>
      <Card title="All disputes">
        <Table caption="Disputes" rows={rows} empty="No disputes. Good." cols={[
          { head: 'Dispute', cell: (r) => <Link href={`/staff/disputes/${r.id}`}>{r.number}</Link> }, { head: 'Kind', cell: (r) => KIND[r.kind] ?? r.kind }, { head: 'Reason', cell: (r) => REASON[r.reason] ?? r.reason },
          { head: 'Sale or item', cell: (r) => r.ref ?? '' }, { head: 'Amount', num: true, cell: (r) => cad(r.amount_cents) },
          { head: 'Answer by', cell: (r) => <>{shortDay(r.respond_by)}{r.status === 'open' && new Date(r.respond_by).getTime() - Date.now() < 3 * 86400e3 ? <> <Badge tone="hot">soon</Badge></> : null}</> },
          { head: 'Status', cell: (r) => <Badge tone={r.status === 'won' ? 'ok' : r.status === 'lost' ? 'bad' : r.status === 'open' ? 'warm' : 'muted'}>{r.status}</Badge> }, { head: 'Opened', cell: (r) => when(r.opened_at) }]} />
      </Card>
    </>
  );
}
