import Link from 'next/link';
import { ActForm, Live } from '@/features/portal/Act';
import { Badge, Card, Head, Table, Tabs, Tiles, when } from '@/features/portal/ui';
import { askApproval, lookAtList } from '@/features/outreach/actions';
import { CompanyForm, Messages } from '@/features/outreach/parts';
import { COLUMNS, KIND, LIST_HELP, PURPOSE, STEP, VIEWS, batchTitle, blockWords, paceWords, sourceWords, statusTone, statusWord, viewOf, type Batch, type Outreach } from '@/features/outreach/words';
import { stop } from '@/lib/dates';
import { ask, requireSales } from '@/server/staff';

// Outreach (0178): who we write to, the approval of an Admin, and the words. The database holds every rule.
export default async function OutreachPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const me = await requireSales('/staff/outreach'), admin = me.role === 'admin';
  const view = viewOf((await searchParams).view);
  const d = await ask<Outreach>('staff_read', 'outreach_board', { view });
  const c = d.counts, block = blockWords(d.state), good = (d.import ?? []).filter((x) => x.ok).length, ready = (d.rows ?? []).filter((r) => r.status === 'ready');
  return (
    <>
      <Live topics={['outreach']} />
      <Head title="Outreach" purpose={PURPOSE} />
      <Tabs current={`/staff/outreach?view=${view}`} items={VIEWS.map(([v, label]) => (v === 'approve' ? [`/staff/outreach?view=${v}`, label, c.asked] : [`/staff/outreach?view=${v}`, label]))} />
      {/* density-allow: four tabs in one file; a tab shows at most three cards, and one per wording or per waiting batch */}
      {block ? <section className="pc pc--warn" role="status"><p>{block}{admin ? <> <Link className="underline" href="/admin/settings">Open Settings</Link></> : null}</p></section> : null}

      {view === 'list' ? <>
        <Tiles items={[{ k: 'Ready', v: c.ready }, { k: 'Wait for an Admin', v: c.asked, href: '/staff/outreach?view=approve', warn: c.asked > 0 }, { k: 'Being written to', v: c.writing }, { k: 'Answers and leads', v: c.answers }]} />
        <p className="pm" style={{ margin: '0 0 1rem' }}>{paceWords(d.state)}</p>
        {ready.length ? <Card title="Ask for approval"><p className="pm" style={{ marginBottom: '.5rem' }}>Tick shops or companies, {d.state.batch_max} at most. An Admin reads each message before it goes.</p>
          <ActForm call="staff_do" name="outreach_ask" run={askApproval} label="Ask an Admin to approve" variant="primary">
            <fieldset style={{ border: 0, padding: 0, margin: 0, minWidth: 0, maxHeight: '24rem', overflowY: 'auto' }}><legend className="sr-only">Companies that are ready</legend>
              {ready.map((r) => <label key={r.id} style={{ display: 'flex', gap: '.65rem', alignItems: 'baseline', padding: '.6rem 0', borderTop: '1px solid var(--p-line)' }}><input type="checkbox" name="pick" value={r.id} /><span style={{ minWidth: 0, overflowWrap: 'anywhere' }}><b>{r.company}</b>, {r.place}<br /><span className="pm">{KIND[r.kind]}, {r.email}</span></span></label>)}
            </fieldset></ActForm></Card> : null}
        <Card title="Every company"><Table caption="Companies" list={{ filters: ['Status', 'Kind'] }} rows={d.rows ?? []} empty="Nobody is on the list yet. Add a shop or a company first." cols={[
          { head: 'Company', cell: (r) => <><Link href={`/staff/outreach/${r.id}`}>{r.company}</Link><br /><span className="pm">{r.place}</span></> },
          { head: 'Status', cell: (r) => <Badge tone={statusTone(r.status)}>{statusWord(r)}</Badge> },
          { head: 'Kind', cell: (r) => KIND[r.kind] },
          { head: 'Email', cell: (r) => <>{r.email}<br /><span className="pm">{sourceWords(r)}</span></> },
          { head: 'Last email', cell: (r) => when(r.last_at) || 'none yet' },
          { head: 'Lead', cell: (r) => r.lead_id ? <Link href={`/staff/leads/${r.lead_id}`}>Open the lead</Link> : '' },
        ]} /></Card></> : null}

      {view === 'add' ? <>
        <Card title="Add a company"><p className="pm" style={{ marginBottom: '.5rem' }}>The law lets us write only to an address that the company itself published, about its own work. Keep the page and the day.</p><CompanyForm /></Card>
        <Card title="Add a list"><p className="pm" style={{ marginBottom: '.5rem' }}>{LIST_HELP}</p>
          <ActForm call="staff_do" name="outreach_import_look" run={lookAtList} label="Check the list">
            <label className="pl" htmlFor="ol-t">Paste the list (CSV)</label><textarea id="ol-t" name="csv" className="pi" rows={5} placeholder={`${COLUMNS}\nbulk,Example Courier,Toronto,courier.example,info@courier.example,courier.example/contact,2027-01-04,Their drivers use phones`} />
            <label className="pl" htmlFor="ol-f">Or choose a CSV file</label><input id="ol-f" name="file" type="file" accept=".csv,text/csv,text/plain" className="pi" />
            <label className="pm"><input type="checkbox" name="checked" /> I read each page: none asks for no sales email</label>
          </ActForm></Card>
        {d.import ? <Card title={`Your list: ${good} of ${d.import.length} can be added`} warn={good < d.import.length}>
          <Table caption="Your list" list={{ tools: false }} rows={d.import} cols={[{ head: 'Company', cell: (x) => <><b>{x.company || `Line ${x.line + 1}`}</b><br /><span className="pm">{x.email}</span></> }, { head: 'Place', cell: (x) => x.place }, { head: 'Result', cell: (x) => <>{x.ok ? <Badge tone="ok">Can be added</Badge> : <Badge tone="bad">Left out</Badge>} {x.why}</> }]} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.75rem', marginTop: '.75rem' }}>
            {good ? <ActForm call="staff_do" name="outreach_import_add" label={`Add ${good === 1 ? 'the company' : `the ${good} companies`}`} variant="primary" go="/staff/outreach" /> : null}
            <ActForm call="staff_do" name="outreach_import_add" hidden={{ 'b:drop': 'true' }} label="Throw this list away" /></div></Card> : null}</> : null}

      {view === 'approve' ? <>
        {(d.batches ?? []).filter((b) => b.status === 'waiting').map((b) => <Waiting key={b.id} b={b} admin={admin} />)}
        {c.asked ? null : <Card title="Nothing waits"><p className="pm">Tick companies in the Companies tab and ask for approval.</p></Card>}
        <Card title="Decided"><Table caption="Decided batches" rows={(d.batches ?? []).filter((b) => b.status !== 'waiting')} empty="Nothing is decided yet." cols={[
          { head: 'Batch', cell: (b) => batchTitle(b) }, { head: 'Asked', cell: (b) => `${b.asked_by ?? 'A person who left'}, ${when(b.asked_at)}` },
          { head: 'Answer', cell: (b) => <><Badge tone={b.status === 'approved' ? 'ok' : 'muted'}>{b.status === 'approved' ? 'Approved' : 'Sent back'}</Badge> {[b.decided_by, when(b.decided_at)].filter(Boolean).join(', ')}{b.why ? <><br /><span className="pm">{b.why}</span></> : null}</> }]} /></Card></> : null}

      {view === 'words' ? <>
        <p className="pm" style={{ margin: '0 0 1rem' }}>{'{company}, {place} and {sender} are filled in for each email. A change counts from the next batch: what an Admin approved goes as it was read.'}{admin ? '' : ' An Admin changes the words.'}</p>
        {(d.words ?? []).map((w) => <Card key={`${w.kind}${w.step}`} title={`${KIND[w.kind]}: ${STEP[w.step]?.toLowerCase()}`}>{admin ? (
          <ActForm call="admin_do" name="outreach_words_save" hidden={{ kind: w.kind, 'n:step': String(w.step) }} label="Save the words" done="Saved.">
            <label className="pl" htmlFor={`ow-s-${w.kind}${w.step}`}>Subject</label><input id={`ow-s-${w.kind}${w.step}`} name="subject" className="pi" maxLength={90} required defaultValue={w.subject} />
            <label className="pl" htmlFor={`ow-b-${w.kind}${w.step}`}>Message, after &quot;Hello,&quot;</label><textarea id={`ow-b-${w.kind}${w.step}`} name="body" className="pi" rows={8} maxLength={1500} required defaultValue={w.body} />
          </ActForm>) : <><p><b>{w.subject}</b></p><p style={{ whiteSpace: 'pre-line', marginTop: '.5rem' }}>{w.body}</p></>}</Card>)}</> : null}
    </>
  );
}
function Waiting({ b, admin }: { b: Batch; admin: boolean }) {
  return (
    <Card title={batchTitle(b)} warn>
      <p className="pm" style={{ marginBottom: '.5rem' }}>Asked by {b.asked_by ?? 'a person who left'}, {stop(when(b.asked_at))} Each email also carries our mailing address and an unsubscribe link.</p>
      {(b.people ?? []).map((p) => <section key={p.id} aria-label={p.company} style={{ padding: '.75rem 0', borderTop: '1px solid var(--p-line)' }}>
        <p><Link className="underline" href={`/staff/outreach/${p.id}`}><b>{p.company}</b></Link>, {p.place}. To <b>{p.email}</b></p><p className="pm">{sourceWords(p)}. {p.fits}</p>
        <Messages rows={p.messages} />
        {admin ? <ActForm call="admin_do" name="outreach_leave_out" hidden={{ id: p.id }} label={`Leave ${p.company} out`} inline /> : null}</section>)}
      {admin ? <div className="pf" style={{ borderTop: '1px solid var(--p-line)', paddingTop: '.75rem' }}>
        <ActForm call="admin_do" name="outreach_decide" hidden={{ id: b.id, 'b:approve': 'true' }} label="Approve these messages" variant="primary" confirm="Approve? The first message goes out on the next weekday hours, and two follow-ups at most." done="Approved." />
        <ActForm call="admin_do" name="outreach_decide" hidden={{ id: b.id, 'b:approve': 'false' }} label="Send the batch back" done="Sent back.">
          <label className="pl" htmlFor={`ob-${b.id}`}>What to change</label><input id={`ob-${b.id}`} name="why" className="pi" maxLength={300} /></ActForm></div> : <p className="pm">An Admin decides.</p>}
    </Card>
  );
}
