import { exact } from '@/lib/cad';
import { nearDay } from '@/lib/dates';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ActForm } from '@/features/portal/Act';
import { Badge, Card, Head, Kv, Table, when } from '@/features/portal/ui';
import { PrintButton } from '@/features/portal/PrintButton';
import { ask, requireStaff } from '@/server/staff';
import { KIND, REASON } from '@/features/portal/disputes';

type J = Record<string, unknown>;
interface Pack { dispute: { id: string; number: string; kind: string; reason: string; amount_cents: number; status: string; respond_by: string; claim: string; provider_ref: string | null; outcome_note: string | null; ref: string | null };
  letter: string; sale: (J & { id: string; code: string; title: string; offer_cents: number; final_cents: number | null; final_offer_reason: string | null }) | null;
  agreement: { kind: string; signer: string; signed_at: string; sha256: string; version: number; declarations: J; device: string | null; network_key: string | null } | null; identity: { status: string; at: string } | null;
  devices: Array<{ n: number; model: string; storage: string | null; quoted: string; graded: string | null; offered_cents: number; final_cents: number | null; note: string | null; imei: string | null; serial: string | null;
    imei_check: string; imei_check_note: string | null; imei_checked_at: string | null; lock_state: string; wiped: boolean; graded_at: string | null; graded_by: string | null }>;
  deductions: { missing_count: number } | null; photos: Array<{ id: string; kind: string; at: string; device_n: number | null; sha256: string }>; shop_item: J | null; shop_photos: Array<{ id: string }>;
  buyer: { name: string | null; email: string | null; phone: string | null; created_at: string; notes: Array<{ at: string; kind: string; body: string }> } | null;
  notices: Array<{ code: string; to: string; status: string; at: string; sent_at: string | null; provider: string | null; message_id: string | null }>; texts: Array<{ at: string; status: string; body: string; outcome: string | null }>;
  payouts: Array<{ kind: string; amount_cents: number; tip_cents: number; method: string | null; status: string; reference: string | null; sent_at: string | null; sent_by: string | null; approved_by: string | null }>;
  messages: Array<{ at: string; from: string; body: string }>; history: Array<{ at: string; from_status: string | null; to_status: string; actor: string | null }>; other_sales: Array<{ code: string; status: string; paid_at: string | null }> }

