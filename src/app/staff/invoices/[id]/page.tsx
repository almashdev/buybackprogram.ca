import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { METHODS, STATES, TONE, type Draft, type Form, type Invoice, type Method } from '@/features/invoices/doc';
import { Editor } from '@/features/invoices/Editor';
import { Paper } from '@/features/invoices/Paper';
import { ActForm, Live } from '@/features/portal/Act';
import { Badge, Card, Head, Kv, Table, when } from '@/features/portal/ui';
import { cadExact } from '@/lib/cad';
import { shortDay } from '@/lib/dates';
import { ask, requireStaff } from '@/server/staff';

const asDraft = (d: NonNullable<Invoice['draft']>, hst: boolean): Draft => ({ name: d.to.name ?? '', company: d.to.company ?? '', email: d.to.email ?? '', address: d.to.address ?? '', due_on: d.due_on ?? '', notes: d.notes ?? '',
  lines: d.lines.length ? d.lines.map((l, i) => ({ key: i + 1, description: l.description, quantity: String(l.quantity), price: (l.unit_cents / 100).toFixed(2), hst: l.hst, item_id: d.items[i] ?? null })) : [{ key: 1, description: '', quantity: '1', price: '', hst, item_id: null }] });
// One invoice: what was sent, what waits to be sent, the payments and the history. Sales read it when the lead is theirs.
export default async function InvoiceOne({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ v?: string; edit?: string }> }) {
  const me = await requireStaff('/staff/invoices');
  if (!['admin', 'finance', 'sales'].includes(me.role)) redirect('/staff');
  const { id } = await params, s = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const write = me.role !== 'sales', old = /^\d{1,4}$/.test(s.v ?? '') ? s.v : undefined;
  const [i, form] = await Promise.all([ask<Invoice>('staff_read', 'invoice', { id, ...(old ? { version: old } : {}) }).catch(() => null), write ? ask<Form>('staff_read', 'invoice_form', { id }) : null]);
  if (!i) notFound();
  const at = `/staff/invoices/${id}`, d = i.doc, draft = i.draft, sent = i.versions.length > 0, now = i.versions[0]?.version;
  if (s.edit && form && i.status !== 'void') return (
    <><Head title={sent ? `Change ${d.number}` : 'Change the draft'} purpose={sent ? 'The sent version stays as it is until you send the new one.' : undefined}><Link className="pb" href={at}>Back without saving</Link></Head>
      <Editor id={id} form={form} today={i.today} linked={i.lead?.name ?? i.partner} start={asDraft(draft ?? { ...d, items: i.items }, form.hst_on)} /></>);
  const wait = draft && !old ? draft : null, show = wait && !sent ? wait : d, owed = d.owed_cents, blocked = wait && wait.hst_cents && form && !form.hst_ready;
  return (
    <>
      <Live topics={['invoices']} />
      <Head title={d.number === 'Draft' ? 'Invoice, draft' : `Invoice ${d.number}`} purpose={[d.to.company ?? d.to.name, i.status === 'sent' && owed ? `${cadExact(owed)} owed, due ${shortDay(d.due_on)}` : ''].filter(Boolean).join(': ')}>
        {d.late ? <Badge tone="bad">late</Badge> : <Badge tone={TONE[d.state]}>{STATES[d.state]}</Badge>}
        {i.may_write && i.status !== 'void' && !old ? <Link className="pb" href={`${at}?edit=1`}>{sent && !wait ? 'Change it' : 'Edit'}</Link> : null}
        <a className="pb" href={`${at}/pdf${old ? `?v=${old}` : ''}`} target="_blank" rel="noopener">PDF</a></Head>
      {old && Number(old) !== now ? <p className="pm" style={{ marginBottom: '1rem' }}>You are looking at version {old}. <Link className="underline" href={at}>Open the version that counts</Link></p> : null}
      <div className="pgrid">
        <div>
          {wait ? <Card title={sent ? `Version ${wait.version} waits to be sent` : 'Check it, then send it'} warn>
            {sent ? <p className="pm" style={{ marginBottom: '.6rem' }}>New total {cadExact(wait.total_cents)}. <a className="underline" href={`${at}/pdf?v=draft`} target="_blank" rel="noopener">See the new version (PDF)</a></p> : null}
            {blocked ? <p className="pf__err" style={{ marginBottom: '.6rem' }}>It charges HST, and our GST/HST number is not in Settings yet. {me.role === 'admin' ? <Link className="underline" href="/admin/settings">Open Settings</Link> : 'Ask an Admin to add it'}, or take HST off the lines.</p> : null}
            {form && !form.pay_ready ? <p className="pm" style={{ marginBottom: '.6rem' }}>No payment details are in Settings yet, so the invoice does not say how to pay.</p> : null}
            <div className="pf__end">
              <ActForm call="staff_do" name="invoice_send" hidden={{ id, by: 'email' }} label={`Email it${wait.to.email ? ` to ${wait.to.email}` : ''}`} variant="primary" inline confirm={`Send this invoice of ${cadExact(wait.total_cents)}?`} done="Sent." />
              <ActForm call="staff_do" name="invoice_send" hidden={{ id, by: 'hand' }} label="I hand it over myself" inline confirm="Mark it as sent? No email goes out." done="Marked as sent." />
              {sent ? <ActForm call="staff_do" name="invoice_change_drop" hidden={{ id }} label="Drop the change" inline confirm="Drop this change? The sent version stays." done="Dropped." /> : null}</div></Card> : null}
          <Paper doc={show} />
          {i.status === 'sent' && owed > 0 && i.may_write && !old ? <Card title="Record a payment">
            <ActForm call="staff_do" name="invoice_pay" hidden={{ id }} label="Record the payment" variant="primary" done="Recorded.">
              <div className="inv-form"><div><label className="pl" htmlFor="ip-a">Amount that arrived, $ ({cadExact(owed)} owed)</label><input id="ip-a" name="$:amount_cents" className="pi" inputMode="decimal" required maxLength={14} /></div>
                <div><label className="pl" htmlFor="ip-m">How</label><select id="ip-m" name="method" className="pi">{(Object.entries(METHODS) as Array<[Method, string]>).filter(([k]) => k !== 'cash' || i.cash).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
                <div><label className="pl" htmlFor="ip-d">Day it arrived</label><input id="ip-d" name="received_on" type="date" className="pi" defaultValue={i.today} max={i.today} required /></div>
                <div><label className="pl" htmlFor="ip-r">Bank reference (optional)</label><input id="ip-r" name="reference" className="pi" maxLength={120} autoComplete="off" /></div></div>
            </ActForm></Card> : null}
          {i.payments.length ? <Card title="Payments"><Table caption="Payments" rows={i.payments} cols={[
            { head: 'Day', cell: (p) => shortDay(p.received_on) }, { head: 'Amount', num: true, cell: (p) => (p.undone_at ? <s>{cadExact(p.amount_cents)}</s> : cadExact(p.amount_cents)) }, { head: 'How', cell: (p) => [METHODS[p.method], p.reference].filter(Boolean).join(', ') }, { head: 'Recorded by', cell: (p) => p.by ?? '' },
            { head: '', cell: (p) => p.undone_at ? <span className="pm">Undone {when(p.undone_at)}{p.undone_by ? ` by ${p.undone_by}` : ''}: {p.undone_why}</span> : i.may_write && i.status !== 'void' ? <details><summary className="pm">Undo</summary><ActForm call="staff_do" name="invoice_pay_undo" hidden={{ id, payment: p.id }} label="Undo this payment" variant="danger" inline done="Undone."><label className="sr-only" htmlFor={`iu-${p.id}`}>Why</label><input id={`iu-${p.id}`} name="why" className="pi" placeholder="Why" required minLength={3} maxLength={300} /></ActForm></details> : null }]} /></Card> : null}
        </div>
        <div>
          <Card title="About it">
            <Kv rows={[['Lead', i.lead ? (me.role === 'finance' ? i.lead.name : <Link className="underline" href={`/staff/leads/${i.lead.id}`}>{i.lead.name}</Link>) : null], ['Partner', i.partner], ['Shop devices', i.shop.join(', ')], ['Emailed', i.mailed_at ? `${when(i.mailed_at)} to ${i.sent_to}` : sent ? 'No, handed over by us' : null],
              ['Reminders', i.reminders ? `${i.reminders}, last ${shortDay(i.reminded_on)}` : null], ['Void', i.void_reason], ['Their page', i.link ? <a className="underline" href={i.link} target="_blank" rel="noopener">Open the private page</a> : null]]} />
            {i.status === 'sent' && i.may_write ? <details style={{ marginTop: '.75rem' }}><summary className="pm">Email it again</summary><ActForm call="staff_do" name="invoice_resend" hidden={{ id }} label="Email it again" done="Sent again."><label className="pl" htmlFor="ir-to">Email</label><input id="ir-to" name="to" type="email" className="pi" defaultValue={i.sent_to ?? d.to.email ?? ''} required maxLength={200} /></ActForm></details> : null}
            {i.status !== 'void' && i.may_write ? <details style={{ marginTop: '.75rem' }}><summary className="pm">Void it</summary>{d.paid_cents ? <p className="pm">Money was received on it. Undo the payments first.</p> : <ActForm call="staff_do" name="invoice_void" hidden={{ id }} label="Void this invoice" variant="danger" confirm="Void it? This cannot be taken back." done="Void."><label className="pl" htmlFor="iv-why">Why</label><input id="iv-why" name="why" className="pi" required minLength={3} maxLength={300} /></ActForm>}</details> : null}
          </Card>
          {i.versions.length > 1 ? <Card title="Versions"><ul className="plist">{i.versions.map((v) => <li key={v.version}><Link href={`${at}?v=${v.version}`}>Version {v.version}</Link> <span className="pm">{shortDay(v.issued_on)}, {cadExact(v.total_cents)}{v.by ? `, ${v.by}` : ''}</span></li>)}</ul></Card> : null}
          <Card title="History"><ul className="plist">{i.history.map((h, n) => <li key={n}>{h.what} <span className="pm">{when(h.at)}, {h.who}</span></li>)}</ul></Card>
        </div>
      </div>
    </>
  );
}
