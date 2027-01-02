import Link from 'next/link';
import { redirect } from 'next/navigation';
import { LIST_VIEWS, isView, monthLabel, stateOf, type List } from '@/features/partner-statements/doc';
import { CorrectionFields } from '@/features/partner-statements/Correction';
import { ActForm, Live } from '@/features/portal/Act';
import { Badge, Card, Head, Table, Tabs, Tiles } from '@/features/portal/ui';
import { cadExact } from '@/lib/cad';
import { shortDay } from '@/lib/dates';
import { ask, requireStaff } from '@/server/staff';

// Partner statements: one a month for each partner. Finance checks it, an Admin who did not check it approves it.
export default async function PartnerStatements({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const me = await requireStaff('/staff/partner-statements');
  if (me.role !== 'admin' && me.role !== 'finance') redirect('/staff');
  const asked = (await searchParams).view, view = isView(asked) ? asked : 'open';
  const d = await ask<List>('staff_read', 'partner_statements', { view });
  return (
    <>
      <Live topics={['payouts']} />
      <Head title="Partner statements" purpose={`Drafted on day ${d.day} of each month. Under ${cadExact(d.min_cents)} is carried over.`}>
        <ActForm call="staff_do" name="partner_statement_draft" label="Draft what is missing" inline done="Done." show="said" /></Head>
      <Tiles items={[{ k: 'To check', v: d.totals.draft, warn: d.totals.draft > 0, href: '/staff/partner-statements?view=open' }, { k: 'To approve', v: d.totals.checked, warn: d.totals.checked > 0, href: '/staff/partner-statements?view=open' }, { k: 'To pay', v: cadExact(d.totals.to_pay_cents), href: '/staff/partner-statements?view=pay' }]} />
      <Tabs current={`/staff/partner-statements?view=${view}`} items={LIST_VIEWS.map(([v, l]): [string, string] => [`/staff/partner-statements?view=${v}`, l])} />
      <Card title={LIST_VIEWS.find(([v]) => v === view)![1]}>
        <Table caption="Partner statements" rows={d.rows} empty={view === 'open' ? 'Nothing to check or approve.' : view === 'pay' ? 'No approved statement waits to be paid.' : 'No statements here yet.'} cols={[
          { head: 'Partner', cell: (s) => <Link href={`/staff/partner-statements/${s.id}`}>{s.partner}</Link> }, { head: 'Month', cell: (s) => monthLabel(s.month) }, { head: 'State', cell: (s) => { const x = stateOf(s); return <Badge tone={x.tone}>{x.text}</Badge>; } },
          { head: 'Earned', num: true, cell: (s) => cadExact(s.earned_cents) }, { head: 'Carried in', num: true, cell: (s) => (s.carried_cents ? cadExact(s.carried_cents) : '') }, { head: 'Corrections', num: true, cell: (s) => (s.correction_cents ? cadExact(s.correction_cents) : '') },
          { head: 'Pays', num: true, cell: (s) => cadExact(s.pay_cents) }, { head: 'Carried over', num: true, cell: (s) => (s.carried_out_cents ? cadExact(s.carried_out_cents) : '') }, { head: 'Paid', cell: (s) => shortDay(s.paid_at) }]} />
        {view === 'pay' && d.rows.length ? <p className="pm" style={{ marginTop: '.5rem' }}>These go out with the <Link className="underline" href="/staff/payout-run">payout run</Link>.</p> : null}
      </Card>
      {d.partners.length ? <Card title="Add a correction"><p className="pm" style={{ marginBottom: '.5rem' }}>It is its own line on the next statement, with your reason. An Admin who did not write it approves it.</p>
        <ActForm call="staff_do" name="partner_correction_add" label="Add the correction" done="Added. It stands on the partner's next statement.">
          <label className="pl" htmlFor="pc-p">Partner</label><select id="pc-p" name="partner_id" className="pi" required defaultValue=""><option value="" disabled>Choose</option>{d.partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          <CorrectionFields /></ActForm></Card> : null}
    </>
  );
}
