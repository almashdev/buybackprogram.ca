import { exact } from '@/lib/cad';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActForm } from '@/features/portal/Act';
import { CallButton } from '@/features/portal/CallButton';
import { KIND, SELLS, turnOf, what, type Lead, whoOf } from '@/features/portal/leads';
import { Badge, Card, Head, Kv, Table, when } from '@/features/portal/ui';
import { mayOffer, ownSales } from '@/lib/lead-sales';
import { cadExact } from '@/lib/cad';
import { STATES, type List } from '@/features/invoices/doc';
import { lineDetail, type QuoteList } from '@/lib/quote-list';
import { ask, requireSales } from '@/server/staff';
import { emailLead } from '@/features/portal/lead-email-action';
import { LeadEmailBox } from '@almash/kit/ui/lead-email-box';
import '@almash/kit/ui/lead-email.css';
import { CallResult } from '@almash/kit/leads/call';
import { nextLine } from '@almash/kit/leads';
import '@almash/kit/leads/leads.css';
import { callResult } from '@/features/portal/call-action';
import { LeadCall, type LeadCalls } from '@/features/calls/StaffCalls';

type Full = Lead & { message: string | null; ai_intent?: { readiness: string; deadline: boolean; devices: number; summary: string | null; source: string } | null; models_seen?: Array<{ slug: string; name: string; views: number }>; quote: { unit_price_cents: number; quantity: number; valid_until: string; expired: boolean; carrier_locked: boolean } | null; list?: QuoteList | null; calls: LeadCalls; notes: Array<{ id: string; body: string; kind: string; at: string; author: string | null }> };
interface Person { leads: Array<{ id: string; kind: string; status: string; created_at: string; device: string | null }>; sales: Array<{ id: string; code: string; title: string; status: string; final_cents: number; created_at: string; lead?: boolean }>; consent: string | null; models: Array<{ slug: string; name: string }> }
interface Script { kind: 'situation' | 'faq'; code: string; title: string; body: { steps?: string[]; a?: string } }
// Where the lead came from and the same person's other open leads (ported from CarmaCars release 48)
interface Source { hot?: string | null; follow_up_at?: string | null; watching?: Array<{ id: string; device: string; price_cents: number | null }>; source_channel: string | null; search_terms: string | null; landing_path: string | null; referrer: string | null; merged_into: string | null;
  duplicate_of: { id: string; name: string | null; created_at: string; status: string } | null; repeats: Array<{ id: string; name: string | null; created_at: string; status: string }> }
