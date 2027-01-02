import { useState } from 'react';
import { Disclosure, H1, P, Row, Screen, ListSearch, Button, Card, Sheet } from '../../../ui';
import { useNav } from '../../../nav';
import type { ScreenProps } from '../../types';
import { Checklist } from '../../Checklist';
import { ActionForm, Chips, Kv, Load, Pulled, Section, Tone, useLoad, useSettled, type ActionDef } from './kit';
import { STATUS, exact, day, when } from './logic';
import { MultiPhoto } from '@almash/kit/native-app/upload-parts';
import { later, salePhotos, useArrived } from '../../../uploads';
import { LabelAdd, SaleFiles, SaleMedia, type Media, type SaleDoc } from './files';
import { PersonHistory } from './inbox';
import { BulkDesk, type Bulk } from './bulk';
import { readyState, type ReadyLine } from '@almash/kit/ready/model';

/* eslint-disable @typescript-eslint/no-explicit-any */
type R = Record<string, any>;
const TONE: Record<string, 'ok' | 'warm' | 'bad' | 'muted'> = { paid_out: 'ok', closed: 'ok', inspected: 'ok', final_offer_accepted: 'ok', accepted: 'ok', offered: 'warm', final_offer_sent: 'warm', received: 'warm', return_due: 'bad', expired: 'muted', declined: 'muted', cancelled: 'muted' };
const VIEWS: Array<[string, string]> = [['offers', 'Offers out'], ['coming', 'On their way'], ['here', 'With us'], ['done', 'Paid'], ['ended', 'Ended']];

/** /staff/sales: every sale from offer to payout. Search by code, device or seller; start a walk-in sale. */
export function StaffSales({ query }: ScreenProps) {
  const [view, setView] = useState(VIEWS.some(([v]) => v === query.view) ? query.view! : 'offers'); const [typed, setTyped] = useState(''); const q = useSettled(typed.trim()); const [walk, setWalk] = useState(false);
  const s = useLoad<{ rows: R[]; counts: R; walk_in: ActionDef | null }>(`/staff/sale-desk?view=${view}${q ? `&q=${encodeURIComponent(q)}` : ''}`, 30000); const { open } = useNav();
  return (
    <Load s={s}>{(d) => (
      <>
        <Pulled data={d.rows} keyOf={(r) => r.id} reload={s.reload} searchLabel="Search by code, device or seller" empty={{ title: 'No sales at this stage.' }}
          actions={[...(d.walk_in ? [{ id: 'new', label: 'Walk-in' }] : []), { id: 'offers', label: 'Offers out' }]} onAction={(id) => { if (id === 'new') setWalk(true); else setView(id); }}
          header={<><H1>Sales</H1><P quiet>From offer to payout. Each one shows what happens next.</P><ListSearch label="Search by code, device or seller" value={typed} onChange={setTyped} />
            <Chips value={view} onPick={setView} items={VIEWS.map(([v, l]) => ({ id: v, label: l, n: d.counts[v] ?? 0 }))} />
            
            {d.walk_in ? <Button kind="quiet" title="Walk-in sale" onPress={() => setWalk(true)} /> : null}</>}
          render={(r) => <Card onPress={() => open(`/staff/sales/${r.id}`)}>
            <Row title={`${r.code}: ${r.title}`} detail={[r.seller_name, r.next, `Updated ${when(r.updated_at)}`].filter(Boolean).join(' · ')} trailing={exact(r.final_cents ?? r.offer_cents)} />
            <Tone tone={TONE[r.status] ?? 'muted'}>{STATUS[r.status] ?? r.status}</Tone>{r.owner_name ? <P quiet>{`Sales owner ${r.owner_name}`}</P> : null}</Card>} />
        {d.walk_in ? <Sheet open={walk} onClose={() => setWalk(false)} title="Walk-in sale"><P quiet>For a seller at the counter. Makes the offer; the seller then signs on this screen or on their phone from the sale page.</P>
          <ActionForm a={d.walk_in} quiet onDone={() => { setWalk(false); s.reload(); }} /></Sheet> : null}
      </>
    )}</Load>
  );
}

