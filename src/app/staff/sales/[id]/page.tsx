import { exact } from '@/lib/cad';
import { shortDay, stop } from '@/lib/dates';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { History } from '@almash/kit/inbox/History';
import '@almash/kit/inbox/inbox.css';
import { ActForm } from '@/features/portal/Act';
import { STATUS, StatusBadge, type SaleRow } from '@/features/portal/sales';
import { Badge, Card, Head, Kv, Table, when } from '@/features/portal/ui';
import { LabelFile, SalePhotos, StepForm } from '@/features/uploads/parts';
import { BulkCard } from '@/features/bulk/BulkCard';
import { SaleMedia } from '@/features/media/SaleMedia';
import { contactOpen, noEmail, noText } from '@/lib/seller-reach';
import { ask, requireStaff } from '@/server/staff';
import { WIPE } from '@/lib/wipe';
import { mayReopen, maySignAgain } from '@/lib/lead-sales';
import { foundWords } from '@/lib/found-words';
import { GoodToGo, type ReadyLine } from '@almash/kit/ready';
import { StepFixes } from '@/features/sale-steps/StepFixes';
import { historyLine, type HistoryRow, type Step, type StepFix } from '@/features/sale-steps/words';
import { SaleDataChecks } from '@/features/data-checks/StaffDataChecks';

interface Device { id: string; n: number; model_name: string; storage: string | null; quoted_condition: string; graded_condition: string | null; unit_cents: number; final_unit_cents: number | null; imei: string | null; serial: string | null; lock_state: string; wiped: boolean; wipe_method: string | null; wiped_at: string | null; wiped_by: string | null; note: string | null;
  imei_check: 'pending' | 'clear' | 'flagged'; imei_check_note: string | null; missing: boolean; test_needed: boolean; test_done: boolean; accessory_cut_cents: number; self_test: { status: string; pass: number; fail: number; skipped: number } | null; graded_by: string | null; graded_at: string | null }
type Full = SaleRow & { token: string | null; bonus_cents: number; offered_at: string | null; accepted_at: string | null; accepted_by: string | null; carrier: string | null; tracking: string | null; dropoff_at: string | null; inspected_at: string | null;
  final_offer_reason: string | null; return_reason: string | null; return_due_by: string | null; return_tracking: string | null; paid_at: string | null; cancelled_reason: string | null; email: string | null; phone: string | null; address: Record<string, string | null> | null; seller_id: string | null;
  payout_method: string | null; payout_detail: string | null; person_only: boolean; data_checks: unknown; identity: string; signed: { at: string; name: string } | null; ready: { what: string; lines: ReadyLine[] } | null; devices: Device[]; grades: Array<{ id: string; label: string; checklist: string[] }>;
  documents: Array<{ id: string; kind: string; at: string; by_staff: boolean }>; payouts: Array<{ id: string; kind: string; amount_cents: number; status: string; method: string | null; sent_at: string | null; reference: string | null; needs_approval: boolean; fail_reason: string | null }>;
  sign_again: { reason: string; asked_at: string; by: string | null } | null; replaced: Array<{ id: string; name: string; signed_at: string; replaced_at: string; reason: string }>; renamed: { old: string; at: string } | null; same_request: Array<{ id: string; code: string; status: string; newer: boolean }>;
  history: HistoryRow[]; steps: Step[]; step_fixes: StepFix[]; notes: Array<{ id: string; body: string; at: string; author: string | null }>; messages: Array<{ id: string; sender: string; body: string; at: string; staff: string | null }>; texts: Array<{ body: string; at: string; status: string; by: string }>;
  dropoff_address: string; ready_steps: string[]; certificate: { ready: boolean; waiting: number; code: string | null; issued_at: string | null } | null };