export default async function LeadPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ call?: string }> }) {
  const me = await requireSales();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [l, scripts, person, src, bills] = await Promise.all([ask<Full | null>('staff_read', 'lead_get', { id }), ask<Script[]>('staff_read', 'call_scripts'), ask<Person | null>('staff_read', 'lead_person', { id }),
    ask<Source | null>('staff_read', 'lead_extras', { id }).catch(() => null), ask<List>('staff_read', 'invoices', { lead: id })]);
  const own = ownSales(person?.sales);
  if (!l) notFound();
  // a lead linked under Where they came from is not linked again under The whole person
  const linked = [src?.merged_into, src?.duplicate_of?.id, ...(src?.repeats ?? []).map((x) => x.id)], leads = (person?.leads ?? []).filter((x) => !linked.includes(x.id));
  const open = !['won', 'lost', 'spam'].includes(l.status);
  const offer = mayOffer(l.status, own); // also on a closed lead whose sale ended without a purchase
  const canAnswer = open && !!l.email && offer && SELLS.includes(l.kind);
  const hidden = (l.phone_people ?? []).filter((p) => !(l.phone_unlocks ?? []).some((u) => u.staff_id === p.id));
  const full = l.phone && !l.phone.includes('•');
  const turn = turnOf(l), theirs = !!turn && !l.offered_mine && me.role !== 'admin'; // in the turn of a colleague nobody else takes it
  const next = nextLine({ status: l.status, follow_up_at: src?.follow_up_at });
  return (
    <>
      <Head title={`${KIND[l.kind] ?? 'Lead'}: ${whoOf(l)}`} purpose={what(l) || undefined}>
        {l.kind !== 'unfinished' && l.kind !== 'game' ? <Link className="pb" href={`/staff/inbox?c=lead:${id}`}>Conversation</Link> : null}
        {open && !l.owner_id && !theirs ? <ActForm call="staff_do" name="lead_claim" guide="lead-claim" hidden={{ id }} label="Claim this lead" variant="primary" done="It is yours." /> : null}
        {open && l.mine ? <ActForm call="staff_do" name="lead_release" hidden={{ id }} label="Release to the pool" /> : null}
        {open && !theirs ? <ActForm call="staff_do" name="lead_hold" hidden={{ id }} label="Hold: I am on a call" done="Held for you." /> : null}
      </Head>
      {turn ? <p className="pm" role="status" style={{ marginBottom: '1rem' }} data-testid="turn"><b>{turn}.</b> After that everybody in Sales can take it.</p> : null}
      {(await searchParams).call === 'no' ? <p className="pm" role="alert" style={{ marginBottom: '1rem' }}><b>The call result was not saved. The lead may have changed: look at its status, then try again.</b></p> : null}
      {open && l.kind === 'unfinished' ? <p className="pm" style={{ marginBottom: '1rem' }} data-testid="unfinished">They left their contact in a form and did not send it. Reach out once: say who you are, ask if something was unclear, and offer to finish it with them.</p> : null}
      <div className="pgrid">
        <div>
          {/* density-allow: one record; most cards show only when the lead has that part (a device list, a source, repeats) */}
          <Card title="Request">
            <Kv rows={[['Received', when(l.created_at)], ['Status', <>{l.status} {l.held_by_other ? <Badge tone="warm">held for a colleague on a call</Badge> : null}</>], ['Held by', l.owner_name ?? 'Open pool'], ['Next step', l.next_step],
              ['Phone', l.phone ? <>{l.phone} {full ? <><CallButton id={l.id} /></> : <span className="pm">Claim the lead to see the number</span>}</> : null],
              ['', !full && l.phone && me.role === 'sales' ? (l.phone_ask_open ? <span className="pm">You asked an Admin to show the number.</span>
                : <ActForm call="staff_do" name="lead_phone_ask" hidden={{ id }} label="Ask an Admin to show the number" done="An Admin has a to-do to show it to you." inline />) : null], ['Email', l.email ? <LeadEmailBox key="em" to={l.email} send={emailLead.bind(null, l.id)} /> : null],
              ['Device', what(l)], ['Quote', l.quote ? `${exact(l.quote.unit_price_cents)}${l.quote.quantity > 1 ? ` each, ${l.quote.quantity} devices` : ''}, held until ${when(l.quote.valid_until)}${l.quote.carrier_locked ? ', carrier locked' : ''}` : null],
              ['Route', l.device.route === 'dropoff' ? 'Drop-off' : l.device.route === 'mail' ? 'Mail-in' : null], ['Message', l.message], ['Watching the price of', (src?.watching ?? []).map((w) => `${w.device}${w.price_cents ? ` (${exact(w.price_cents)} now)` : ''}`).join('; ') || null], ['Intent', `${l.intent_level} (${l.intent_score})${l.ai_intent ? `. Read from their words: ${l.ai_intent.summary || l.ai_intent.readiness}` : ''}`], ['Looked at', (l.models_seen ?? []).map((m) => `${m.name} (${m.views})`).join(', ') || null],
              ['Came from', [l.utm.source ? `${l.utm.source} / ${l.utm.medium ?? ''}` : null, l.referrer, l.heard_from ? `said: ${l.heard_from}` : null].filter(Boolean).join(' · ') || 'Direct'], ['Page', l.path],
              ['First reply', l.first_reply_at ? when(l.first_reply_at) : l.first_reply_due_at ? `due ${when(l.first_reply_due_at)}` : null], ['Why now', src?.hot], ['Visitor history', l.visitor ? <Link href={`/staff/visitors?vid=${l.visitor}`}>See what they looked at</Link> : null], ['Closed because', l.outcome_reason]]} />
          </Card>
          {open && full ? <Card title="After the call">{next ? <p className="pm" style={{ marginBottom: '.5rem' }}>{next}.</p> : null}<CallResult id={id} act={callResult} /></Card> : null}
          {(open && l.has_phone) || l.calls.next || l.calls.open ? <Card title="Booked call" id="call"><LeadCall id={id} c={l.calls} hasEmail={!!l.has_email} open={open} /></Card> : null}
          {l.list ? <Card title={`Devices (${l.list.devices})`}><Table caption="Devices in this request" rows={l.list.lines} cols={[
            { head: 'Line', num: true, cell: (x) => x.n }, { head: 'Device', cell: (x) => <><b>{x.model_name}</b><br /><span className="pm">{lineDetail(x)}</span></> }, { head: 'Count', num: true, cell: (x) => x.quantity },
            { head: 'Each', num: true, cell: (x) => x.unit_price_cents ? <>{exact(x.unit_price_cents)}{x.expired ? <> <Badge tone="warm">past its last day</Badge></> : null}</> : <Badge tone="warm">ask us</Badge> }, { head: 'Line total', num: true, cell: (x) => x.unit_price_cents ? exact(x.unit_price_cents * x.quantity) : '' }]} />
            <p className="pm" style={{ marginTop: '.5rem' }}><b>Total quoted: {exact(l.list.total_cents)}</b>{l.list.ask_us_devices ? ` (${l.list.ask_us_devices} without a price, not in the total)` : ''}{l.list.valid_until ? `, held until ${when(l.list.valid_until)}` : ''}</p></Card> : null}
          {own.length ? <Card title={own.length > 1 ? 'Offers on this request' : 'Offer'}><ul>{own.map((x) => <li key={x.id} className="pm" data-testid="lead-sale"><Link href={`/staff/sales/${x.id}`}>{x.code}, {exact(x.final_cents)}, {x.status.replace(/_/g, ' ')}</Link>, {when(x.created_at)}</li>)}</ul>
            {offer ? <p className="pm" style={{ marginTop: '.5rem' }}>It ended without a purchase. Make a new offer below. The earlier one stays here.</p> : null}</Card> : null}
          {offer && l.kind === 'bulk' ? <Card title="Start the bulk deal">
              <p className="pm" style={{ marginBottom: '.5rem' }}>Turns this enquiry into one bulk sale for {l.company ?? 'the company'}. {l.list ? 'Their device list is filled in for you: check the flagged lines and send one offer for the lot.' : 'On the sale page you paste their device list, check the flagged lines and send one offer for the lot.'}</p>
              <ActForm call="staff_do" name="bulk_deal_create" hidden={{ lead_id: id }} label="Start the bulk deal" variant="primary" done="Started. Open it from the Offer card above." />
            </Card>
            : offer && l.kind !== 'contact' ? <Card title="Make the offer">
              <p className="pm" style={{ marginBottom: '.5rem' }}>{l.list ? 'Each device starts at the seller\'s quote, or at the price table when the quote has passed its last day. Enter a price only to change it.' : l.quote && !l.quote.expired ? `The offer starts at the seller's quote of ${exact(l.quote.unit_price_cents)}.` : 'The price comes from the price table for the model, storage and condition below.'} One open offer per request. It is saved as a draft; you send it from the sale page.</p>
              <ActForm call="staff_do" name="offer_create" guide="offer-create" hidden={{ lead_id: id }} label="Make the offer" variant="primary" go="/staff/sales">
                {l.list ? l.list.lines.map((x) => <div key={x.n} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '.35rem .75rem', borderTop: '1px solid var(--p-line)', padding: '.5rem 0' }}><label className="pl" style={{ flexBasis: '100%', margin: 0 }} htmlFor={`o-p${x.n}`}>{x.n}. {x.model_name}, {lineDetail(x)}{x.quantity > 1 ? ` x ${x.quantity}` : ''}: price for each in dollars</label><input id={`o-p${x.n}`} name={`$:price_${x.n}`} className="pi" inputMode="decimal" style={{ width: '8rem' }} placeholder={x.unit_price_cents && !x.expired ? String(x.unit_price_cents / 100) : x.unit_price_cents ? 'table price' : 'needed'} />{l.list!.lines.length > 1 ? <label className="pm"><input type="checkbox" name={`b:skip_${x.n}`} /> Leave this line out</label> : null}</div>) : null}
                {!l.quote && !l.list ? <><label className="pl" htmlFor="o-model">Model</label><select id="o-model" name="model" className="pi" defaultValue={l.device.model ?? ''}><option value="">Choose the model</option>{(person?.models ?? []).map((m) => <option key={m.slug} value={m.slug}>{m.name}</option>)}</select>
                  <label className="pl" htmlFor="o-storage">Storage (for example 128GB)</label><input id="o-storage" name="storage" className="pi" defaultValue={l.device.storage ?? ''} maxLength={8} />
                  <label className="pl" htmlFor="o-cond">Condition</label><select id="o-cond" name="condition" className="pi" defaultValue={l.device.condition ?? 'good'}><option value="like-new">Like new</option><option value="good">Good</option><option value="fair">Fair</option><option value="broken">Broken or cracked</option></select><label className="pm"><input type="checkbox" name="b:carrier_locked" /> Carrier locked</label></> : null}
                {l.list ? null : <><label className="pl" htmlFor="o-price">Price for each device in dollars (leave empty to use the quote or the table)</label><input id="o-price" name="$:unit_cents" className="pi" inputMode="decimal" style={{ width: '8rem' }} /></>}
                <label className="pm"><input type="checkbox" name="b:box" /> Original box included</label><label className="pm"><input type="checkbox" name="b:charger" /> Original charger included</label>
              </ActForm></Card> : null}
          {src ? <Card title="Where they came from">
            <Kv rows={[['Source', src.source_channel ?? 'Direct'], ['Search words', src.search_terms ?? 'not sent by the search engine'], ['Landing page', src.landing_path ? <a key="lp" href={src.landing_path} target="_blank" rel="noopener">{src.landing_path}</a> : null], ['Came from', src.referrer]]} />
            {src.merged_into ? <p className="pm" style={{ marginTop: '.5rem' }}>Merged into <Link href={`/staff/leads/${src.merged_into}`}>the other lead</Link>.</p> : null}
            {[...(src.duplicate_of ? [src.duplicate_of] : []), ...src.repeats].map((o) => <div key={o.id} style={{ marginTop: '.6rem' }}>
              <p className="pm"><Badge tone="warm">same person</Badge> <Link href={`/staff/leads/${o.id}`}>{o.name ?? 'Lead'} of {when(o.created_at)}</Link> ({o.status})</p>
              <ActForm call="staff_do" name="lead_merge" hidden={{ keep: src.duplicate_of && o.id === src.duplicate_of.id ? o.id : id, drop: src.duplicate_of && o.id === src.duplicate_of.id ? id : o.id }} label="Merge them into one lead" inline confirm="Merge these two leads? Notes and any sale move to the older one." done="Merged." />
            </div>)}
          </Card> : null}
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
          {me.role === 'admin' && l.phone && l.phone_people ? <Card title="Who sees the phone">
            <p className="pm" style={{ marginBottom: '.5rem' }}>Sales see a number in full only on a lead they hold. Show it to one person here; it is hidden again by itself when the lead goes to someone else.</p>
            {(l.phone_unlocks ?? []).map((u) => <div key={u.staff_id} className="pm" style={{ marginBottom: '.5rem' }}>Shown to {u.name} since {when(u.since)}{u.by ? ` by ${u.by}` : ''}{u.reason ? `: ${u.reason}` : ''}
              <ActForm call="admin_do" name="lead_phone_hide" hidden={{ id, to: u.staff_id }} label="Hide it again" done="Hidden." inline /></div>)}
            {hidden.length ? <ActForm call="admin_do" name="lead_phone_unlock" hidden={{ id }} label="Show the phone" done="Shown.">
              <label className="pl" htmlFor="show-to">Show it to</label><select id="show-to" name="to" className="pi" required defaultValue=""><option value="" disabled>Choose a person</option>{hidden.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
              <label className="pl" htmlFor="show-why">Reason (optional)</label><input id="show-why" name="reason" className="pi" maxLength={300} />
            </ActForm> : null}
          </Card> : null}
          {canAnswer ? <Card title="Answer by email">
            <details><summary>Ask for what is missing</summary><ActForm call="staff_do" name="lead_ask_details" hidden={{ id }} label="Send the question" done="Sent. Their answer lands on this lead.">
              <label className="pl" htmlFor="question">What do you need to know?</label><textarea id="question" name="question" className="pi" rows={3} maxLength={1000} required />
            </ActForm></details>
            <details style={{ marginTop: '.5rem' }}><summary>We cannot buy it</summary><ActForm call="staff_do" name="lead_decline" hidden={{ id }} label="Tell them and close the lead" done="Sent. The lead is closed." confirm="Email the seller that we cannot buy it, and close the lead?">
              <label className="pl" htmlFor="why">Why? The seller reads this.</label><textarea id="why" name="why" className="pi" rows={2} maxLength={500} required />
            </ActForm></details>
          </Card> : null}
          {open ? <Card title="Status">
            <ActForm call="staff_do" name="lead_set_status" hidden={{ id }} label="Update status">
              <label className="pl" htmlFor="status">Status</label>
              <select id="status" name="status" className="pi" defaultValue={l.status}>{['new', 'contacted', 'qualified', 'quoted', 'won', 'lost', 'spam'].map((s) => <option key={s}>{s}</option>)}</select>
              <label className="pl" htmlFor="reason">Reason (needed for lost)</label><input id="reason" name="reason" className="pi" maxLength={300} />
            </ActForm>
          </Card> : null}
          <Card title="The whole person">
            {person && (leads.length || person.sales.length) ? <ul>{person.sales.map((x) => <li key={x.id} className="pm"><Link href={`/staff/sales/${x.id}`}>{x.code}</Link>: {x.title}, {x.status.replace(/_/g, ' ')}, {exact(x.final_cents)}</li>)}
              {leads.map((x) => <li key={x.id} className="pm"><Link href={`/staff/leads/${x.id}`}>{KIND[x.kind] ?? x.kind}</Link>: {x.device ?? ''} {x.status}, {when(x.created_at)}</li>)}</ul> : <p className="pm">Nothing else under this email address or phone number.</p>}
            {person?.consent ? <p className="pm" style={{ marginTop: '.4rem' }}>Marketing email: {person.consent}</p> : null}
          </Card>
          {bills.rows.length || (bills.may_write && ['buy', 'bulk', 'partner', 'contact'].includes(l.kind)) ? <Card title="Invoices">
            {bills.rows.length ? <ul className="plist">{bills.rows.map((b) => <li key={b.id}><Link href={`/staff/invoices/${b.id}`}>{b.number}</Link> <span className="pm">{b.late ? 'late' : STATES[b.state]}, {cadExact(b.total_cents)}{b.owed_cents ? `, ${cadExact(b.owed_cents)} owed` : ''}</span></li>)}</ul> : null}
            {bills.may_write ? <p style={{ marginTop: '.5rem' }}><Link className="pb btn--sm" href={`/staff/invoices/new?party=${id}`}>Write an invoice</Link></p> : null}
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
