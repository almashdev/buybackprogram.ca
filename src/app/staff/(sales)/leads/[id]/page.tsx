import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActForm } from '@/features/portal/Act';
import { KIND, what, type Lead } from '@/features/portal/leads';
import { Badge, Card, Head, Kv, cad, when } from '@/features/portal/ui';
import { ask, requireSales } from '@/server/staff';

type Full = Lead & { message: string | null; quote: { unit_price_cents: number; quantity: number; valid_until: string; expired: boolean; carrier_locked: boolean } | null; notes: Array<{ id: string; body: string; kind: string; at: string; author: string | null }> };
interface Script { kind: 'situation' | 'faq'; code: string; title: string; body: { steps?: string[]; a?: string } }
export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSales();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [l, scripts] = await Promise.all([ask<Full | null>('staff_read', 'lead_get', { id }), ask<Script[]>('staff_read', 'call_scripts')]);
  if (!l) notFound();
  const open = !['won', 'lost', 'spam'].includes(l.status);
  const full = l.phone && !l.phone.includes('•');
  return (
    <>
      <Head title={`${KIND[l.kind] ?? 'Lead'}: ${l.name ?? 'No name'}`} purpose={what(l) || undefined}>
        {open && !l.owner_id ? <ActForm call="staff_do" name="lead_claim" hidden={{ id }} label="Claim this lead" variant="primary" done="It is yours." /> : null}
        {open && l.mine ? <ActForm call="staff_do" name="lead_release" hidden={{ id }} label="Release to the pool" /> : null}
        {open ? <ActForm call="staff_do" name="lead_hold" hidden={{ id }} label="Hold: I am on a call" done="Held for you." /> : null}
      </Head>
      <div className="pgrid">
        <div>
          <Card title="Request">
            <Kv rows={[['Received', when(l.created_at)], ['Status', <>{l.status} {l.held_by_other ? <Badge tone="warm">held for a colleague on a call</Badge> : null}</>], ['Held by', l.owner_name ?? 'Open pool'], ['Next step', l.next_step],
              ['Phone', l.phone ? <>{l.phone} {full ? <><a className="pb" href={`tel:${l.phone}`}>Call</a> <a className="pb" href={`sms:${l.phone}`}>Text</a></> : <span className="pm">Claim the lead to see the number</span>}</> : null], ['Email', l.email],
              ['Device', what(l)], ['Quote', l.quote ? `${cad(l.quote.unit_price_cents)}${l.quote.quantity > 1 ? ` each, ${l.quote.quantity} devices` : ''}, held until ${when(l.quote.valid_until)}${l.quote.carrier_locked ? ', carrier locked' : ''}` : null],
              ['Route', l.device.route === 'dropoff' ? 'Drop-off' : l.device.route === 'mail' ? 'Mail-in' : null], ['Message', l.message], ['Intent', `${l.intent_level} (${l.intent_score})`],
              ['Came from', [l.utm.source ? `${l.utm.source} / ${l.utm.medium ?? ''}` : null, l.referrer, l.heard_from ? `said: ${l.heard_from}` : null].filter(Boolean).join(' · ') || 'Direct'], ['Page', l.path],
              ['First reply', l.first_reply_at ? when(l.first_reply_at) : l.first_reply_due_at ? `due ${when(l.first_reply_due_at)}` : null], ['Visitor history', l.visitor ? <Link href={`/staff/visitors?vid=${l.visitor}`}>See what they looked at</Link> : null], ['Closed because', l.outcome_reason]]} />
          </Card>
          <Card title="Log a contact or a note">
            <ActForm call="staff_do" name="lead_note_add" hidden={{ id }} label="Save" done="Logged.">
              <label className="pl" htmlFor="kind">What was it?</label>
              <select id="kind" name="kind" className="pi" defaultValue={l.has_phone && !l.first_reply_at ? 'call' : 'note'}><option value="call">Call</option><option value="email">Email</option><option value="text">Text</option><option value="note">Note only</option></select>
              <label className="pl" htmlFor="body">Note</label><textarea id="body" name="body" className="pi" rows={3} maxLength={2000} />
            </ActForm>
            {l.has_phone && !l.first_reply_at ? <p className="pm" style={{ marginTop: '.5rem' }}>Call first: this seller left a phone number.</p> : null}
          </Card>
          <Card title="History">{l.notes.length ? <ul>{l.notes.map((n) => <li key={n.id} className="pm" style={{ padding: '.4rem 0', borderBottom: '1px solid var(--p-line)' }}><b>{n.kind}</b> {when(n.at)} {n.author ? `by ${n.author}` : ''}<br />{n.body}</li>)}</ul> : <p className="pm">No contact logged yet.</p>}</Card>
        </div>
        <div>
          {open ? <Card title="Status">
            <ActForm call="staff_do" name="lead_set_status" hidden={{ id }} label="Update status">
              <label className="pl" htmlFor="status">Status</label>
              <select id="status" name="status" className="pi" defaultValue={l.status}>{['new', 'contacted', 'qualified', 'quoted', 'won', 'lost', 'spam'].map((s) => <option key={s}>{s}</option>)}</select>
              <label className="pl" htmlFor="reason">Reason (needed for lost)</label><input id="reason" name="reason" className="pi" maxLength={300} />
            </ActForm>
          </Card> : null}
          <Card title="Call helper">
            <p className="pm" style={{ marginBottom: '.5rem' }}>Greet with your own name. Do not say a business name first.</p>
            {scripts.map((s) => <details key={s.code} style={{ padding: '.4rem 0', borderBottom: '1px solid var(--p-line)' }}><summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: '.875rem' }}>{s.title}</summary>
              {s.body.steps ? <ol style={{ listStyle: 'decimal', paddingLeft: '1.2rem' }} className="pm">{s.body.steps.map((x) => <li key={x}>{x}</li>)}</ol> : <p className="pm">{s.body.a}</p>}</details>)}
          </Card>
        </div>
      </div>
    </>
  );
}
