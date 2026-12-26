import { stop } from '@/lib/dates';
import Link from 'next/link';
import { readIssues } from '@almash/kit/data-checks';
import { Badge, Card, Head, Records, when } from '@/features/portal/ui';
import { AnswerForms, RemindForm, type CheckSubject } from '@/features/data-checks/StaffDataChecks';
import { ask, requireStaff } from '@/server/staff';

interface Row { id: string; name?: string; code?: string; title?: string; sale_id?: string; issues: unknown; reminded_at: string | null; /** a request with no account yet: nobody to send the reminder to */ no_seller?: boolean }

function Rows({ rows, may, subject, empty }: { rows: Row[]; may: boolean; subject: CheckSubject; empty: string }) {
  if (!rows.length) return <p className="pm">{empty}</p>;
  return (
    <Records id={`check-${subject}s`} as="ul" className="space-y-4" testId={`check-${subject}s`}>{rows.map((r) => {
      const href = subject === 'sale' ? `/staff/sales/${r.id}` : r.sale_id ? `/staff/sales/${r.sale_id}` : null;
      const title = subject === 'sale' ? `${r.code}: ${r.title}` : r.name ?? 'Seller';
      return (
        <li key={r.id}>
          <p>{href ? <Link href={href}><b>{title}</b></Link> : <b>{title}</b>}{r.reminded_at ? <span className="pm"> Last reminder {stop(when(r.reminded_at))}</span> : null}</p>
          <ul className="space-y-2">{readIssues(r.issues).map((i) => (
            <li key={i.key} data-check={i.key}><Badge tone={i.severity === 'blocking' ? 'bad' : 'warm'}>{i.severity === 'blocking' ? 'Must fix' : 'Check'}</Badge> {i.message} <span className="pm">{i.fix}</span>
              {may && i.severity !== 'blocking' ? <AnswerForms issue={i} subjectId={r.id} /> : null}</li>))}</ul>
          {may && !r.no_seller ? <RemindForm subject={subject} id={r.id} /> : null}
        </li>);
    })}</Records>);
}

// Records with something missing or wrong (REQ-029): a seller with no payout details for a sale under way, a bill of sale
// not signed or signed in another name, a bank account in another name, a phone or postal code that does not fit. Every
// staff role sees the list; Sales, Finance and Admin put a warning off or mark it correct with the reason, and email the
// seller what to fix at most once a day (0089). The seller sees the same list in their account.
export default async function DataChecks() {
  const may = (await requireStaff('/staff/data-checks')).role !== 'intake';
  const d = await ask<{ sellers: Row[]; sales: Row[] }>('staff_read', 'data_checks');
  return (
    <>
      <Head title="Data checks" purpose="Must fix ones stop the payout. The others are warnings to check with the seller." />
      {may ? null : <p className="pm">Sales and Finance answer these with the seller.</p>}
      <Card title="Sales"><Rows may={may} rows={d.sales} subject="sale" empty="Every sale under way checks out." /></Card>
      <Card title="Sellers"><Rows may={may} rows={d.sellers} subject="seller" empty="Every seller with a recent sale checks out." /></Card>
    </>
  );
}
