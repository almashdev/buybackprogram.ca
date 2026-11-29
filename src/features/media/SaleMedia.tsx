import { ActForm } from '@/features/portal/Act';
import { Badge, Card } from '@/features/portal/ui';
import { settle } from '@/lib/settle';
import { ask } from '@/server/staff';

interface Reading { doc_id: string; kind: 'id' | 'device'; status: string; fields: Record<string, string>; name_matches: boolean | null; imei_matches: boolean | null }
interface Edit { id: string; doc_id: string; kind: string; status: string; error: string | null }
const LABEL: Record<string, string> = { name: 'Name', birth_date: 'Birth date', expiry: 'Expires', doc_type: 'Document', imei: 'IMEI', serial: 'Serial', model: 'Model' };
const TOUCH: Record<string, string> = { clean: 'Plain background', light: 'Fix the light', straighten: 'Straighten' };
// What the photos say (read by the vision model, to help the person checking) and the touch-ups of intake and seller
// photos (before and after, approved by a person; the original is always kept). Intake and Finance see the readings
// they work with; touch-ups are Intake's.
export async function SaleMedia({ saleId, photos, intake }: { saleId: string; photos: Array<{ id: string; kind: string }>; intake: boolean }) {
  const [reads, edits] = await Promise.all([settle(ask<Reading[]>('staff_read', 'vision_for_sale', { sale_id: saleId }), [], 'photo readings'),
    intake ? settle(ask<Edit[]>('staff_read', 'photo_edits_list', { sale_id: saleId }), [], 'touch-ups') : Promise.resolve([] as Edit[])]);
  const shown = reads.filter((r) => Object.keys(r.fields).length);
  const devicePhotos = photos.filter((p) => p.kind === 'intake_photo' || p.kind === 'device_photo');
  if (!shown.length && !(intake && devicePhotos.length)) return null;
  return (
    <Card title="What the photos say">
      {shown.length ? <ul>{shown.map((r) => <li key={r.doc_id} className="pm">{r.kind === 'id' ? 'ID photo' : 'Device photo'}: {Object.entries(r.fields).map(([k, v]) => `${LABEL[k] ?? k} ${v}`).join(', ')}
        {r.name_matches === false ? <> <Badge tone="warm">name differs from the account</Badge></> : r.name_matches ? <> <Badge tone="ok">name matches</Badge></> : null}
        {r.imei_matches === false ? <> <Badge tone="warm">IMEI not on this sale</Badge></> : r.imei_matches ? <> <Badge tone="ok">IMEI matches</Badge></> : null}</li>)}</ul>
        : <p className="pm">Nothing read yet.</p>}
      <p className="pm" style={{ marginTop: '.4rem' }}>A reading helps you check; it never approves anything. Compare it with the photo.</p>
      {intake && devicePhotos.length ? <>
        <p className="pl" style={{ marginTop: '.8rem' }}>Photo touch-ups (for the shop listing; the device and its marks are never changed)</p>
        <ul>{devicePhotos.map((p) => { const mine = edits.filter((x) => x.doc_id === p.id); return (
          <li key={p.id} className="pm" style={{ marginBottom: '.4rem' }}><a href={`/files/${p.id}`} target="_blank" rel="noopener">Original photo</a>{' '}
            {mine.map((x) => <span key={x.id} style={{ marginRight: '.6rem' }}>{TOUCH[x.kind]}: <Badge tone={x.status === 'approved' ? 'ok' : x.status === 'failed' || x.status === 'rejected' ? 'warm' : undefined}>{x.status}</Badge>
              {x.status === 'done' || x.status === 'approved' ? <> <a href={`/staff/photo-edit/${x.id}`} target="_blank" rel="noopener">after</a></> : null}
              {x.status === 'done' ? <><ActForm call="staff_do" name="photo_edit_decide" hidden={{ id: x.id, approve: 'true' }} label="Approve" inline done="Approved." /><ActForm call="staff_do" name="photo_edit_decide" hidden={{ id: x.id, approve: 'false' }} label="Reject" inline done="Rejected." /></> : null}</span>)}
            <ActForm call="staff_do" name="photo_edit_request" hidden={{ doc_id: p.id }} label="Touch up" inline done="Queued. The result shows here for you to approve.">
              <label className="sr-only" htmlFor={`pe-${p.id}`}>Touch-up</label><select id={`pe-${p.id}`} name="kind" className="pi">{Object.entries(TOUCH).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></ActForm></li>); })}</ul></> : null}
    </Card>
  );
}
