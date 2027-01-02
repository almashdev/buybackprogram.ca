import { useState } from 'react';
import { View } from 'react-native';
import { H1, H2, P, Row, Screen, Button, Card, Field, Note, Disclosure } from '../../../ui';
import { useNav } from '../../../nav';
import type { ScreenProps } from '../../types';
import { ActionForm, Chips, Kv, Load, Pulled, Section, Tiles, Tone, intent, useLoad, type ActionDef } from './kit';
import { STATUS, exact, day, matches, modelPriceForm, pct, place, when } from './logic';
import { LiveMap } from '@almash/kit/native-app/LiveMap';
import { SITE, api } from '../../../session';

/* eslint-disable @typescript-eslint/no-explicit-any */
type R = Record<string, any>;

/** /staff/dashboard: the funnel from quote to payout, how fast we are and where sellers come from. */
export function StaffDashboard({ query }: ScreenProps) {
  const [days, setDays] = useState(['7', '30', '90'].includes(query.days ?? '') ? query.days! : '30');
  const s = useLoad<R>(`/staff/dashboard?days=${days}`, 60000);
  return (
    <Load s={s}>{(d) => { const f = d.funnel ?? {}; const nd = (v: any, u = '') => (v === null || v === undefined ? 'No data yet' : `${v}${u}`); return (
      <Screen>
        <H1>Sales dashboard</H1><P quiet>From quote to payout: where sellers drop off, how fast we answer and pay, and which sources bring sales.</P>
        <Chips value={days} onPick={setDays} items={['7', '30', '90'].map((n) => ({ id: n, label: `Last ${n} days` }))} />
        <Tiles items={[{ k: 'Quotes shown', v: f.quotes ?? 0 }, { k: 'Sell requests', v: `${f.leads ?? 0}${f.quotes ? ` (${pct(f.leads ?? 0, f.quotes)})` : ''}` }, { k: 'Offers sent', v: f.offers ?? 0 }, { k: 'Accepted', v: `${f.accepted ?? 0}${f.offers ? ` (${pct(f.accepted ?? 0, f.offers)})` : ''}` }, { k: 'Received', v: f.received ?? 0 }, { k: 'Paid', v: f.paid ?? 0 },
          { k: 'Paid to sellers', v: exact(d.paid_cents) }, { k: 'Offers expired', v: f.expired ?? 0, warn: (f.expired ?? 0) > 0 }, { k: 'Returned', v: f.returned ?? 0 }]} />
        <Tiles items={[{ k: 'Average first reply', v: nd(d.avg_first_reply_minutes, ' min') }, { k: 'Average days from accepted to paid', v: nd(d.avg_days_to_payout) }, { k: 'Graded differently from the description', v: nd(d.regrade_rate_pct, '%') }]} />
        <Section title="By person">{(d.by_person ?? []).length ? d.by_person.map((r: R) => <Row key={r.name} title={r.name} detail={`${r.offers} offers, ${r.accepted} accepted`} trailing={exact(r.paid_cents)} />) : <P quiet>No offers in this period.</P>}</Section>
        <Section title="By source">{(d.by_source ?? []).length ? d.by_source.map((r: R) => <Row key={r.source} title={r.source.startsWith("page:") ? `Own page of ${r.source.slice(5)}` : r.source.replace(/_/g, " ")} detail={`${r.leads} ${r.leads === 1 ? "lead" : "leads"}, ${r.accepted} accepted`} trailing={pct(r.accepted, r.leads)} />) : <P quiet>No leads in this period.</P>}</Section>
      </Screen>); }}</Load>
  );
}

/** /staff/quotes: every quote the estimator has shown, newest first. */
export function StaffQuotes(_p: ScreenProps) {
  const s = useLoad<{ rows: R[] }>('/staff/quotes', 60000); const { open } = useNav();
  return (
    <Load s={s}>{(d) => (
      <Pulled data={d.rows} keyOf={(q) => q.id} reload={s.reload} searchLabel="Search quotes" search={(q, t) => matches([q.model_name, q.storage, q.condition], t)} empty={{ title: 'No quotes yet.' }}
        header={<><H1>Quotes</H1><P quiet>Every quote the estimator has shown, newest first. A quote that became a request links to its lead.</P></>}
        render={(q) => <Card onPress={q.lead_id && q.lead_open ? () => open(`/staff/leads/${q.lead_id}`) : undefined}>
          <Row title={`${q.model_name}, ${q.storage}, ${q.condition}${q.carrier_locked ? ', locked' : ''}`} detail={`Shown ${when(q.created_at)} · held until ${when(q.valid_until)} · qty ${q.quantity}`} trailing={exact(q.unit_price_cents)} />
          {q.lead_id ? <Tone tone="ok">Sell request</Tone> : q.kept_email ? <Tone tone="warm">saved by email</Tone> : <Tone>quote only</Tone>}</Card>} />
    )}</Load>
  );
}

