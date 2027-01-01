import { stop } from '@/lib/dates';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ActForm } from '@/features/portal/Act';
import { Badge, Card, Head, Records, when } from '@/features/portal/ui';
import { IdFile } from '@/features/portal/IdFile';
import { ask, requireStaff } from '@/server/staff';

interface C { id: string; created_at: string; status: string; reason: string | null; reviewed_at: string | null; seller_name: string | null; signer_name: string | null; address: Record<string, string | null>; sale_id: string | null; sale_code: string | null; docs: string[]; asked: string | null; fixes: Array<{ code: string; label: string; fix: string }> | null }
// One-screen ID review: the photo beside the name the seller signed with. Finance and Admin only; each opening of an
// ID image is in the audit log, and the image is deleted on schedule after the review.
export default async function Identity() {
  const me = await requireStaff('/staff/identity');
  if (me.role !== 'admin' && me.role !== 'finance') redirect('/staff');
  const rows = await ask<C[]>('staff_read', 'identity_queue');
  const pending = rows.filter((r) => r.status === 'pending');
  return (
    <>
      <Head title="ID checks" purpose="A real, current photo ID in the name on the bill of sale. The payout waits for it." />
      {pending.length ? <Records id="id-waiting">{pending.map((c) => <section key={c.id} className="pc pc--warn"><h2>{c.signer_name ?? c.seller_name ?? 'Seller'}, sale {c.sale_code ?? ''}</h2>
        <div className="pgrid">
          <div>{c.docs.length ? c.docs.map((d) => <IdFile key={d} id={d} />) : <p className="pm">The image is no longer stored.</p>}</div>
          <div>
            {c.asked ? <p className="pm"><Badge tone="warm">Sent again</Badge> You asked: {c.asked}</p> : null}<p className="pm">Signed as: <b>{c.signer_name ?? 'not signed'}</b></p><p className="pm">Address given: {[c.address.line1, c.address.city, c.address.province, c.address.postal].filter(Boolean).join(', ') || 'none'}</p><p className="pm">Uploaded {stop(when(c.created_at))} {c.sale_id ? <Link href={`/staff/sales/${c.sale_id}`}>Open the sale</Link> : null}</p>
            <div style={{ margin: '1rem 0' }}><ActForm call="staff_do" name="identity_review" hidden={{ id: c.id, 'b:approve': 'true' }} label="Approve: the name matches" variant="primary" done="Approved." /></div>
            <ActForm call="staff_do" name="identity_review" hidden={{ id: c.id, 'b:approve': 'false' }} label="Ask for a new picture" done="The seller has been told. The new picture comes back here by itself."><label className="pl" htmlFor={`f-${c.id}`}>What is the one thing to fix?</label><select id={`f-${c.id}`} name="fix" className="pi" defaultValue=""><option value="">Choose one</option>{(c.fixes ?? []).map((x) => <option key={x.code} value={x.code}>{x.label}</option>)}</select>
              <label className="pl" htmlFor={`r-${c.id}`}>In your own words (optional, the seller reads this too)</label><input id={`r-${c.id}`} name="reason" className="pi" maxLength={200} />
              <details><summary className="pm" style={{ cursor: 'pointer' }}>What the seller reads</summary>{(c.fixes ?? []).map((x) => <p key={x.code} className="pm"><b>{x.label}:</b> {x.fix}</p>)}</details></ActForm>
          </div>
        </div></section>)}</Records> : <Card title="Waiting for review"><p className="pm">No ID is waiting.</p></Card>}
      <Card title="Reviewed in the last 14 days">{rows.filter((r) => r.status !== 'pending').length ? <Records id="id-reviewed" as="ul">{rows.filter((r) => r.status !== 'pending').map((c) => <li key={c.id} className="pm">{when(c.reviewed_at)}: {c.seller_name ?? 'Seller'} <Badge tone={c.status === 'approved' ? 'ok' : 'bad'}>{c.status}</Badge> {c.reason ?? ''}</li>)}</Records> : <p className="pm">None.</p>}</Card>
    </>
  );
}
