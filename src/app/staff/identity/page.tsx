import { stop } from '@/lib/dates';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ActForm } from '@/features/portal/Act';
import { Badge, Card, Head, when } from '@/features/portal/ui';
import { ask, requireStaff } from '@/server/staff';

interface C { id: string; created_at: string; status: string; reason: string | null; reviewed_at: string | null; seller_name: string | null; signer_name: string | null; address: Record<string, string | null>; sale_id: string | null; sale_code: string | null; docs: string[] }
// One-screen ID review: the photo beside the name the seller signed with. Finance and Admin only; each opening of an
// ID image is in the audit log, and the image is deleted on schedule after the review.
export default async function Identity() {
  const me = await requireStaff('/staff/identity');
  if (me.role !== 'admin' && me.role !== 'finance') redirect('/staff');
  const rows = await ask<C[]>('staff_read', 'identity_queue');
  const pending = rows.filter((r) => r.status === 'pending');
  return (
    <>
      <Head title="ID checks" purpose="Compare the ID with the name on the bill of sale. Approve when the name matches and the ID is a real, current government photo ID. A payout stays blocked until then." />
      {pending.length ? pending.map((c) => <Card key={c.id} title={`${c.signer_name ?? c.seller_name ?? 'Seller'}, sale ${c.sale_code ?? ''}`} warn>
        <div className="pgrid">
          <div>{c.docs.length ? c.docs.map((d) => <IdImage key={d} id={d} />) : <p className="pm">The image is no longer stored.</p>}</div>
          <div>
            <p className="pm">Signed as: <b>{c.signer_name ?? 'not signed'}</b></p><p className="pm">Address given: {[c.address.line1, c.address.city, c.address.province, c.address.postal].filter(Boolean).join(', ')}</p><p className="pm">Uploaded {stop(when(c.created_at))} {c.sale_id ? <Link href={`/staff/sales/${c.sale_id}`}>Open the sale</Link> : null}</p>
            <div style={{ margin: '1rem 0' }}><ActForm call="staff_do" name="identity_review" hidden={{ id: c.id, 'b:approve': 'true' }} label="Approve: the name matches" variant="primary" done="Approved." /></div>
            <ActForm call="staff_do" name="identity_review" hidden={{ id: c.id, 'b:approve': 'false' }} label="Reject and ask again"><label className="pl" htmlFor={`r-${c.id}`}>What the seller must fix (they read this)</label><input id={`r-${c.id}`} name="reason" className="pi" placeholder="The photo is blurred. Please retake it in good light." maxLength={300} /></ActForm>
          </div>
        </div></Card>) : <Card title="Waiting for review"><p className="pm">No ID is waiting.</p></Card>}
      <Card title="Reviewed in the last 14 days">{rows.filter((r) => r.status !== 'pending').length ? <ul>{rows.filter((r) => r.status !== 'pending').map((c) => <li key={c.id} className="pm">{when(c.reviewed_at)}: {c.seller_name ?? 'Seller'} <Badge tone={c.status === 'approved' ? 'ok' : 'bad'}>{c.status}</Badge> {c.reason ?? ''}</li>)}</ul> : <p className="pm">None.</p>}</Card>
    </>
  );
}
// A private file behind a permission check: served as it is, never through the image optimiser.
function IdImage({ id }: { id: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <a href={`/files/${id}`} target="_blank" rel="noopener"><img src={`/files/${id}`} alt="The uploaded ID" style={{ maxWidth: '100%', borderRadius: 8, border: '1px solid var(--p-line)' }} /></a>;
}