/** /staff/business: every company that asked to sell a fleet, from enquiry to bulk deal to statement. */
export function StaffBusiness({ query }: ScreenProps) {
  const [view, setView] = useState(query.view === 'all' ? 'all' : 'open');
  const s = useLoad<{ rows: R[] }>(`/staff/business?view=${view}`, 60000); const { open } = useNav();
  return (
    <Load s={s}>{(d) => (
      <Pulled data={d.rows} keyOf={(r) => r.lead_id} reload={s.reload} searchLabel="Search companies" search={(r, t) => matches([r.company, r.name, r.sale_code, r.types, r.owner], t)}
        actions={[{ id: 'open', label: 'Open' }, { id: 'all', label: 'All' }]} onAction={setView}
        empty={{ title: 'No business enquiries yet.', body: 'They arrive from the business form on the home page and the business pages.' }}
        header={<><H1>Business</H1><P quiet>Business enquiries and bulk deals. Start a deal from the enquiry, paste the device list on the deal, send one offer for the lot.</P>
          <Chips value={view} onPick={setView} items={[{ id: 'open', label: 'Open' }, { id: 'all', label: 'All' }]} /></>}
        render={(r) => <Card>
          <Row onPress={r.lead_open ? () => open(`/staff/leads/${r.lead_id}`) : undefined} title={r.company ?? r.name ?? 'Company'} detail={`Asked ${when(r.at)} · ${r.devices ?? (r.count_band ? `${r.count_band} (said)` : 'no count')}${r.types ? ` · ${r.types}` : ''}`} trailing={exact(r.final_cents ?? r.offer_cents)} />
          <P quiet>{r.owner ?? 'Open pool'}</P>
          {r.sale_id ? <Row title={`${r.sale_code}: ${STATUS[r.sale_status ?? ''] ?? r.sale_status}`} onPress={() => open(`/staff/sales/${r.sale_id}`)} /> : <Tone tone="warm">no deal yet</Tone>}</Card>} />
    )}</Load>
  );
}

