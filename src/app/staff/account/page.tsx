import { MoneyCodesForm, PhoneKeyForm } from '@/features/account/Forms';
import { StepUpAsk } from '@/features/account/StepUpAsk';
import { ChoiceForm } from '@/features/email-choices/ChoiceForm';
import type { Choices } from '@/features/email-choices/model';
import { KeyTable, type Key } from '@/features/portal/ApiKeys';
import { Card, Head, when } from '@/features/portal/ui';
import { stop } from '@/lib/dates';
import { ask, requireStaff } from '@/server/staff';
import { stepUp } from '@/server/step-up';

// For every role (0111): the person's own phone keys for the app and, for Finance and Admin, their codes for sending money from it.
export const metadata = { title: 'My account', robots: { index: false, follow: false } };
export default async function MyAccount() {
  const me = await requireStaff('/staff/account');
  const [ready, a, k, mail] = await Promise.all([stepUp(me), ask<{ money: boolean; money_since: string | null; enabled: boolean }>('staff_read', 'staff_account'), ask<{ rows: Key[] }>('staff_read', 'api_keys_list'), ask<Choices>('staff_read', 'my_emails')]);
  return (
    <>
      <Head title="My account" purpose="Your phone app sign-in, your codes for sending money, and your emails." />
      <Card title="Phone app">
        <p className="pm" style={{ marginBottom: '.5rem' }}>A phone key signs one phone in to the staff part of the app, as you. Open this page in that phone&apos;s browser so you can copy the key.</p>
        {!a.enabled ? <p className="pm">App sign-in is switched off by an Admin.</p> : ready === 'ok' ? <PhoneKeyForm /> : <StepUpAsk state={ready} next="/staff/account" why="To make a key, confirm it is you." />}
      </Card>
      <Card title="Your phones and keys"><p className="pm" style={{ marginBottom: '.5rem' }}>Lost a phone? Turn its key off: the app on it stops at once, and so do its alerts.</p><KeyTable rows={k.rows.filter((r) => r.mine && !r.client)} /></Card>
      <Card title="Your emails" id="emails"><p className="pm">{me.role === 'admin' ? 'Switch a kind off and no email of it comes. Alerts always show. Settings, Emails to you, says when they come.' : 'Switch a kind off and no email of it comes. Alerts always show in the portal.'}</p><ChoiceForm who="staff" rows={mail.groups[0]?.rows ?? []} /></Card>
      {a.money ? <Card title="Money codes">
        {a.money_since ? <p className="pm">{`Set up ${stop(when(a.money_since))} The app asks for a code from your authenticator before it sends money. Lost that phone? Another Admin clears your codes on Staff access, then you set up new ones here.`}</p>
          : <><p className="pm" style={{ marginBottom: '.5rem' }}>The app asks for a 6-digit code from your authenticator before it sends money. Set it up once here.</p>
            {ready === 'ok' ? <MoneyCodesForm /> : <StepUpAsk state={ready} next="/staff/account" why="To set up your codes, confirm it is you." />}</>}
      </Card> : null}
    </>
  );
}
