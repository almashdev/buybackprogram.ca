import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ActForm, Live } from '@/features/portal/Act';
import { Badge, Card, Head, Kv, Table, Tiles, when } from '@/features/portal/ui';
import { KIND, STATES, mayApprove, mayLeaveOut, mayPutBack, mayTick, now, payTo, promise, rhythm, rowState, sumOf, title, type Row, type Run, type View } from '@/features/payout-run/run';
import { cadExact } from '@/lib/cad';
import { shortDay } from '@/lib/dates';
import { ask, requireStaff } from '@/server/staff';

const TONE = { in: 'warm', out: 'muted', dropped: 'bad', paid: 'ok' } as const;
const WORD = { in: '', out: 'left out', dropped: 'dropped out', paid: 'paid' };
function Acts({ u, r }: { u: Run; r: Row }) {
  return <>
    {mayTick(u, r) ? <ActForm call="staff_do" name="payout_run_pay" hidden={{ id: r.id }} label="Paid" variant="primary" inline confirm={`Did you send ${cadExact(r.cents)} to ${r.who}?`} done="Paid and recorded."><label className="sr-only" htmlFor={`rp-${r.id}`}>Payment reference</label><input id={`rp-${r.id}`} name="reference" className="pi" placeholder="Payment reference" required minLength={4} maxLength={80} autoComplete="off" style={{ width: '11rem' }} /></ActForm> : null}
    {mayLeaveOut(u, r) ? <details><summary className="pm">Leave it out</summary><ActForm call="staff_do" name="payout_run_out" hidden={{ id: r.id }} label="Leave it out" inline done="Left out."><label className="sr-only" htmlFor={`ro-${r.id}`}>Why</label><input id={`ro-${r.id}`} name="reason" className="pi" placeholder="Why" required minLength={5} maxLength={200} autoComplete="off" style={{ width: '11rem' }} /></ActForm></details> : null}
    {mayPutBack(u, r) ? <ActForm call="staff_do" name="payout_run_back" hidden={{ id: r.id }} label="Put it back" inline done="It is in the run again." /> : null}
  </>;
}
// The weekly payout run: what is due to sellers, partners and staff on one page. Finance prepares it, an Admin who did not prepare it
// approves it once, and each payment is recorded by the same step as on Payouts.
export default async function PayoutRun({ searchParams }: { searchParams: Promise<{ run?: string }> }) {
  const me = await requireStaff('/staff/payout-run');
  if (me.role !== 'admin' && me.role !== 'finance') redirect('/staff');
  const asked = (await searchParams).run;
  const v = await ask<View>('staff_read', 'payout_run_view', asked && /^[0-9a-f-]{36}$/.test(asked) ? { run: asked } : {}), u = v.run;
  return (
    <>
      <Live topics={['payouts']} />
      <Head title="Payout run" purpose={rhythm(v)}>{u ? <Badge tone={STATES[u.status].tone}>{STATES[u.status].text}</Badge> : null}<Link className="pb" href="/staff/payouts">Payouts</Link></Head>
      {u && v.live && v.live !== u.id ? <p className="pm" style={{ marginBottom: '1rem' }}>You are looking at an older run. <Link className="underline" href="/staff/payout-run">Open the one that waits</Link></p> : null}
      {u ? <>
        <Tiles items={[{ k: u.status === 'approved' ? 'Still to pay' : 'In the run', v: <>{u.in_count} <small>{cadExact(u.in_cents)}</small></>, warn: u.status === 'approved' && u.in_count > 0 }, { k: 'Paid', v: <>{u.paid_count} <small>{cadExact(u.paid_cents)}</small></> }, { k: 'Airwallex', v: v.awx_on ? 'on' : 'off' }]} />
        <Card title={title(u)} warn={u.status !== 'done'}>
          <p className="pm" style={{ marginBottom: '.6rem' }}>{now(v, u)}</p>
          <div className="pf__end">
            {u.status === 'open' ? <><ActForm call="staff_do" name="payout_run_prepare" hidden={{ id: u.id }} label={`Checked: send on ${cadExact(u.in_cents)}`} variant="primary" inline confirm="Is every row right? An Admin approves the run next." done="Sent on for approval." />
              <ActForm call="staff_do" name="payout_run_start" label={u.more ? `Collect again (${u.more} new)` : 'Collect again'} inline done="Collected." /></> : null}
            {mayApprove(v, u) ? <ActForm call="staff_do" name="payout_run_approve" hidden={{ id: u.id, 'n:cents': String(u.in_cents) }} label={`Approve ${cadExact(u.in_cents)}`} variant="primary" inline confirm={`Approve this run of ${cadExact(u.in_cents)}?${v.awx_on ? ' Sellers with a verified bank account are paid through Airwallex.' : ''}`} done="Approved." show="said" /> : null}
            {u.status === 'prepared' ? <ActForm call="staff_do" name="payout_run_reopen" hidden={{ id: u.id }} label="Send it back" inline done="It is open again."><label className="sr-only" htmlFor="rr-r">What to change</label><input id="rr-r" name="reason" className="pi" placeholder="What to change" maxLength={300} autoComplete="off" style={{ width: '11rem' }} /></ActForm> : null}
          </div>
          <div style={{ marginTop: '.75rem' }}><Kv rows={[['What is in it', sumOf(u)], ['Collected', `${when(u.made_at)}${u.made_by ? ` by ${u.made_by}` : ''}`], ['Prepared', u.prepared_by ? `${u.prepared_by}, ${when(u.prepared_at)}` : null], ['Approved', u.approved_by ? `${u.approved_by}, ${when(u.approved_at)}` : null], ['Done', u.done_at ? when(u.done_at) : null]]} /></div>
        </Card>
        <Card title="Payments"><Table caption="Payments of the run" rows={u.rows} empty="Nothing is in this run." cols={[
          { head: 'To', cell: (r) => <><Link href={r.url}>{r.who}</Link> <Badge>{KIND[r.kind]}</Badge>{WORD[r.state] ? <> <Badge tone={TONE[r.state]}>{WORD[r.state]}</Badge></> : r.blockers.length ? <> <Badge tone="bad">waits</Badge></> : null}</> },
          { head: 'Amount', num: true, cell: (r) => cadExact(r.cents) }, { head: 'Pay to', cell: (r) => payTo(r) }, { head: 'Why it is due', cell: (r) => <>{r.reasons.map((x) => <span key={x} style={{ display: 'block' }}>{x}</span>)}</> },
          { head: 'State', cell: (r) => { const t = rowState(r, mayApprove(v, u)); return t ? <span className={r.state === 'dropped' || (r.state === 'in' && r.blockers.length) ? 'pf__err' : undefined}>{t}</span> : null; } }, { head: 'Do', cell: (r) => <Acts u={u} r={r} /> }]} /></Card>
        {u.status !== 'done' ? <details style={{ marginBottom: '1rem' }}><summary className="pm">End this run</summary><ActForm call="staff_do" name="payout_run_close" hidden={{ id: u.id }} label="End this run" variant="danger" confirm="End it? What is not paid comes again with the next run." done="Ended."><label className="pl" htmlFor="rc-r">Why</label><input id="rc-r" name="reason" className="pi" required minLength={5} maxLength={300} autoComplete="off" /></ActForm></details> : null}
      </> : <Card title="No run waits now"><p className="pm" style={{ marginBottom: '.6rem' }}>{v.due.count ? `Due now: ${v.due.count}, ${cadExact(v.due.cents)} in all.` : 'Nothing is due right now.'}</p>
        {v.due.count ? <ActForm call="staff_do" name="payout_run_start" label="Start a run now" variant="primary" inline done="Collected." /> : null}</Card>}
      <p className="pm" style={{ marginBottom: '1rem' }}>{promise(v)}</p>
      {v.past.length ? <Card title="Runs before"><Table caption="Runs before" rows={v.past} cols={[{ head: 'Run', cell: (r) => <Link href={`/staff/payout-run?run=${r.id}`}>{title(r)}</Link> }, { head: 'Paid', num: true, cell: (r) => r.paid_count }, { head: 'Amount', num: true, cell: (r) => cadExact(r.paid_cents) }, { head: 'Left out', num: true, cell: (r) => r.left_out || '' }, { head: 'Approved by', cell: (r) => r.approved_by ?? '' }, { head: 'Done', cell: (r) => shortDay(r.done_at) }]} /></Card> : null}
    </>
  );
}