interface Missing { slug: string; name: string; priced: number; left: Array<{ storage: string; conditions: string[] }> }
interface Prices { type: string; role: string; rows: R[]; types: R[]; max_age_days: number; missing?: Missing[]; actions: { reviewed: ActionDef; set: ActionDef; model_set?: ActionDef; add_model: ActionDef | null; shift?: ActionDef | null } }
/** /staff/prices: what we pay by model, storage and condition. Set a price, confirm them, or import a CSV. */
export function StaffPrices({ query }: ScreenProps) {
  const [type, setType] = useState(/^[a-z-]{2,40}$/.test(query.type ?? '') ? query.type! : 'iphone');
  const s = useLoad<Prices>(`/staff/prices?type=${type}`); const [csv, setCsv] = useState(''); const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null); const [busy, setBusy] = useState(false); const [imp, setImp] = useState(false); const [openModel, setOpenModel] = useState('');
  return (
    <Load s={s}>{(d) => { const stale = d.rows.filter((r) => r.stale && r.active).length; return (
      <Pulled data={d.rows} keyOf={(r) => r.id} reload={s.reload} searchLabel="Search models" search={(r, t) => matches([r.model_name, r.storage, r.condition], t)} empty={{ title: 'No prices for this device type.' }}
        actions={[{ id: 'import', label: 'Import' }, { id: 'review', label: 'Confirm' }]} onAction={(id) => { if (id === 'import') setImp(true); }}
        header={<><H1>Price table</H1><P quiet>{`What we pay, by model, storage and condition. The estimator, quotes and the search pages read only this table. A price not confirmed for ${d.max_age_days} days shows as "ask us".`}</P>
          <Chips value={type} onPick={setType} items={d.types.map((t) => ({ id: t.id, label: t.no_price ? `${t.name} (${t.no_price} with no price)` : t.name }))} />
          <ActionForm a={d.actions.reviewed} quiet onDone={s.reload} />
          {d.actions.add_model ? <Card><H2>Add a model</H2><P quiet>For a model not in the table yet. Then add its prices under Models with no price.</P><ActionForm a={d.actions.add_model} quiet onDone={s.reload} /></Card> : null}
          {d.actions.shift ? <Disclosure title="Change many prices at once"><ActionForm a={d.actions.shift} quiet onDone={s.reload} /><P quiet>Each price moves by the percent, to the nearest $5.</P></Disclosure> : null}
          {stale ? <Card><H2>Review needed</H2><P quiet>{`${stale} prices are past the review window and show as "ask us" on the site. Check them, then confirm.`}</P></Card> : null}
          {d.actions.model_set && d.missing?.length ? <Card><H2>Models with no price</H2><P quiet>These show "ask us" on the site. Open a model, type what we pay for each size and condition, and save. Boxes you leave empty stay "ask us".</P>
            {d.missing.map((m) => <View key={m.slug}><Row title={m.name} detail={m.priced ? `${m.left.reduce((n, l) => n + l.conditions.length, 0)} left to set` : 'no price yet'} trailing={openModel === m.slug ? 'Close' : 'Set'} onPress={() => setOpenModel(openModel === m.slug ? '' : m.slug)} />
              {openModel === m.slug ? <ActionForm a={modelPriceForm(d.actions.model_set!, m)} values={{ model: m.slug }} onDone={s.reload} /> : null}</View>)}</Card> : null}
          <Button kind="quiet" title={imp ? 'Hide the import' : 'Import prices'} onPress={() => setImp(!imp)} />
          {imp ? <Card><Field label="Paste CSV (model, storage, condition, price)" value={csv} onChangeText={setCsv} multiline numberOfLines={5} autoCapitalize="none" placeholder={'model,storage,condition,price\niphone-13,128GB,good,305'} />
            <P quiet>Model is the model address (for example iphone-13). Condition is like-new, good, fair or broken. Price is in whole dollars. Every row is imported, or none.</P>
            <Button title="Import prices" busy={busy} onPress={async () => { setBusy(true); const r = await api.post<{ message: string }>('staff', '/staff/prices/import', { csv }); setBusy(false); setMsg(r.ok ? { ok: true, t: r.data.message } : { ok: false, t: r.error }); if (r.ok) { setCsv(''); s.reload(); } }} />
            {msg ? <Note kind={msg.ok ? 'ok' : 'bad'}>{msg.t}</Note> : null}</Card> : null}</>}
        render={(r) => { const a: ActionDef = { ...d.actions.set, fields: d.actions.set.fields.map((f) => f.k === 'price_cents' ? { ...f, init: String(r.price_cents / 100) } : f.k === 'active' ? { ...f, init: !!r.active } : f) };
          return <Card><Row title={`${r.model_name}, ${r.storage}, ${r.condition}`} detail={`Set on ${day(r.set_on)}${r.stale ? ' · review' : ''}${!r.active ? ' · paused' : ''}${r.watchers ? ` · ${r.watchers} watching this model` : ''}`} trailing={exact(r.price_cents)} />
            <ActionForm key={`${r.id}-${r.price_cents}-${r.active}`} a={a} values={{ model: r.model, storage: r.storage, condition: r.condition }} quiet onDone={s.reload} /></Card>; }} />
    ); }}</Load>
  );
}

