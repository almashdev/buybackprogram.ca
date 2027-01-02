import { ActForm } from '@/features/portal/Act';
import { when } from '@/features/portal/ui';
import { CopyTag } from '@/features/onboarding/CopyTag';
import { stop } from '@/lib/dates';
import { staffCalendarUrl, subscribeUrl } from './dropoff';

export interface StaffCalendarData { token: string | null; made_at?: string; last_read_at?: string | null }
/** Under the drop-offs on Today: the private address of this person's calendar. */
export function StaffCalendar({ d, origin }: { d: StaffCalendarData; origin: string }) {
  const url = d.token ? staffCalendarUrl(origin, d.token) : null;
  return (
    <details style={{ marginTop: '.75rem' }}><summary className="pm">See every booked drop-off in your own calendar</summary>
      {url ? <>
        <p className="pm">{stop(`This address is yours alone. It shows the sale code, the device and the time. ${d.last_read_at ? `Your calendar read it ${when(d.last_read_at)}` : 'No calendar has read it yet'}`)}</p>
        <p style={{ overflowWrap: 'anywhere' }}><CopyTag tag={url} label="Copy the address" /></p>
        <p><a className="underline" href={subscribeUrl(url)}>Add it to the calendar of this iPhone or Mac</a></p>
        <p className="pm">In Google Calendar, choose Other calendars, From URL, and paste the address. It reads new times by itself, often some hours later.</p>
      </> : <p className="pm">You get a private address for your calendar app. It shows the sale code, the device and the time.</p>}
      <ActForm call="staff_do" name="dropoff_calendar_new" label={url ? 'Make a new address' : 'Make my address'} done={url ? 'Done. The old address no longer works. Add the new one to your calendar.' : 'Done. Your address is above.'} confirm={url ? 'Make a new address? The old one stops at once.' : undefined}>{null}</ActForm>
    </details>
  );
}
