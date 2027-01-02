import { useState } from 'react';
import { Disclosure, H1, P, Row, Screen, Button, Card, Note } from '../../../ui';
import { CallThem } from '../../../bar';
import { useNav } from '../../../nav';
import type { ScreenProps } from '../../types';
import { nextLine } from '@almash/kit/leads';
import { ActionForm, Chips, Kv, Load, Pulled, Section, Tone, intent, useLoad, type ActionDef } from './kit';
import { KIND, cad, lateLead, matches, when } from './logic';

/* eslint-disable @typescript-eslint/no-explicit-any */
type R = Record<string, any>;
const what = (l: R) => l.kind === 'bulk' ? [l.company, l.device?.device_count ? `${l.device.device_count} devices` : null].filter(Boolean).join(', ') : [l.device?.model_name, l.device?.storage, l.device?.condition_label].filter(Boolean).join(', ');

/** /staff/leads: every enquiry from the site, newest first. Pull down to search or switch the view. */
export function StaffLeads({ query }: ScreenProps) {
  const [scope, setScope] = useState(['pool', 'mine', 'open', 'closed', 'aside', 'undelivered'].includes(query.scope ?? '') ? query.scope! : query.view === 'aside' || query.view === 'undelivered' ? query.view : 'open');
  const s = useLoad<{ rows: R[]; counts: R }>(`/staff/leads?scope=${['aside', 'undelivered'].includes(scope) ? 'open' : scope}`, 30000); const { open } = useNav();
  if (scope === 'aside') return <SetAside back={() => { setScope('open'); s.reload(); }} />;
  if (scope === 'undelivered') return <NotDelivered back={() => setScope('open')} />;
  return (
    <Load s={s}>{(d) => (
      <Pulled data={d.rows} keyOf={(l) => l.id} reload={s.reload} searchLabel="Search leads" search={(l, q) => matches([l.name, l.email, l.company, what(l), l.owner_name, l.next_step], q)}
        actions={[{ id: 'pool', label: 'Open pool' }, { id: 'mine', label: 'Mine' }, { id: 'open', label: 'All open' }]} onAction={setScope}
        empty={{ title: 'No leads in this view.' }}
        header={<><H1>Leads</H1><P quiet>Newest first. Claim one, call first, then log the contact.</P>
          <Chips value={scope} onPick={setScope} items={[{ id: 'open', label: 'All open', n: d.counts.open }, { id: 'pool', label: 'Open pool', n: d.counts.pool }, { id: 'mine', label: 'Mine', n: d.counts.mine }, { id: 'closed', label: 'Closed' }, { id: 'aside', label: 'Emails set aside' }, { id: 'undelivered', label: 'Not delivered' }]} /></>}
        render={(l) => (
          <Card onPress={() => open(`/staff/leads/${l.id}`)}>
            <Row title={`${l.name ?? 'No name'}: ${KIND[l.kind] ?? l.kind}`} detail={[what(l), l.value_cents ? cad(l.value_cents) : null, l.source_channel].filter(Boolean).join(' · ')} trailing={when(l.created_at)} />
            <P quiet>{l.status.charAt(0).toUpperCase() + l.status.slice(1)}{l.owner_name ? ` · ${l.owner_name}` : ' · open pool'}{l.next_step ? ` · ${l.next_step}` : ''}</P>
            {intent(l.intent_level, l.intent_score)}{lateLead(l) ? <Tone tone="bad">reply overdue</Tone> : null}
          </Card>)} />
    )}</Load>
  );
}