interface Evidence { missing_count: number; devices: Array<{ device_id: string; n: number; model_name: string; quoted: string; graded: string; deduction_cents: number; photos: number; photos_needed: number; note: string | null; imei_check: string; lock_state: string; missing: string[] }> }
const PAY: Record<string, string> = { etransfer: 'Interac e-Transfer', cash: 'Cash', cheque: 'Cheque', bank: 'Bank transfer', store_credit: 'Store credit' };
const READY: Record<string, string> = { back_up: 'backed up', sign_out: 'signed out of accounts', erase: 'erased', sim: 'SIM card out', pack: 'packed' };
const DOC: Record<string, string> = { id_front: 'ID (front)', id_back: 'ID (back)', device_photo: 'Seller photo', intake_photo: 'Inspection photo', label: 'Label', return_label: 'Return label', other: 'File' };
// One sale, for every role. Each role sees the actions that are its own; the database enforces the same split.
export default async function SalePage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireStaff('/staff/sales');
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  // the sale and the evidence for its price changes, read together
  const [s, ev] = await Promise.all([ask<Full | null>('staff_read', 'sale_get', { id }), ask<Evidence>('staff_read', 'deduction_evidence', { sale_id: id }).catch(() => null)]);
  if (!s) notFound();
  const person = s.seller_id ? `seller:${s.seller_id}` : s.lead_id ? `lead:${s.lead_id}` : null;
  const admin = me.role === 'admin', sales = admin || me.role === 'sales', intake = admin || me.role === 'intake', finance = admin || me.role === 'finance';
  const pre = ['accepted', 'label_sent', 'dropoff_booked'].includes(s.status);
  const paid = ['paid_out', 'closed'].includes(s.status);
  const cancellable = ['requested', 'offered', 'accepted', 'label_sent', 'dropoff_booked'].includes(s.status);
  return (
    <>
      <Head title={`${s.code}: ${s.title}`} purpose={s.next ? `Next: ${s.next}.` : undefined}><StatusBadge s={s.status} />
        {sales && ['requested', 'expired', 'declined'].includes(s.status) && mayReopen(s.same_request) ? <ActForm call="staff_do" name="offer_send" hidden={{ id }} label={s.status === 'requested' ? 'Send the offer' : 'Reopen and send again'} variant="primary" done="Sent." /> : null}
        {sales && s.status === 'offered' ? <ActForm call="staff_do" name="offer_resend" hidden={{ id }} label="Send the offer link again" done="Sent. The seller accepts and signs from the email." /> : null}
      </Head>
      <SaleDataChecks issues={s.data_checks} may={!intake || admin} who={`${s.code}, ${s.seller_name ?? 'seller'}`} saleId={s.id} sellerId={s.seller_id} />
      {s.ready ? <GoodToGo what={s.ready.what} lines={intake ? s.ready.lines : s.ready.lines.map((l) => ({ ...l, href: null }))} /> : null}
      <div className="pgrid">
        <div>
          {s.kind === 'bulk' && (sales || intake) ? <BulkCard id={id} status={s.status} token={s.token} admin={admin} sales={sales} /> : null}

          {/* density-allow: one record; each card shows only at its stage of the sale and to the role that uses it */}
          {intake && pre && s.signed ? <Card id="way" title="Get the device here">
            <p className="pm" style={{ marginBottom: '.75rem' }}>{s.ready_steps.length ? `The seller has ticked: ${s.ready_steps.map((k) => READY[k] ?? k).join(', ')}.` : 'The seller has not ticked any get-ready step yet.'}</p>
            <ActForm call="staff_do" name="label_set" hidden={{ id }} label="Save and email the label details" done="Sent to the seller.">
              <label className="pl" htmlFor="l-car">Carrier</label><input id="l-car" name="carrier" className="pi" defaultValue={s.carrier ?? 'Canada Post'} maxLength={60} />
              <label className="pl" htmlFor="l-tr">Tracking number of the prepaid label</label><input id="l-tr" name="tracking" className="pi" defaultValue={s.tracking ?? ''} maxLength={40} />
            </ActForm>
            <div style={{ marginTop: '.75rem' }}><LabelFile saleId={id} /></div>
            <hr style={{ margin: '1rem 0', borderColor: 'var(--p-line)' }} />
            <ActForm call="staff_do" name="dropoff_set" hidden={{ id }} label="Book the drop-off and email the seller" done="Booked.">
              <label className="pl" htmlFor="d-at">Drop-off time (Toronto)</label><input id="d-at" name="at" type="datetime-local" className="pi" />
              <p className="pm">{s.dropoff_address ? `Address sent to the seller: ${s.dropoff_address}` : 'Set the drop-off address in Admin, Settings first.'}</p>
            </ActForm>
            <hr style={{ margin: '1rem 0', borderColor: 'var(--p-line)' }} />
            <ActForm call="staff_do" name="intake_receive" hidden={{ id }} label="Receive it now (the device is here)" variant="primary" done="Received." />
          </Card> : null}

          {s.devices.length ? <Card id="devices" title={s.status === 'received' ? 'Inspect and grade' : 'Devices'}>
            {s.devices.map((d) => <div key={d.id} style={{ padding: '.6rem 0', borderBottom: '1px solid var(--p-line)' }}>
              <p style={{ fontWeight: 600 }}>{s.devices.length > 1 ? `${d.n}. ` : ''}{d.model_name}{d.storage ? `, ${d.storage}` : ''} <span className="pm">described as {d.quoted_condition}, offered {exact(d.unit_cents)}</span>{d.missing ? <> <Badge tone="bad">not in the shipment</Badge></> : null}</p>
              {d.graded_at && !d.missing ? <p className="pm">Graded {d.graded_condition} by {d.graded_by ?? 'the team'}, {stop(when(d.graded_at))} {d.imei ? `IMEI ${d.imei}. ` : ''}{d.serial ? `Serial ${d.serial}. ` : ''}Lock: {d.lock_state.replace('_', ' ')}. {d.wipe_method ? `${WIPE[d.wipe_method]}${d.wiped_by ? ` by ${d.wiped_by}` : ''}, ${stop(when(d.wiped_at))} ` : d.wiped ? 'Marked erased, but not how. ' : 'Not erased yet. '}{stop(d.note ?? '')}
                {' '}Price for this grade: {d.final_unit_cents === null ? (s.status === 'received' ? 'no table price, enter the final offer below' : 'no table price') : exact(d.final_unit_cents)}. <Badge tone={d.imei_check === 'clear' ? 'ok' : d.imei_check === 'flagged' ? 'bad' : 'warm'}>IMEI check {d.imei_check}</Badge> {d.imei_check_note ?? ''}</p> : null}
              {intake && s.kind === 'bulk' && ['received', 'inspected'].includes(s.status) ? <div style={{ marginTop: '.4rem' }}><ActForm call="staff_do" name="intake_missing" hidden={{ device_id: d.id, missing: d.missing ? 'false' : 'true' }} inline
                label={d.missing ? 'It turned up: clear missing' : 'Not in the shipment'} done="Saved." /></div> : null}
              {d.self_test ? <p className="pm">Seller's own test{d.self_test.status === 'done' ? '' : ' (not finished)'}: {d.self_test.pass} passed, {d.self_test.fail} failed, {d.self_test.skipped} skipped.</p> : null}
              {d.accessory_cut_cents ? <p className="pm">Accessories promised and not in the box: {exact(d.accessory_cut_cents)} less.</p> : null}
              {intake && d.test_needed && s.status === 'received' ? <p style={{ marginTop: '.5rem' }}><Link className="pb pb--primary" href={`/staff/sales/${id}/test/${d.id}`}>{d.test_done ? 'Open the device test' : 'Test this device'}</Link></p> : null}
              {!intake && d.test_done ? <p className="pm">The device test is on file.</p> : null}
              {intake && !d.missing && !d.test_needed && ['received', 'inspected'].includes(s.status) ? <details open={!d.graded_at} style={{ marginTop: '.5rem' }}><summary className="pl" style={{ cursor: 'pointer' }}>{d.graded_at ? 'Change the grade' : 'Grade this device'}</summary>
                <ActForm call="staff_do" name="intake_grade" hidden={{ device_id: d.id }} label="Save the grade" done="Graded.">
                  <label className="pl" htmlFor={`g-${d.id}`}>Grade against the checklist</label>
                  <select id={`g-${d.id}`} name="condition" className="pi" defaultValue={d.graded_condition ?? d.quoted_condition}>{s.grades.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</select>
                  <details><summary className="pm" style={{ cursor: 'pointer' }}>Show the written checklist</summary>{s.grades.map((g) => <p key={g.id} className="pm"><b>{g.label}:</b> {g.checklist.join('; ')}</p>)}</details>
                  <label className="pl" htmlFor={`i-${d.id}`}>IMEI (dial *#06#), 15 digits</label><input id={`i-${d.id}`} name="imei" className="pi" inputMode="numeric" defaultValue={d.imei ?? ''} maxLength={20} />
                  <label className="pl" htmlFor={`s-${d.id}`}>Serial number (when there is no IMEI)</label><input id={`s-${d.id}`} name="serial" className="pi" defaultValue={d.serial ?? ''} maxLength={24} />
                  <label className="pl" htmlFor={`k-${d.id}`}>Is it locked?</label><select id={`k-${d.id}`} name="lock_state" className="pi" defaultValue={d.lock_state === 'unknown' ? 'none' : d.lock_state}><option value="none">No lock</option><option value="activation_lock">Activation lock is on (cannot be bought)</option><option value="managed">Managed by a company or school (cannot be bought)</option><option value="passcode">Passcode set, cannot open (cannot be bought)</option></select>
                  <label className="pl" htmlFor={`w-${d.id}`}>How it was erased (goes on the seller's data-wipe certificate)</label><select id={`w-${d.id}`} name="wipe_method" className="pi" defaultValue={d.wipe_method ?? ''}><option value="">Not erased yet</option><option value="factory_reset">Factory reset, and I checked it starts as new</option><option value="drive_erased">Drive erased with an erase tool</option></select>
                  <label className="pl" htmlFor={`n-${d.id}`}>What you found (the seller reads this)</label><input id={`n-${d.id}`} name="note" className="pi" defaultValue={d.note ?? ''} maxLength={500} />
                </ActForm></details> : null}
              {intake && d.graded_at && !d.missing && (paid || (d.test_needed && ['received', 'inspected', 'final_offer_sent', 'final_offer_accepted'].includes(s.status))) ? <details open={paid && !d.wipe_method && d.final_unit_cents !== 0} style={{ marginTop: '.5rem' }}><summary className="pl" style={{ cursor: 'pointer' }}>{d.wipe_method ? 'Change how it was erased' : 'Record how it was erased'}</summary>
                <ActForm call="staff_do" name="intake_wipe" hidden={{ device_id: d.id }} label="Save" done="Saved.">
                  <label className="pl" htmlFor={`iw-${d.id}`}>How it was erased (goes on the seller's data-wipe certificate)</label>
                  <select id={`iw-${d.id}`} name="wipe_method" className="pi" defaultValue={d.wipe_method ?? ''}><option value="">Not erased</option><option value="factory_reset">Factory reset, and I checked it starts as new</option><option value="drive_erased">Drive erased with an erase tool</option>{paid ? <option value="destroyed">Destroyed (cannot be sold after this)</option> : null}</select>
                </ActForm></details> : null}
              {intake && s.status === 'received' && !d.missing ? <div style={{ marginTop: '.5rem' }}><SalePhotos saleId={id} deviceId={d.id} label="Photos of this device" testId={`device-photos-${d.n}`} /></div> : null}
              {intake && d.graded_at && d.imei_check !== 'clear' && (d.imei_check !== 'flagged' || admin) ? <div style={{ marginTop: '.5rem' }}><ActForm call="staff_do" name="imei_check_set" hidden={{ device_id: d.id }} label="Record the IMEI check" inline done="Recorded.">
                <label className="sr-only" htmlFor={`c-${d.id}`}>Result</label><select id={`c-${d.id}`} name="result" className="pi"><option value="clear">Clear: not blacklisted, not financed, no lock</option><option value="flagged">Flagged: hold the payout</option></select>
                <label className="sr-only" htmlFor={`cn-${d.id}`}>Where it was checked</label><input id={`cn-${d.id}`} name="note" className="pi" placeholder="Where you checked it" maxLength={300} />
                {d.imei_check === 'flagged' ? <><label className="sr-only" htmlFor={`cr-${d.id}`}>Why the hold can be lifted</label><input id={`cr-${d.id}`} name="reason" className="pi" placeholder="Why the hold can be lifted (kept in the audit log)" maxLength={300} /></> : null}</ActForm></div> : null}
            </div>)}
            {intake && s.status === 'received' ? <div id="photos" style={{ marginTop: '1rem' }}>
              <SalePhotos saleId={id} label="Inspection photos" testId="inspection-photos" />
              <p className="pm" style={{ margin: '.5rem 0' }}>{s.documents.filter((x) => x.kind === 'intake_photo').length} inspection photo{s.documents.filter((x) => x.kind === 'intake_photo').length === 1 ? '' : 's'} saved.{s.documents.some((x) => x.kind === 'intake_photo') ? '' : ' At least one is needed.'}</p>
              <div id="finish"><StepForm waits={[`sale:${id}:`, `check:${id}:`]} title={`Inspection of ${s.code}`} href={`/staff/sales/${id}`} call="staff_do" name="intake_finish" hidden={{ id }} label="Finish the inspection" variant="primary" confirm="Finish the inspection? The seller is emailed the result." done="Done. The seller has been told.">
                <label className="pl" htmlFor="f-reason">Reason, when the price is lower or the device cannot be bought (the seller reads this)</label><input id="f-reason" key={foundWords(s.devices)} name="reason" className="pi" maxLength={500} defaultValue={foundWords(s.devices)} />
                {admin && ev && ev.missing_count > 0 ? <><label className="pl" htmlFor="f-ovr">Admin only: go ahead without the missing evidence, and why (kept in the audit log)</label><input id="f-ovr" name="evidence_override" className="pi" maxLength={500} /></> : null}
                <label className="pl" htmlFor="f-cents">Final offer in dollars (only when a grade has no table price{admin ? ', or to pay more' : ''})</label><input id="f-cents" name="$:final_cents" className="pi" inputMode="decimal" style={{ width: '8rem' }} />
              </StepForm></div></div> : null}
          </Card> : null}

          {ev && ev.devices.length ? <Card id="evidence" title="Evidence for each price change" warn={ev.missing_count > 0}>
            <p className="pm" style={{ marginBottom: '.5rem' }}>Every device paid less than offered needs photos of that device, what was found, the IMEI check and the lock check. The inspection cannot finish until each one has it.</p>
            <ul>{ev.devices.map((e) => <li key={e.device_id} className="pm" style={{ padding: '.4rem 0', borderTop: '1px solid var(--p-line)' }}>
              <b>{ev.devices.length > 1 || s.devices.length > 1 ? `${e.n}. ` : ''}{e.model_name}</b>: {exact(e.deduction_cents)} less ({e.quoted} described, {e.graded} found). {e.photos >= e.photos_needed ? `${e.photos} ${e.photos === 1 ? 'photo' : 'photos'}` : `Photos ${e.photos} of ${e.photos_needed}`}. IMEI check {e.imei_check}. Lock: {e.lock_state.replace('_', ' ')}.{e.note ? ` Found: ${e.note}` : ''}
              {e.missing.length ? <><br /><Badge tone="bad">needs</Badge> {e.missing.join(', ')}</> : <> <Badge tone="ok">complete</Badge></>}</li>)}</ul>
          </Card> : null}

          {intake && s.status === 'return_due' ? <Card title="Send it back" warn>
            <ActForm call="staff_do" name="return_ship" hidden={{ id }} label="Record the return and email the seller" done="Recorded.">
              <label className="pl" htmlFor="r-tr">Return tracking number</label><input id="r-tr" name="tracking" className="pi" maxLength={40} />
              <label className="pm"><input type="checkbox" name="b:handed_back" /> Handed back in person (no tracking number)</label>
            </ActForm></Card> : null}

          <Card title="Messages with the seller">
            {sales && s.messages.length ? <p className="pm"><Link href={`/staff/inbox?c=sale:${id}`}>Open the conversation</Link></p> : null}
            {s.messages.length ? <ul>{s.messages.map((m) => <li key={m.id} className="pm" style={{ padding: '.4rem 0', borderBottom: '1px solid var(--p-line)' }}><b>{m.sender === 'seller' ? 'Seller' : m.staff ?? 'Staff'}</b> {when(m.at)}<br />{m.body}</li>)}</ul> : <p className="pm">No messages yet.</p>}
            {s.texts.length ? <ul>{s.texts.map((t) => <li key={t.at} className="pm" style={{ padding: '.4rem 0' }}><b>Text by {t.by}</b> {when(t.at)} <Badge tone={t.status === 'sent' ? 'ok' : t.status === 'failed' ? 'bad' : 'warm'}>{t.status === 'fell_back' ? 'went by email instead' : t.status}</Badge><br />{t.body}</li>)}</ul> : null}
            {sales ? <>{noEmail(s) ? <p className="pm">{noEmail(s)}</p> : <ActForm call="staff_do" name="sale_message_send" hidden={{ id }} label="Email the seller" done="Sent."><label className="pl" htmlFor="m-body">Message (sent in the BuyBack email design, saved here)</label><textarea id="m-body" name="body" rows={3} className="pi" maxLength={4000} /></ActForm>}
              <div style={{ marginTop: '.75rem' }}>{noText(s) ? <p className="pm">{noText(s)}</p> : <ActForm call="staff_do" name="sale_text_send" hidden={{ id }} label="Text the seller" done="Queued."><label className="pl" htmlFor="t-body">Text (signed with your first name; do not name the business)</label><input id="t-body" name="body" className="pi" maxLength={400} /></ActForm>}</div>
              {contactOpen(s) ? <div style={{ marginTop: '.75rem' }}><ActForm call="staff_do" name="sale_contact_set" hidden={{ id }} label="Save contact details" done="Saved.">
                <label className="pl" htmlFor="c-em">Email address</label><input id="c-em" name="email" type="email" className="pi" placeholder={s.email ?? ''} maxLength={254} />
                <label className="pl" htmlFor="c-ph">Mobile number</label><input id="c-ph" name="phone" type="tel" className="pi" placeholder={s.phone ?? ''} maxLength={30} />
              </ActForm></div> : null}
              {s.seller_id ? <div style={{ marginTop: '.75rem' }}>{s.person_only ? <p className="pm">Only a person writes to this seller: no reminders, marketing, automatic texts or agents. Emails about a step they took still go.</p> : null}
                <ActForm call="staff_do" name="seller_person_only" hidden={{ id, on: s.person_only ? 'false' : 'true' }} label={s.person_only ? 'Let the automatic messages start again' : 'Only a person writes to this seller'} done="Saved." /></div> : null}</> : null}
          </Card>
        </div>
        <div>
          <Card title="Sale">
            <Kv rows={[['Offer', `${exact(s.offer_cents)}${s.bonus_cents ? ` (includes ${exact(s.bonus_cents)} for accessories)` : ''}`], ['Final price', s.final_cents !== null ? exact(s.final_cents) : null], ['Seller', s.seller_name], ['Email', s.email], ['Phone', s.phone],
              ['Address', s.address?.line1 ? [s.address.line1, s.address.city, s.address.province, s.address.postal].filter(Boolean).join(', ') : null], ['Route', s.route === 'dropoff' ? 'Drop-off' : s.route === 'pickup' ? 'Courier pickup' : 'Mail-in'],
              ['Offer sent', when(s.offered_at)], ['Offer ends', s.status === 'offered' ? when(s.expires_at) : null], ['Accepted', s.accepted_at ? `${when(s.accepted_at)}${s.accepted_by === 'seller' ? ', online by the seller' : ', by staff'}` : null],
              ['Bill of sale', s.signed ? <>Signed by {s.signed.name}, {stop(when(s.signed.at))} {s.token ? <a href={`/sale/${s.token}/bill-of-sale`}>Certified copy (PDF)</a> : null}</> : s.accepted_at ? <Badge tone="warm">not signed yet</Badge> : null],
              ['ID check', s.accepted_at ? <Badge tone={s.identity === 'approved' ? 'ok' : s.identity === 'rejected' ? 'bad' : 'warm'}>{s.identity === 'none' ? 'no ID yet' : s.identity}</Badge> : null],
              ['Label', s.tracking ? `${s.carrier}, ${s.tracking}` : null], ['Drop-off', when(s.dropoff_at)], ['Label sent', s.tracking ? when(s.steps.find((x) => x.step === 'label')?.at) : null], ['Received', when(s.received_at)], ['Inspected', when(s.inspected_at)], ['Sent back', when(s.steps.find((x) => x.step === 'returned')?.at)], ['Final offer reason', s.final_offer_reason],
              ['Return', s.return_reason ? `${s.return_reason}${s.return_due_by ? `, due ${shortDay(s.return_due_by)}` : ''}${s.return_tracking ? `, tracking ${s.return_tracking}` : ''}` : null], ['Paid', when(s.paid_at)], ['Cancelled because', s.cancelled_reason],
              ['Payout method', s.payout_method ? PAY[s.payout_method] ?? s.payout_method : null], ['Payout details', s.payout_detail], ['Seller page', s.token ? <a key="sp" href={`/sale/${s.token}`}>Open the seller's page</a> : null], ['Name before', s.renamed ? `${s.renamed.old}, changed ${when(s.renamed.at)}` : null],
              ['Same request', s.same_request.length ? <>{s.same_request.map((o, i) => <span key={o.id}>{i ? ', ' : ''}<Link href={`/staff/sales/${o.id}`}>{o.code}</Link> ({STATUS[o.status] ?? o.status})</span>)}</> : null], ['Lead', s.lead_id && sales ? <Link href={`/staff/leads/${s.lead_id}`}>Open the lead</Link> : null],
              ['Seller view', admin && s.seller_id ? <Link href={`/admin/sellers/${s.seller_id}`}>See the portal as this seller (read only)</Link> : null]]} />
          </Card>
          {finance && s.payouts.length ? <Card title="Payouts"><Table caption="Payouts" rows={s.payouts} cols={[{ head: 'Kind', cell: (y) => y.kind }, { head: 'Amount', num: true, cell: (y) => exact(y.amount_cents) }, { head: 'Status', cell: (y) => <>{y.status}{y.needs_approval && y.status === 'ready' ? ' (needs approval)' : ''}</> }, { head: 'Reference', cell: (y) => y.reference ?? y.fail_reason ?? '' }]} />
            <p className="pm" style={{ marginTop: '.5rem' }}><Link href="/staff/payouts">Open payouts</Link></p></Card> : null}
          {s.certificate && (intake || finance) ? <Card title="Data-wipe certificate" warn={s.certificate.waiting > 0}>
            {s.certificate.ready && s.certificate.code ? <p className="pm">Issued {stop(when(s.certificate.issued_at))} Code <b>{s.certificate.code}</b>. <Link href={`/certificate/${s.certificate.code}`} target="_blank">Open the public check</Link>{s.token ? <>. <a href={`/sale/${s.token}/certificate`} target="_blank" rel="noopener">Open the certificate (PDF)</a></> : null}</p>
              : <p className="pm">{s.certificate.waiting ? `Not issued. ${s.certificate.waiting === 1 ? 'One bought device has' : `${s.certificate.waiting} bought devices have`} no record of how it was erased. Record it under Devices; the seller then gets the certificate by email.` : 'Not issued: no device on this sale is recorded as erased.'}</p>}</Card> : null}
          {s.sign_again || s.replaced.length || maySignAgain(me.role, s) ? <Card id="bill" title="Bill of sale" warn={!!s.sign_again}>
            {s.sign_again ? <p className="pm" data-testid="sign-again-open"><b>Waiting for a new signature</b> since {stop(when(s.sign_again.asked_at))} {s.sign_again.by ? `Asked by ${s.sign_again.by}. ` : ''}Nothing is paid before the seller signs. Why: {stop(s.sign_again.reason)}</p>
              : s.signed ? <p className="pm">Signed by {s.signed.name}, {stop(when(s.signed.at))}</p> : null}
            {s.replaced.length ? <ul>{s.replaced.map((r) => <li key={r.id} className="pm" style={{ padding: '.3rem 0' }}>Replaced {when(r.replaced_at)}: signed by {r.name}, {stop(when(r.signed_at))} {stop(r.reason)}{s.token && (sales || finance) ? <> <a href={`/sale/${s.token}/bill-of-sale?copy=${r.id}`} target="_blank" rel="noopener">Open the earlier copy (PDF)</a></> : null}</li>)}</ul> : null}
            {maySignAgain(me.role, s) ? s.sign_again ? <ActForm call="staff_do" name="sale_sign_again" hidden={{ id }} label="Send the link again" done="Sent." />
              : <details style={{ marginTop: '.5rem' }}><summary className="pl" style={{ cursor: 'pointer' }}>Ask for a new signature</summary><ActForm call="staff_do" name="sale_sign_again" hidden={{ id }} label="Ask the seller to sign again" done="Sent. The sale waits for the new signature." confirm="Ask the seller to sign the bill of sale again? The payout waits until they do.">
                <label className="pl" htmlFor="sa-why">What is wrong with the signed copy? The seller reads this.</label><input id="sa-why" name="reason" className="pi" maxLength={300} required /></ActForm></details> : null}</Card> : null}
          <Card title="Files">{s.documents.length ? <ul>{s.documents.map((d) => <li key={d.id} className="pm"><a href={`/files/${d.id}`} target="_blank" rel="noopener">{DOC[d.kind] ?? d.kind}</a>, {when(d.at)}</li>)}</ul> : <p className="pm">No files yet.</p>}</Card>
          {intake || finance ? <SaleMedia saleId={id} photos={s.documents} intake={intake} /> : null}
          <Card title="Notes (staff only)">
            <ActForm call="staff_do" name="sale_note_add" hidden={{ id }} label="Add note" done="Saved."><label className="sr-only" htmlFor="n-body">Note</label><textarea id="n-body" name="body" rows={2} className="pi" maxLength={2000} /></ActForm>
            {s.notes.length ? <ul style={{ marginTop: '.5rem' }}>{s.notes.map((n) => <li key={n.id} className="pm" style={{ padding: '.3rem 0' }}><b>{n.author ?? 'Staff'}</b> {when(n.at)}<br />{n.body}</li>)}</ul> : null}
          </Card>
          {sales && person ? <Card title="Everything with this seller"><details><summary>Messages, updates and visits</summary><History person={person} /></details></Card> : null}
          <Card title="History"><ul>{s.history.map((h) => <li key={h.at + h.to} className="pm">{historyLine(h, STATUS)}</li>)}</ul></Card>
          {intake || sales ? <StepFixes id={id} steps={s.steps} fixes={s.step_fixes} /> : null}
          {sales && cancellable ? <Card title="Cancel"><ActForm call="staff_do" name="offer_withdraw" hidden={{ id }} label="Cancel this sale" variant="danger" confirm="Cancel this sale? The seller is told."><label className="pl" htmlFor="x-reason">Reason (the seller reads this)</label><input id="x-reason" name="reason" className="pi" maxLength={300} /></ActForm></Card> : null}
          {admin && paid ? <Card title="Correction after payout"><ActForm call="admin_do" name="payout_correct" hidden={{ sale_id: id }} label="Record a correction" done="Recorded. A second person approves it."><label className="pl" htmlFor="pc-a">Amount in dollars (minus for money to recover)</label><input id="pc-a" name="$:amount_cents" className="pi" style={{ width: '8rem' }} /><label className="pl" htmlFor="pc-n">Reason</label><input id="pc-n" name="note" className="pi" maxLength={300} /></ActForm></Card> : null}
        </div>
      </div>
    </>
  );
}
