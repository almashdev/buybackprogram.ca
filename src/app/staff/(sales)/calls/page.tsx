import Link from 'next/link';
import { ActForm } from '@/features/portal/Act';
import { CallTable, type CallRow } from '@/features/calls/StaffCalls';
import { Card, Head, Table } from '@/features/portal/ui';
import { shortDay } from '@/lib/dates';
import { ask } from '@/server/staff';

interface Calls { on: boolean; minutes: number; notice_hours: number; days_ahead: number; admin: boolean; me: string; free: number; next: CallRow[]; past: CallRow[]; people: Array<{ id: string; name: string }>;
  hours: Array<{ id: string; staff: string; mine: boolean; day: string; hours: string }>; off: Array<{ id: string; staff: string; from_day: string; to_day: string; reason: string | null; can: boolean }> }
const DAYS = [['work', 'Monday to Friday'], ['1', 'Monday'], ['2', 'Tuesday'], ['3', 'Wednesday'], ['4', 'Thursday'], ['5', 'Friday'], ['6', 'Saturday'], ['7', 'Sunday']];
// The calls leads booked, and the hours they can pick from. Sales see and set their own; an Admin everybody's.
export default async function CallsPage() {
  const c = await ask<Calls>('staff_read', 'calls_list');
  const who = (id: string, all = false) => c.admin ? <><label className="pl" htmlFor={id}>For</label><select id={id} name="staff_id" className="pi" defaultValue={c.people.some((p) => p.id === c.me) ? c.me : ''}>{all ? <option value="all">Everybody</option> : null}{c.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></> : null;
  return (
    <>
      <Head title="Calls" purpose="Calls that leads booked with Sales, and the hours they can pick from." />
      {!c.on ? <p className="pm" role="status" style={{ marginBottom: '1rem' }}><b>Booking a call is switched off in Settings.</b></p> : !c.free ? <p className="pm" role="status" style={{ marginBottom: '1rem' }}><b>No time is open for leads. Add hours below.</b></p> : null}
      <Card title="To come"><CallTable caption="Calls to come" rows={c.next} admin={c.admin} empty="No call is booked. Send a lead the link from its page." /></Card>
      <div className="pgrid">
        <div>
          <Card title="Weekly hours">
            <p className="pm" style={{ marginBottom: '.5rem' }}>Toronto time. A call takes {c.minutes} minutes. A lead books at least {c.notice_hours} hours and at most {c.days_ahead} days ahead.{c.admin ? <> Change this in <Link href="/admin/settings">Settings</Link>.</> : ' An Admin sets this.'}</p>
            <Table caption="Weekly hours" rows={c.hours} empty="No hours yet." cols={[...(c.admin ? [{ head: 'Who', cell: (h: Calls['hours'][number]) => h.staff }] : []), { head: 'Day', cell: (h) => h.day }, { head: 'Hours', cell: (h) => h.hours }, { head: '', cell: (h) => <ActForm call="staff_do" name="call_hours_remove" hidden={{ id: h.id }} label="Remove" inline /> }]} />
            <ActForm call="staff_do" name="call_hours_add" label="Add hours" variant="primary" done="Added.">
              {who('h-who')}<label className="pl" htmlFor="h-day">Day</label><select id="h-day" name="days" className="pi">{DAYS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
              <label className="pl" htmlFor="h-from">From</label><input id="h-from" name="from" type="time" className="pi" defaultValue="10:00" required /><label className="pl" htmlFor="h-to">To</label><input id="h-to" name="to" type="time" className="pi" defaultValue="16:00" required />
            </ActForm>
          </Card>
        </div>
        <div>
          <Card title="Days off">
            <Table caption="Days off" rows={c.off} empty="No day off is set." cols={[{ head: 'Who', cell: (o) => o.staff }, { head: 'Days', cell: (o) => `${shortDay(o.from_day)}${o.to_day !== o.from_day ? ` to ${shortDay(o.to_day)}` : ''}${o.reason ? `, ${o.reason}` : ''}` }, { head: '', cell: (o) => o.can ? <ActForm call="staff_do" name="call_off_remove" hidden={{ id: o.id }} label="Remove" inline /> : null }]} />
            <ActForm call="staff_do" name="call_off_add" label="Add days off" show="message">
              {who('o-who', true)}<label className="pl" htmlFor="o-from">First day</label><input id="o-from" name="from_day" type="date" className="pi" required /><label className="pl" htmlFor="o-to">Last day (empty for one day)</label><input id="o-to" name="to_day" type="date" className="pi" />
              <label className="pl" htmlFor="o-why">Reason (optional, for the team)</label><input id="o-why" name="reason" className="pi" maxLength={120} />
            </ActForm>
          </Card>
        </div>
      </div>
      <Card title="Past calls"><CallTable caption="Past calls" rows={c.past} admin={c.admin} empty="No past calls." /></Card>
    </>
  );
}