const srcOf = (v: R) => v.utm?.source ? `${v.utm.source} / ${v.utm.medium ?? ''}` : v.referrer ? String(v.referrer).replace(/^https?:\/\//, '').split('/')[0] : 'Direct';
/** /staff/visitors: who is on the site now, where they came from, how interested they look. */
export function StaffVisitors({ query }: ScreenProps) {
  const [vid, setVid] = useState(query.vid ?? '');
  const s = useLoad<R>(`/staff/visitors${vid ? `?vid=${encodeURIComponent(vid)}` : ''}`, 10000); const { open } = useNav();
  return (
    <Load s={s}>{(d) => {
      const row = (v: R) => <Card key={v.sid}><Row title={[srcOf(v), v.landing].filter(Boolean).join(' · ')} detail={[v.path ? `Now on ${v.path}` : null, [v.device, v.city].filter(Boolean).join(', '), (v.models ?? []).map((m: R) => m.name).join(', '), `${v.pages} ${v.pages === 1 ? 'page' : 'pages'}`].filter(Boolean).join(' · ')} trailing={when(v.last_at)} />
        {intent(v.level, v.score)}
        {v.lead_id && v.lead_open ? <ActionForm a={d.claim} values={{ id: v.lead_id }} quiet onDone={() => open(`/staff/leads/${v.lead_id}`)} /> : v.lead_id ? <Button kind="quiet" title="Lead" onPress={() => open(`/staff/leads/${v.lead_id}`)} /> : null}
        <Button kind="quiet" title="History" onPress={() => setVid(v.vid)} /></Card>;
      return (
        <Pulled data={[...d.live.map((v: R) => ({ ...v, _g: 'live' })), ...d.recent.map((v: R) => ({ ...v, _g: 'recent' }))]} keyOf={(v) => `${v._g}${v.sid}`} reload={s.reload} searchLabel="Search visitors" search={(v, t) => matches([srcOf(v), v.landing, v.path, v.city, ...(v.models ?? []).map((m: R) => m.name)], t)}
          empty={{ title: 'Nobody is on the site right now.', body: 'No visits yet.' }}
          header={<><H1>Live visitors</H1><P quiet>{`Who is on the site now, where they came from and how interested they look. ${d.today} visits today. Counted by the site itself; no outside tracker.`}</P>
            {d.history ? <Section title="Visitor history">{d.history.length ? d.history.map((h: R, i: number) => <P key={i}>{`${when(h.at)}: ${String(h.kind).replace(/_/g, ' ')} ${h.path}${h.detail && Object.keys(h.detail).length ? ` (${Object.entries(h.detail).map(([k, x]) => `${k}: ${x}`).join(', ')})` : ''}`}</P>) : <P quiet>No history for this visitor.</P>}<Button kind="quiet" title="Close the history" onPress={() => setVid('')} /></Section> : null}</>}
          render={(v) => <>{row(v)}</>} />
      ); }}</Load>
  );
}

/** The map's own question every few seconds: who is on the site now. A refusal takes the visitors off the screen. */
const askMap = async (q: string) => { const r = await api.get<unknown>('staff', `/staff/live-map/ask${q}`); return r.ok ? { status: 200, body: r.data } : { status: r.code === 'auth' ? 401 : r.code === 'not_found' ? 403 : 0, body: { error: r.error } }; };
/** /staff/live-map: the site's street map drawn natively (REQ-112), then what each recent visitor looked at. */
export function StaffLiveMap(_p: ScreenProps) {
  const s = useLoad<R>('/staff/live-map', 10000); const { open } = useNav();
  return (
    <Load s={s}>{(d) => (
      <Screen>
        <H1>Live map</H1>
        <LiveMap site={SITE} data={d.map} ask={askMap} area="Ontario" words={{ lead: 'Lead', order: 'Sale' }} onOpen={open} />
        <Section title={`What they looked at, last ${d.minutes} minutes`}>{d.visitors.length ? d.visitors.map((v: R) => <Card key={v.sid}><Row title={place(v as any)} detail={`${v.models?.length ? `Looked at ${v.models.map((m: R) => m.name).join(', ')}` : v.path ?? ''} · ${v.pages} ${v.pages === 1 ? 'page' : 'pages'}`} trailing={when(v.last_at)} />
          {intent(v.level, v.score)}
          {!v.lead ? <Button kind="quiet" title="History" onPress={() => open(`/staff/visitors?vid=${v.vid}`)} />
            : v.lead.owner_id === null && v.lead.status === 'new' ? <ActionForm a={d.claim} values={{ id: v.lead.id }} quiet onDone={() => open(`/staff/leads/${v.lead.id}`)} />
            : <Button kind="quiet" title={v.lead.mine ? 'Your lead' : 'Lead'} onPress={() => open(`/staff/leads/${v.lead.id}`)} />}</Card>) : <P quiet>No visitor in the last few minutes.</P>}</Section>
      </Screen>
    )}</Load>
  );
}