/** Emails nobody selling a device writes: no lead was made of them, and Sales can still make one. */
function SetAside({ back }: { back: () => void }) {
  const s = useLoad<{ rows: Array<{ id: string; at: string; from: string; name: string | null; subject: string; text: string; why_text: string; act: ActionDef | null }> }>('/staff/leads-aside', 60000);
  return (
    <Load s={s}>{(d) => (
      <Screen>
        <H1>Emails set aside</H1>
        <P quiet>Newsletters, receipts, codes and sales pitches. They make no lead and get no answer. One is a customer? Press the button: they get our usual reply.</P>
        <Button kind="quiet" title="Back to the leads" onPress={back} />
        {d.rows.length ? d.rows.map((e) => (
          <Card key={e.id}>
            <Row title={e.subject || 'No subject'} detail={[e.name, e.from].filter(Boolean).join(', ')} trailing={when(e.at)} />
            <P quiet>{e.why_text}</P>
            {e.text && e.act ? <Disclosure title="Read it"><P>{e.text}</P></Disclosure> : null}
            {e.act ? <ActionForm a={e.act} onDone={() => s.reload()} quiet /> : null}
          </Card>)) : <P>No email is set aside.</P>}
      </Screen>)}</Load>
  );
}

/** Our emails that did not arrive, so a person calls instead. */
function NotDelivered({ back }: { back: () => void }) {
  const s = useLoad<{ rows: Array<{ id: string; at: string; to: string; what: string; why: string; url: string | null }> }>('/staff/leads-undelivered', 60000); const { open } = useNav();
  return (
    <Load s={s}>{(d) => (
      <Screen>
        <H1>Not delivered</H1>
        <P quiet>Our emails of the last 30 days that did not arrive. Call or text the person and ask for the right address.</P>
        <Button kind="quiet" title="Back to the leads" onPress={back} />
        {d.rows.length ? d.rows.map((e) => <Card key={e.id} {...(e.url ? { onPress: () => open(e.url!) } : {})}><Row title={e.what} detail={`${e.to}. ${e.why}`} trailing={when(e.at)} /></Card>) : <P>Every email arrived.</P>}
      </Screen>)}</Load>
  );
}