// One dispute's evidence pack: the cover letter for its reason, then every record that proves it, in the order a card
// network or a court reads them. Print or save as PDF from the browser; photos open from their links (kept, never shrunk).
export default async function Dispute({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireStaff('/staff/disputes');
  if (me.role !== 'admin' && me.role !== 'finance') redirect('/staff');
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const p = await ask<Pack | null>('staff_read', 'dispute_pack', { id });
  if (!p) notFound();
  const d = p.dispute; const sent = p.notices.filter((n) => !n.code.startsWith('staff_')); // the pack goes to a bank: our own staff mail is not evidence
  return (
    <>
      <Head title={`Dispute ${d.number}`} purpose={`${KIND[d.kind] ?? d.kind}: ${REASON[d.reason] ?? d.reason}. ${exact(d.amount_cents)}, answer by ${nearDay(d.respond_by)}.`}><Badge tone={d.status === 'open' ? 'warm' : d.status === 'won' ? 'ok' : 'muted'}>{d.status}</Badge> <PrintButton /></Head>
      {/* density-allow: the evidence pack is printed whole, in the order a court reads it */}
      <Card title="Their claim"><p className="pm">{d.claim}</p>{d.provider_ref ? <p className="pm">Reference: {d.provider_ref}</p> : null}</Card>
      <Card title="Cover letter"><div className="pm" style={{ whiteSpace: 'pre-wrap' }}>{p.letter}</div></Card>
      {p.sale ? <Card title={`Sale ${p.sale.code}`}><Kv rows={[['Device', p.sale.title], ['Offer accepted', exact(p.sale.offer_cents)], ['Final price', p.sale.final_cents !== null ? exact(p.sale.final_cents) : null], ['Why lower', p.sale.final_offer_reason],
        ['Offer sent', when(p.sale.offered_at as string)], ['Accepted', when(p.sale.accepted_at as string)], ['Received', when(p.sale.received_at as string)], ['Inspected', when(p.sale.inspected_at as string)], ['Final offer answered', when(p.sale.final_decided_at as string)],
        ['Paid', when(p.sale.paid_at as string)], ['Seller', p.sale.seller as string], ['Email', p.sale.email as string], ['Open the sale', <Link key="s" href={`/staff/sales/${p.sale.id}`}>Sale page</Link>]]} /></Card> : null}
      {p.agreement ? <Card title="Signed bill of sale"><Kv rows={[['Signed by', p.agreement.signer], ['Signed', when(p.agreement.signed_at)], ['Version', String(p.agreement.version)], ['Fingerprint (SHA-256)', <code key="h">{p.agreement.sha256}</code>],
        ['Declarations', Object.entries(p.agreement.declarations).filter(([, v]) => v === true).map(([k]) => k.replace(/_/g, ' ')).join(', ')], ['Signed on', p.agreement.device], ['Network key', p.agreement.network_key],
        ['ID check', p.identity ? `${p.identity.status}, ${when(p.identity.at)}` : 'none']]} /></Card> : null}
      {p.devices.length ? <Card title="Devices, grading and checks"><Table caption="Devices" list={{ tools: false }} rows={p.devices} cols={[{ head: '#', cell: (x) => x.n }, { head: 'Device', cell: (x) => `${x.model}${x.storage ? `, ${x.storage}` : ''}` },
        { head: 'Described / found', cell: (x) => `${x.quoted} / ${x.graded ?? 'not graded'}` }, { head: 'Offered / paid', cell: (x) => `${exact(x.offered_cents)} / ${x.final_cents !== null ? exact(x.final_cents) : ''}` }, { head: 'Found', cell: (x) => x.note ?? '' },
        { head: 'IMEI or serial', cell: (x) => x.imei ?? x.serial ?? '' }, { head: 'Blacklist and finance check', cell: (x) => `${x.imei_check}${x.imei_check_note ? `: ${x.imei_check_note}` : ''}${x.imei_checked_at ? `, ${when(x.imei_checked_at)}` : ''}` },
        { head: 'Lock', cell: (x) => x.lock_state.replace('_', ' ') }, { head: 'Erased', cell: (x) => (x.wiped ? 'yes' : 'no') }, { head: 'Graded', cell: (x) => `${when(x.graded_at)}${x.graded_by ? `, ${x.graded_by}` : ''}` }]} />
        {p.deductions ? <p className="pm" style={{ marginTop: '.5rem' }}>{p.deductions.missing_count ? <Badge tone="bad">evidence missing on {p.deductions.missing_count} price change(s)</Badge> : <Badge tone="ok">every price change has its evidence</Badge>}</p> : null}</Card> : null}
      {p.photos.length ? <Card title="Photos"><ul>{p.photos.map((f, i) => <li key={f.id} className="pm"><a href={`/files/${f.id}`} target="_blank" rel="noopener">{f.kind === 'intake_photo' ? 'Inspection' : 'Seller'} photo {i + 1}{f.device_n ? `, device ${f.device_n}` : ''}</a>, {when(f.at)}, SHA-256 <code>{f.sha256.slice(0, 16)}</code></li>)}</ul></Card> : null}
      {p.shop_item ? <Card title="Shop sale"><Kv rows={Object.entries(p.shop_item).map(([k, v]) => [k.replace(/_/g, ' '), k.endsWith('_cents') ? exact(v as number) : k.endsWith('_at') ? when(v as string) : String(v ?? '')])} /></Card> : null}
      {p.buyer ? <Card title="The buyer"><Kv rows={[['Name', p.buyer.name], ['Email', p.buyer.email], ['Phone', p.buyer.phone], ['First contact', when(p.buyer.created_at)]]} />{p.buyer.notes.length ? <ul>{p.buyer.notes.map((n) => <li key={n.at} className="pm">{when(n.at)} ({n.kind}): {n.body}</li>)}</ul> : null}</Card> : null}
      {p.payouts.length ? <Card title="Payouts"><Table caption="Payouts" list={{ tools: false }} rows={p.payouts} cols={[{ head: 'Kind', cell: (y) => y.kind }, { head: 'Amount', num: true, cell: (y) => exact(y.amount_cents) }, { head: 'Tip left', num: true, cell: (y) => (y.tip_cents ? exact(y.tip_cents) : '') },
        { head: 'Method', cell: (y) => y.method ?? '' }, { head: 'Status', cell: (y) => y.status }, { head: 'Reference', cell: (y) => y.reference ?? '' }, { head: 'Sent', cell: (y) => `${when(y.sent_at)}${y.sent_by ? `, ${y.sent_by}` : ''}` }, { head: 'Approved by', cell: (y) => y.approved_by ?? '' }]} /></Card> : null}
      {sent.length ? <Card title="Notices sent"><Table caption="Notices" list={{ tools: false }} rows={sent} cols={[{ head: 'Notice', cell: (n) => n.code.replace(/_/g, ' ') }, { head: 'To', cell: (n) => n.to }, { head: 'Status', cell: (n) => n.status }, { head: 'Sent', cell: (n) => when(n.sent_at) }, { head: 'Delivery id', cell: (n) => n.message_id ?? '' }]} /></Card> : null}
      {p.messages.length || p.texts.length ? <Card title="Messages and texts"><ul>{p.messages.map((m) => <li key={m.at} className="pm">{when(m.at)} {m.from}: {m.body}</li>)}{p.texts.map((t) => <li key={t.at} className="pm">{when(t.at)} text ({t.status}{t.outcome ? `, ${t.outcome}` : ''}): {t.body}</li>)}</ul></Card> : null}
      {p.history.length ? <Card title="Steps of the sale"><ul>{p.history.map((h) => <li key={h.at + h.to_status} className="pm">{when(h.at)}: {h.to_status.replace(/_/g, ' ')}{h.actor ? ` (${h.actor})` : ''}</li>)}</ul></Card> : null}
      {p.other_sales.length ? <Card title="The seller's other sales"><ul>{p.other_sales.map((o) => <li key={o.code} className="pm">{o.code}: {o.status.replace(/_/g, ' ')}{o.paid_at ? `, paid ${when(o.paid_at)}` : ''}</li>)}</ul></Card> : null}
      <Card title="Update">
        <ActForm call="staff_do" name="dispute_update" hidden={{ id: d.id }} label="Save" done="Saved.">
          <label className="pl" htmlFor="du-s">Status</label><select id="du-s" name="status" className="pi" defaultValue={d.status}>{['open', 'submitted', 'won', 'lost', 'settled', 'closed'].map((x) => <option key={x} value={x}>{x}</option>)}</select>
          <label className="pl" htmlFor="du-n">How it ended or what was sent</label><textarea id="du-n" name="note" rows={2} className="pi" maxLength={2000} defaultValue={d.outcome_note ?? ''} />
        </ActForm>
      </Card>
    </>
  );
}
