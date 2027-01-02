import Link from 'next/link';
import { VoiceEnhancer } from '@almash/kit/dictation/enhancer';
import '@almash/kit/bug-report/bug-report.css';
import { StaffGuide } from '@/features/guide-me/Help';
import { Suspense } from 'react';
import { headers } from 'next/headers';
import { PageSeen } from '@almash/kit/alerts/seen';
import { seeAlerts } from '@/server/actions/alert-seen';
import { redirect } from 'next/navigation';
import { gateAllows } from '@almash/kit/learn';
import { learn, LEARN } from '@/features/learn/server';
import { ask, requireStaff } from '@/server/staff';
import { settle } from '@/lib/settle';
import { SortPrefs } from '@almash/kit/list/tools';
import { sortsOf } from '@/server/list-sorts';
import { Live } from './Act';
import { PortalMenu } from './PortalMenu';
import { NavGroups } from './NavGroups';
import { TOP, menuFor } from './menu';
import { Assistant } from '@/features/assistant/Assistant';
import { Stuck } from '@/features/help/Stuck';
import { KeepPlace } from '@almash/kit/ui/keep-place';
import { MotionPauseToggle } from '@almash/kit/motion';
import { WhatsNew } from '@/features/whats-new/WhatsNew';
import { ReportBug, SignOutForm, Tray } from '@/features/uploads/Tray';
import { PushKeeper } from '@/features/push/PushKeeper';

// The one portal shell. What stands in the menu, for which role, is in menu.ts.
export async function Shell({ children }: { children: React.ReactNode }) {
  const me = await requireStaff();
  // one round of reads after the sign-in check (ported from CarmaCars release 48 speed): the academy gate (off unless an
  // Admin turns it on: until their path is passed, only the academy and the guide open), the menu counts, the stuck help
  // and, for Admin, the usage banner all at once instead of one after another
  const path = (await headers()).get('x-pathname') ?? '/staff';
  const [gate, who, t, stuck, usage, lost, sorts] = await Promise.all([
    gateAllows(path, LEARN) ? null : learn.gate(me.id).catch(() => null),
    ask<{ name: string; role: string }>('staff_read', 'whoami'),
    settle(ask<{ alerts_unread: number; todos_open: number; leads: { pool: number }; sales: { bench: number; returns: number }; payouts: { due: number }; ids_pending: number; inbox: number }>('staff_read', 'today'),
      { alerts_unread: 0, todos_open: 0, leads: { pool: 0 }, sales: { bench: 0, returns: 0 }, payouts: { due: 0 }, ids_pending: 0, inbox: 0 }, 'menu counts'),
    settle(ask<{ on: boolean; idle_minutes: number; errors: number }>('staff_read', 'stuck_settings'), { on: false, idle_minutes: 4, errors: 2 }, 'stuck help'),
    // Admin only: a service at its warning share or past it, in money where it costs money (usage guard)
    me.role === 'admin' ? settle(ask<Array<{ level: string; text: string }>>('admin_read', 'usage_banner'), [], 'usage banner') : Promise.resolve([] as Array<{ level: string; text: string }>),
    // phone alerts that stopped (the push service dropped this person's phone): a banner until they are back on
    settle(ask<{ devices: number; lost: Array<{ device: string; at: string }> }>('staff_read', 'push_lost'), { devices: 0, lost: [] }, 'push lost'),
    sortsOf(me.id)
  ]);
  if (gate?.blocked) redirect(LEARN.academy);
  return (
    <div className="portal">
      <PortalMenu className="pnav">
        <p className="pnav__brand">BuyBack<span>Program</span></p>
        <form action="/staff/search" className="pnav__find" role="search"><label className="sr-only" htmlFor="pnav-q">Find a sale, a person or a page</label><input id="pnav-q" name="q" type="search" placeholder="Find anything" maxLength={60} autoComplete="off" /></form>
        <NavGroups top={TOP} groups={menuFor(me.role)} counts={{ todos: t.todos_open, alerts: t.alerts_unread, pool: t.leads.pool, bench: t.sales.bench + t.sales.returns, due: t.payouts.due, ids: t.ids_pending, inbox: t.inbox }} />
        <div className="pnav__who"><p>{who.name}</p><p>{who.role}</p><StaffGuide role={me.role} />
          <SignOutForm sides={['staff']} action="/sso/logout"><button className="pb" style={{ marginTop: '.5rem' }}>Sign out</button></SignOutForm>
          <MotionPauseToggle className="pnav__pause" /></div>
      </PortalMenu>
      <main className="pmain"><div className="ptools" data-guide="bug-open"><WhatsNew /><ReportBug portal={me.role === 'admin' ? 'admin' : 'staff'} /></div>{lost.lost.length && !lost.devices ? <div className="pc pc--warn" role="status" data-testid="alerts-stopped"><p className="pm">Phone alerts stopped on your {lost.lost[0]?.device ?? "phone"}. Open the BuyBack app and turn them on again on <Link href="/staff/alerts">Alerts</Link>.</p></div> : null}{usage.length ? <div className="pc pc--warn" role="status">{usage.map((u) => <p key={u.text} className="pm"><Link href="/admin/usage">{u.text}</Link></p>)}</div> : null}<SortPrefs saved={sorts}>{children}</SortPrefs></main>
      <PushKeeper />
      <KeepPlace />
      <Tray side="staff" user={me.id} />
      <VoiceEnhancer buttonClass="pb" />
      <Assistant />
      <Stuck on={stuck.on} idleMinutes={stuck.idle_minutes} errors={stuck.errors} />
      <Suspense fallback={null}><PageSeen seen={seeAlerts} unread={t.alerts_unread} /></Suspense>
      <Live topics={['leads', 'todos', 'alerts', 'visitors', 'prices', 'activity', 'sales', 'intake', 'payouts', 'identity', 'chats', 'reviews', 'risk']} />
    </div>
  );
}