interface LeadData { lead: R; scripts: R[]; person: R | null; source: R | null; role: string; actions: ActionDef[]; merge: ActionDef[] }
/** /staff/leads/[id]: the request, the offer step, where it came from, notes and the call helper. */
export function StaffLead({ params }: ScreenProps) {
  const s = useLoad<LeadData>(`/staff/leads/${encodeURIComponent(params.id ?? '')}`, 30000); const { open } = useNav();
  return (
    <Load s={s}>{(d) => {
      const l = d.lead, q = l.quote, src = d.source, act = (n: string) => d.actions.filter((a) => a.name === n);
      // a lead linked under Where they came from is not linked again under The whole person
      const linked = [src?.merged_into, src?.duplicate_of?.id, ...(src?.repeats ?? []).map((x: R) => x.id)];
      const person: R | null = d.person && { ...d.person, leads: d.person.leads.filter((x: R) => !linked.includes(x.id)) };
      const own: R[] = (person?.sales ?? []).filter((x: R) => x.lead);
      const full = l.phone && !String(l.phone).includes('•');
      const done = () => s.reload(), again = nextLine({ status: l.status, follow_up_at: src?.follow_up_at });
      return (
        <Screen>
          <CallThem phone={full ? String(l.phone) : null} />
          <H1>{`${KIND[l.kind] ?? 'Lead'}: ${l.name ?? 'No name'}`}</H1>
          {what(l) ? <P quiet>{what(l)}</P> : null}
          {['lead_claim', 'lead_release', 'lead_hold'].flatMap(act).map((a) => <ActionForm key={a.name} a={a} onDone={done} quiet />)}
          {l.kind === 'unfinished' && !['won', 'lost', 'spam'].includes(l.status) ? <P>They left their contact in a form and did not send it. Reach out once: say who you are, ask if something was unclear, and offer to finish it with them.</P> : null}
          {act('lead_outcome').length ? <Section title="After the call">{again ? <P>{`${again}.`}</P> : null}{act('lead_outcome').map((a) => <ActionForm key={a.label} a={a} quiet onDone={done} />)}</Section> : null}
          <Section title="Request">
            <Kv rows={[['Received', when(l.created_at)], ['Status', `${l.status}${l.held_by_other ? ' (held for a colleague on a call)' : ''}`], ['Held by', l.owner_name ?? 'Open pool'], ['Next step', l.next_step], ['Phone', l.phone ? `${l.phone}${full ? '' : '. Claim the lead to see the number'}` : null], ['Email', l.email], ['Device', what(l)],
              ['Quote', q ? `${cad(q.unit_price_cents)}${q.quantity > 1 ? ` each, ${q.quantity} devices` : ''}, held until ${when(q.valid_until)}${q.carrier_locked ? ', carrier locked' : ''}` : null], ['Route', l.device?.route === 'dropoff' ? 'Drop-off' : l.device?.route === 'mail' ? 'Mail-in' : null], ['Message', l.message],
              ['Intent', `${l.intent_level} (${l.intent_score})${l.ai_intent ? `. Read from their words: ${l.ai_intent.summary || l.ai_intent.readiness}` : ''}`], ['Looked at', (l.models_seen ?? []).map((m: R) => `${m.name} (${m.views})`).join(', ') || null],
              ['Came from', [l.utm?.source ? `${l.utm.source} / ${l.utm.medium ?? ''}` : null, l.referrer, l.heard_from ? `said: ${l.heard_from}` : null].filter(Boolean).join(' · ') || 'Direct'], ['Page', l.path],
              ['Watching the price of', (src?.watching ?? []).map((w: R) => `${w.device}${w.price_cents ? ` (${cad(w.price_cents)} now)` : ''}`).join('; ') || null],
              ['First reply', l.first_reply_at ? when(l.first_reply_at) : l.first_reply_due_at ? `due ${when(l.first_reply_due_at)}` : null], ['Why now', src?.hot], ['Closed because', l.outcome_reason]]} />
            {l.phone && full ? <Button kind="quiet" title={`Call ${l.phone}`} onPress={() => open(`tel:${String(l.phone).replace(/[^+\d]/g, '')}`)} /> : null}
            {act('lead_phone_ask').map((a) => <ActionForm key={a.name} a={a} onDone={done} quiet />)}
            {act('lead_phone_unlock').length ? <Disclosure title="Show the phone number to a colleague">{act('lead_phone_unlock').map((a, i) => <ActionForm key={i} a={a} onDone={done} quiet />)}</Disclosure> : null}
            {act('lead_phone_hide').map((a, i) => <ActionForm key={i} a={a} onDone={done} quiet />)}
            {l.phone_ask_open ? <P quiet>You asked an Admin to show the number.</P> : null}
            {l.visitor ? <Button kind="quiet" title="See what they looked at" onPress={() => open(`/staff/visitors?vid=${l.visitor}`)} /> : null}
          </Section>
          {l.list ? <Section title={`Devices (${l.list.devices})`}>{l.list.lines.map((x: R) => <Row key={x.n} title={`${x.n}. ${x.model_name}${x.quantity > 1 ? ` x ${x.quantity}` : ''}`} detail={[x.storage, x.condition_label, x.carrier_locked ? 'carrier locked' : null, x.expired ? 'quote past its last day' : null].filter(Boolean).join(', ')} trailing={x.unit_price_cents ? `${cad(x.unit_price_cents)}${x.quantity > 1 ? ' each' : ''}` : 'ask us'} />)}
            <P>{`Total quoted: ${cad(l.list.total_cents)}${l.list.ask_us_devices ? ` (${l.list.ask_us_devices} without a price, not in the total)` : ''}${l.list.valid_until ? `, held until ${when(l.list.valid_until)}` : ''}`}</P></Section> : null}
          {own.length ? <Section title={own.length > 1 ? 'Offers on this request' : 'Offer'}>{own.map((x) => <Row key={x.id} title={`${x.code}, ${cad(x.final_cents)}, ${String(x.status).replace(/_/g, ' ')}`} detail={when(x.created_at)} onPress={() => open(`/staff/sales/${x.id}`)} />)}
            {act('offer_create').length || act('bulk_deal_create').length ? <P quiet>It ended without a purchase. Make a new offer below. The earlier one stays here.</P> : null}</Section> : null}
          <>{act('bulk_deal_create').map((a) => <Section key={a.name} title="Start the bulk deal"><P quiet>{`Turns this enquiry into one bulk sale for ${l.company ?? 'the company'}. ${l.list ? 'Their device list is filled in for you: check the flagged lines and send one offer for the lot.' : 'On the sale page you paste their device list, check the flagged lines and send one offer for the lot.'}`}</P><ActionForm a={a} quiet onDone={done} /></Section>)}
              {act('offer_create').map((a) => <Section key={a.name} title="Make the offer"><P quiet>{l.list ? "Each device starts at the seller's quote, or at the price table when the quote has passed its last day. Enter a price only to change it." : q && !q.expired ? `The offer starts at the seller's quote of ${cad(q.unit_price_cents)}.` : 'The price comes from the price table for the model, storage and condition below.'} One open offer per request. It is saved as a draft; you send it from the sale page.</P><ActionForm a={a} quiet onDone={() => { s.reload(); open('/staff/sales'); }} /></Section>)}</>
          {src ? <Section title="Where they came from"><Kv rows={[['Source', src.source_channel ?? 'Direct'], ['Search words', src.search_terms ?? 'not sent by the search engine'], ['Landing page', src.landing_path], ['Came from', src.referrer]]} />
            {src.merged_into ? <Row title="Merged into the other lead" onPress={() => open(`/staff/leads/${src.merged_into}`)} /> : null}
            {[...(src.duplicate_of ? [src.duplicate_of] : []), ...(src.repeats ?? [])].map((o: R, i: number) => <Card key={o.id}><Tone tone="warm">same person</Tone><Row title={`${o.name ?? 'Lead'} of ${when(o.created_at)} (${o.status})`} onPress={() => open(`/staff/leads/${o.id}`)} />{d.merge[i] ? <ActionForm a={d.merge[i]!} quiet onDone={done} /> : null}</Card>)}</Section> : null}
          <Section title="Log a contact or a note">
            {act('lead_note_add').map((a) => <ActionForm key={a.name} a={a} quiet onDone={done} />)}
            {l.has_phone && !l.first_reply_at ? <Note kind="warn">Call first: this seller left a phone number.</Note> : null}
          </Section>
          <Section title="History">{l.notes.length ? l.notes.map((n: R) => <P key={n.id}>{`${n.kind} ${when(n.at)}${n.author ? ` by ${n.author}` : ''}: ${n.body}`}</P>) : <P quiet>No contact logged yet.</P>}</Section>
          {act('lead_ask_details').length ? <Section title="Answer by email">
            <Disclosure title="Ask for what is missing">{act('lead_ask_details').map((a) => <ActionForm key={a.name} a={a} quiet onDone={done} />)}</Disclosure>
            <Disclosure title="We cannot buy it">{act('lead_decline').map((a) => <ActionForm key={a.name} a={a} quiet onDone={done} />)}</Disclosure></Section> : null}
          {act('lead_set_status').map((a) => <Section key={a.name} title="Status"><ActionForm a={a} quiet onDone={done} /></Section>)}
          <Section title="The whole person">
            {person && (person.leads.length || person.sales.length) ? <>{person.sales.map((x: R) => <Row key={x.id} title={`${x.code}: ${x.title}`} detail={`${String(x.status).replace(/_/g, ' ')}, ${cad(x.final_cents)}`} onPress={() => open(`/staff/sales/${x.id}`)} />)}
              {person.leads.map((x: R) => <Row key={x.id} title={`${KIND[x.kind] ?? x.kind}: ${x.device ?? ''} ${x.status}`} detail={when(x.created_at)} onPress={() => open(`/staff/leads/${x.id}`)} />)}</> : <P quiet>Nothing else under this email address or phone number.</P>}
            {person?.consent ? <P quiet>{`Marketing email: ${person.consent}`}</P> : null}
          </Section>
          <Section title="Call helper">
            <P quiet>Greet with your own name. Do not say a business name first.</P>
            {d.scripts.map((x) => <Disclosure key={x.code} title={x.title}>{x.body.steps ? x.body.steps.map((t: string, i: number) => <P key={t}>{`${i + 1}. ${t}`}</P>) : <P>{x.body.a}</P>}</Disclosure>)}
          </Section>
        </Screen>
      );
    }}</Load>
  );
}