/** One full stop at the end: "3:05 p.m." stays as it is. */
const stop = (x: string) => (/[.!?]$/.test(x) ? x : `${x}.`);
const WIPE: Record<string, string> = { factory_reset: 'Factory reset, checked', drive_erased: 'Drive erased', destroyed: 'Destroyed' };
const READY: Record<string, string> = { back_up: 'backed up', sign_out: 'signed out of accounts', erase: 'erased', sim: 'SIM card out', pack: 'packed' };
const PAY: Record<string, string> = { etransfer: 'Interac e-Transfer', cash: 'Cash', cheque: 'Cheque', bank: 'Bank transfer', store_credit: 'Store credit' };
/** Good to go or Not yet before the next step at the bench: the website's list. Only a line with a page of its own gets a button; the rest is below on this screen. */
function ReadyNow({ r, intake, go }: { r: { what: string; lines: ReadyLine[] }; intake: boolean; go: (path: string) => void }) {
  const s = readyState(r.lines, r.what);
  return (
    <Section title={s.title} warn={!s.good}>
      <P>{s.line}</P>
      {s.missing.map((l) => <Card key={l.key}><P>{l.label}</P>{l.hint ? <P quiet>{l.hint}</P> : null}{l.who ? <P quiet>{`Waiting for ${l.who}`}</P> : null}{intake && !l.who && l.href?.startsWith('/') ? <Button kind="quiet" title={l.act ?? 'Open'} onPress={() => go(l.href!)} /> : null}</Card>)}
      {s.extra.length ? <P quiet>{`Good to do too: ${s.extra.map((l) => l.label).join(', ')}.`}</P> : null}
      {s.done.length ? <P quiet>{`Done: ${s.done.map((l) => l.label).join(', ')}.`}</P> : null}
    </Section>
  );
}
/** Set a wrong step right: the words and forms come from the server, as on the website's sale page. */
interface StepFix { title: string; intro: string | null; stays: string | null; fixes: string[]; acts: ActionDef[] }
interface SaleData { step_fix?: StepFix | null; bulk: Bulk | null; media: Media; upload: { intake_photo: boolean; label: boolean }; checks?: Array<{ key: string; severity: string; message: string; fix: string; acts: ActionDef[] }>; checks_remind?: ActionDef | null; reach_notes?: string[]; sale: R; bill_url: string | null; replaced_urls?: Record<string, string>; certificate_url?: string | null; evidence: { missing_count: number; devices: R[] } | null; role: string; actions: ActionDef[]; device_actions: Record<string, ActionDef[]>; test_link: boolean }
/** /staff/sales/[id]: one sale for every role. Each role gets the actions that are its own; the database enforces the same split. */
export function StaffSale({ params }: ScreenProps) {
  const id = params.id ?? ''; const s = useLoad<SaleData>(`/staff/sale-desk/${encodeURIComponent(id)}`, 30000); const { open, openPdf } = useNav(); useArrived(s.data?.sale.id ?? 'none', s.reload);
  return (
    <Load s={s}>{(d) => {
      const x = d.sale, act = (...n: string[]) => d.actions.filter((a) => n.includes(a.name)), done = () => s.reload();
      const admin = d.role === 'admin', fin = admin || d.role === 'finance', intake = admin || d.role === 'intake', sales = admin || d.role === 'sales';
      const addr = x.address?.line1 ? [x.address.line1, x.address.city, x.address.province, x.address.postal].filter(Boolean).join(', ') : null;
      return (
        <Screen>
          <H1>{`${x.code}: ${x.title}`}</H1>
          <Tone tone={TONE[x.status] ?? 'muted'}>{STATUS[x.status] ?? x.status}</Tone>{x.next ? <P quiet>{`Next: ${x.next}.`}</P> : null}
          {d.checks?.length ? <Section title={d.checks.some((i) => i.severity === 'blocking') ? 'Fix before going on' : 'Please check'} warn>
            {d.checks.map((i) => <Card key={i.key}><P>{`${i.severity === 'blocking' ? 'Must fix: ' : ''}${i.message}`}</P><P quiet>{i.fix}</P>{i.acts.map((a) => <ActionForm key={a.name} a={a} quiet onDone={done} />)}</Card>)}
            {d.checks_remind ? <ActionForm a={d.checks_remind} quiet onDone={done} /> : null}</Section> : null}
          {x.ready ? <ReadyNow r={x.ready} intake={intake} go={open} /> : null}
          {act('offer_send', 'offer_resend').map((a) => <ActionForm key={a.name} a={a} quiet onDone={done} />)}
          {d.bulk ? <BulkDesk b={d.bulk} done={done} /> : null}
          {act('label_set', 'dropoff_set', 'intake_receive').length ? <Section title="Get the device here"><P quiet>{x.ready_steps?.length ? `The seller has ticked: ${x.ready_steps.map((k: string) => READY[k] ?? k).join(', ')}.` : 'The seller has not ticked any get-ready step yet.'}</P>{act('label_set', 'dropoff_set', 'intake_receive').map((a) => <ActionForm key={a.name} a={a} onDone={done} />)}{d.upload.label ? <LabelAdd sale={x.id} /> : null}{x.dropoff_address ? <P quiet>{`Address sent to the seller: ${x.dropoff_address}`}</P> : <P quiet>Set the drop-off address in Admin, Settings first.</P>}</Section> : null}
          {x.devices.length ? <Section title={x.status === 'received' ? 'Inspect and grade' : 'Devices'}>
            {x.devices.map((v: R) => (
              <Card key={v.id}>
                <P>{`${x.devices.length > 1 ? `${v.n}. ` : ''}${v.model_name}${v.storage ? `, ${v.storage}` : ''}`}</P>
                <P quiet>{`Described as ${v.quoted_condition}, offered ${exact(v.unit_cents)}`}{v.missing ? '. Not in the shipment.' : ''}</P>
                {v.graded_at && !v.missing ? <><Kv rows={[['Graded', `${v.graded_condition}${v.graded_by ? `, by ${v.graded_by}` : ''}`], ['IMEI', v.imei], ['Serial', v.serial], ['Lock', String(v.lock_state).replace('_', ' ')], ['Erased', v.wipe_method ? `${WIPE[v.wipe_method] ?? v.wipe_method}${v.wiped_by ? `, by ${v.wiped_by}` : ''}, ${when(v.wiped_at)}` : v.wiped ? 'yes, but not how' : 'not yet'], ['IMEI check', v.imei_check], ['Price for this grade', v.final_unit_cents === null ? (x.status === 'received' ? 'No table price. Enter the final offer below.' : 'No table price') : exact(v.final_unit_cents)]]} />{v.note ? <P quiet>{v.note}</P> : null}{v.imei_check_note ? <P quiet>{v.imei_check_note}</P> : null}</> : null}
                {v.self_test ? <P quiet>{`Seller's own test${v.self_test.status === 'done' ? '' : ' (not finished)'}: ${v.self_test.pass} passed, ${v.self_test.fail} failed, ${v.self_test.skipped} skipped.`}</P> : null}
                {v.accessory_cut_cents ? <P quiet>{`Accessories promised and not in the box: ${exact(v.accessory_cut_cents)} less.`}</P> : null}
                {d.test_link && intake && v.test_needed ? <Button title={v.test_done ? 'Open the device test' : 'Test this device'} onPress={() => open(`/staff/sales/${x.id}/test/${v.id}`)} /> : null}
                {!intake && v.test_done ? <P quiet>The device test is on file.</P> : null}
                {d.upload.intake_photo && !v.missing ? <MultiPhoto {...salePhotos(x.id, v.id)} label="Photos of this device" /> : null}
                {(d.device_actions[v.id] ?? []).some((a) => a.name === 'intake_grade') && x.grades?.length ? <Disclosure title="Show the written checklist">{x.grades.map((g: R) => <P key={g.id} quiet>{`${g.label}: ${(g.checklist ?? []).join('; ')}`}</P>)}</Disclosure> : null}
                {(d.device_actions[v.id] ?? []).map((a) => <ActionForm key={a.name} a={a} onDone={done} />)}
              </Card>))}
            {d.upload.intake_photo ? <><MultiPhoto {...salePhotos(x.id)} label="Inspection photos" /><P quiet>{`${x.documents.filter((f: R) => f.kind === 'intake_photo').length} inspection photo${x.documents.filter((f: R) => f.kind === 'intake_photo').length === 1 ? '' : 's'} saved.${x.documents.some((f: R) => f.kind === 'intake_photo') ? '' : ' At least one is needed.'}`}</P></> : null}
            {act('intake_finish').map((a) => <ActionForm key={a.name} a={a} onDone={done} later={(body) => later({ id: x.id, path: '/staff/desk/act', body, waits: [`sale:${x.id}:`, `check:${x.id}:`], label: `Inspection of ${x.code}`, href: `/staff/sales/${x.id}` })} />)}
          </Section> : null}
          {d.evidence && d.evidence.devices.length ? <Section title="Evidence for each price change" warn={d.evidence.missing_count > 0}>
            <P quiet>Every device paid less than offered needs photos of that device, what was found, the IMEI check and the lock check. The inspection cannot finish until each one has it.</P>
            {d.evidence.devices.map((e) => <P key={e.device_id}>{`${e.n}. ${e.model_name}: ${exact(e.deduction_cents)} less (${e.quoted} described, ${e.graded} found). Photos ${e.photos} of ${e.photos_needed}. IMEI check ${e.imei_check}. Lock: ${String(e.lock_state).replace('_', ' ')}.${e.note ? ` Found: ${e.note}` : ''} ${e.missing.length ? `Needs ${e.missing.join(', ')}.` : 'Complete.'}`}</P>)}</Section> : null}
          {act('return_ship').map((a) => <Section key={a.name} title="Send it back" warn><ActionForm a={a} quiet onDone={done} /></Section>)}
          <Section title="Sale"><Kv rows={[['Offer', `${exact(x.offer_cents)}${x.bonus_cents ? ` (includes ${exact(x.bonus_cents)} for accessories)` : ''}`], ['Final price', x.final_cents !== null ? exact(x.final_cents) : null], ['Seller', x.seller_name], ['Name before', x.renamed ? `${x.renamed.old}, changed ${when(x.renamed.at)}` : null], ['Email', x.email], ['Phone', x.phone], ['Address', addr],
            ['Route', x.route === 'dropoff' ? 'Drop-off' : x.route === 'pickup' ? 'Courier pickup' : 'Mail-in'], ['Offer sent', when(x.offered_at)], ['Offer ends', x.status === 'offered' ? when(x.expires_at) : null], ['Accepted', x.accepted_at ? `${when(x.accepted_at)}${x.accepted_by === 'seller' ? ', online by the seller' : ', by staff'}` : null],
            ['Bill of sale', x.signed ? `Signed by ${x.signed.name}, ${when(x.signed.at)}` : x.accepted_at ? 'not signed yet' : null], ['ID check', x.accepted_at ? (x.identity === 'none' ? 'no ID yet' : x.identity) : null], ['Label', x.tracking ? `${x.carrier}, ${x.tracking}` : null], ['Drop-off', when(x.dropoff_at)], ['Received', when(x.received_at)], ['Inspected', when(x.inspected_at)],
            ['Final offer reason', x.final_offer_reason], ['Return', x.return_reason ? `${x.return_reason}${x.return_due_by ? `, due ${day(x.return_due_by)}` : ''}${x.return_tracking ? `, tracking ${x.return_tracking}` : ''}` : null], ['Paid', when(x.paid_at)], ['Cancelled because', x.cancelled_reason], ['Payout method', PAY[x.payout_method] ?? x.payout_method], ['Payout details', x.payout_detail]]} />
            {d.bill_url ? <Button kind="quiet" title="Open the certified bill of sale (PDF)" onPress={() => openPdf(d.bill_url!, 'Bill of sale')} /> : null}
            {admin && x.seller_id ? <Button kind="quiet" title="See the portal as this seller" onPress={() => open(`/admin/sellers/${x.seller_id}`)} /> : null}
            {x.lead_id && sales ? <Button kind="quiet" title="Open the lead" onPress={() => open(`/staff/leads/${x.lead_id}`)} /> : null}
            </Section>
          {x.sign_again || x.replaced?.length || act('sale_sign_again').length ? <Section title="Bill of sale" warn={!!x.sign_again}>
            {x.sign_again ? <P>{`Waiting for a new signature since ${stop(when(x.sign_again.asked_at))} ${x.sign_again.by ? `Asked by ${x.sign_again.by}. ` : ''}Nothing is paid before the seller signs. Why: ${stop(x.sign_again.reason)}`}</P> : null}
            {(x.replaced ?? []).map((r: R) => <Card key={r.id}><P quiet>{`Replaced ${when(r.replaced_at)}: signed by ${r.name}, ${stop(when(r.signed_at))} ${stop(r.reason)}`}</P>{d.replaced_urls?.[r.id] && (sales || fin) ? <Button kind="quiet" title="Open the earlier copy (PDF)" onPress={() => openPdf(d.replaced_urls![r.id]!, 'Earlier copy, replaced')} /> : null}</Card>)}
            {act('sale_sign_again').map((a) => <ActionForm key={a.label} a={a} onDone={done} />)}</Section> : null}
          {x.same_request?.length ? <Section title="Same request">{x.same_request.map((o: R) => <Row key={o.id} title={`${o.code}: ${STATUS[o.status] ?? o.status}`} onPress={() => open(`/staff/sales/${o.id}`)} />)}</Section> : null}
          <Section title="Messages with the seller">
            {x.messages.length ? x.messages.map((m: R) => <P key={m.id}>{`${m.sender === 'seller' ? 'Seller' : m.staff ?? 'Staff'} ${when(m.at)}: ${m.body}`}</P>) : <P quiet>No messages yet.</P>}
            {(x.texts ?? []).map((t: R, k: number) => <P key={`${k}${t.at}`}>{`Text by ${t.by} ${when(t.at)} (${t.status === 'fell_back' ? 'went by email instead' : t.status}): ${t.body}`}</P>)}
            {act('sale_message_send', 'sale_text_send').map((a) => <ActionForm key={a.name} a={a} onDone={done} />)}
            {(d.reach_notes ?? []).map((n) => <P key={n} quiet>{n}</P>)}
            {act('sale_contact_set').map((a) => <ActionForm key={a.name} a={a} onDone={done} quiet />)}
            {x.person_only ? <P quiet>Only a person writes to this seller: no reminders, marketing, automatic texts or agents. Emails about a step they took still go.</P> : null}
            {act('seller_person_only').map((a) => <ActionForm key={a.name} a={a} onDone={done} quiet />)}
            {sales && x.messages.length ? <Button kind="quiet" title="Open the conversation" onPress={() => open(`/staff/inbox?c=sale:${x.id}`)} /> : null}
            {sales && (x.seller_id || x.lead_id) ? <Disclosure title="Everything with this seller"><PersonHistory person={x.seller_id ? `seller:${x.seller_id}` : `lead:${x.lead_id}`} /></Disclosure> : null}
          </Section>
          {fin && x.payouts?.length ? <Section title="Payouts">{x.payouts.map((y: R, i: number) => <Row key={y.id ?? i} title={`${y.kind}: ${exact(y.amount_cents)}`} detail={`${y.status}${y.needs_approval && y.status === 'ready' ? ' (needs approval)' : ''}${y.reference || y.fail_reason ? ` · ${y.reference ?? y.fail_reason}` : ''}`} />)}<Button kind="quiet" title="Open payouts" onPress={() => open('/staff/payouts')} /></Section> : null}
          {act('payout_correct').length ? <Section title="Correction after payout"><P quiet>For money that must be paid or taken back after a payout. A second person approves it.</P>{act('payout_correct').map((a) => <ActionForm key={a.name} a={a} quiet onDone={done} />)}</Section> : null}
          {x.certificate && (intake || fin) ? <Section title="Data-wipe certificate" warn={x.certificate.waiting > 0}>
            {x.certificate.ready && x.certificate.code ? <><P>{`Issued ${stop(when(x.certificate.issued_at))} Code ${x.certificate.code}.`}</P>{d.certificate_url ? <Button kind="quiet" title="Open the certificate (PDF)" onPress={() => openPdf(d.certificate_url!, 'Data-wipe certificate')} /> : null}<Button kind="quiet" title="Open the public check" onPress={() => open(`/certificate/${x.certificate.code}`)} /></>
              : <P quiet>{x.certificate.waiting ? `Not issued. ${x.certificate.waiting === 1 ? 'One bought device has' : `${x.certificate.waiting} bought devices have`} no record of how it was erased. Record it under Devices; the seller then gets the certificate by email.` : 'Not issued: no device on this sale is recorded as erased.'}</P>}</Section> : null}
          <SaleFiles docs={x.documents as SaleDoc[]} />
          {intake || fin ? <SaleMedia m={d.media} done={done} /> : null}
          <Section title="Notes (staff only)">{act('sale_note_add').map((a) => <ActionForm key={a.name} a={a} quiet onDone={done} />)}{x.notes.map((n: R) => <P key={n.id}>{`${n.author ?? 'Staff'} ${when(n.at)}: ${n.body}`}</P>)}</Section>
          {d.step_fix ? <Section title={d.step_fix.title}>{d.step_fix.intro ? <P quiet>{d.step_fix.intro}</P> : null}{d.step_fix.stays ? <P>{d.step_fix.stays}</P> : null}
            {d.step_fix.acts.map((a) => <ActionForm key={`${a.name}${a.values.step ?? ''}`} a={a} quiet onDone={done} />)}{d.step_fix.fixes.map((f) => <P key={f} quiet>{f}</P>)}</Section> : null}
          <Section title="History">{x.history.map((h: R, k: number) => <P key={`${k}${h.at}`}>{`${when(h.at)}: ${h.undone ? `${STATUS[h.undone] ?? h.undone} undone, back to ${(STATUS[h.to] ?? h.to).toLowerCase()}` : STATUS[h.to] ?? h.to} (${h.by})`}</P>)}</Section>
          {act('offer_withdraw').map((a) => <Section key={a.name} title="Cancel"><ActionForm a={a} quiet onDone={done} /></Section>)}
        </Screen>
      );
    }}</Load>
  );
}

/** /staff/sales/[id]/test/[device]: the intake checklist for one device (the same checklist the Intake tool uses). */
export function StaffDeviceTest(p: ScreenProps) {
  return <Checklist {...p} />;
}
