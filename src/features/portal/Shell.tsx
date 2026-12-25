import Link from 'next/link';
import { BugReportButton } from '@almash/kit/bug-report/button';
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
import { Live } from './Act';
import { PortalMenu } from './PortalMenu';
import { Assistant } from '@/features/assistant/Assistant';
import { Stuck } from '@/features/help/Stuck';
import { MotionPauseToggle } from '@almash/kit/motion';
import { WhatsNew } from '@/features/whats-new/WhatsNew';
import { PushKeeper } from '@/features/push/PushKeeper';

// The one portal shell. Every role sees the pages its role may use; Admin sees everything, plus the Admin section.
const SALES = [['/staff/leads', 'Leads'], ['/staff/business', 'Business'], ['/staff/chats', 'Chats'], ['/staff/unanswered', 'Unanswered'], ['/staff/reviews', 'Reviews'], ['/staff/quotes', 'Quotes'], ['/staff/prices', 'Price table'], ['/staff/market-prices', 'Market prices'], ['/staff/visitors', 'Live visitors'], ['/staff/live-map', 'Live map'], ['/staff/commissions', 'Commissions'], ['/staff/dashboard', 'Dashboard']] as const;
const INTAKE = [['/staff/intake', 'Intake']] as const;
const FINANCE = [['/staff/payouts', 'Payouts'], ['/staff/identity', 'ID checks'], ['/staff/risk', 'Risk'], ['/staff/money', 'Money'], ['/staff/accounting', 'Accounting'], ['/staff/disputes', 'Disputes'], ['/staff/model', 'Finance model']] as const;
const ALL = [['/staff/todos', 'To do'], ['/staff/data-checks', 'Data checks'], ['/staff/alerts', 'Alerts'], ['/staff/activity', 'Activity'], ['/staff/guide', 'Guide'], ['/staff/academy', 'Academy'], ['/staff/scorecard', 'Scorecard'], ['/staff/agents', 'Agents'], ['/staff/connect', 'Connect an assistant']] as const;
const ADMIN = [['/admin', 'Overview'], ['/admin/settings', 'Settings'], ['/admin/seo', 'Search'], ['/admin/health', 'Site health'], ['/admin/self-healing', 'Self-healing'], ['/admin/reply-channels', 'Reply channels'], ['/admin/agents', 'Agents'], ['/admin/lens', 'Lens'], ['/admin/market-prices', 'Market prices'], ['/admin/usage', 'Usage'], ['/admin/staff-access', 'Staff access'], ['/admin/kpis', 'KPIs'], ['/admin/api', 'API and connector'], ['/admin/growth', 'Growth'], ['/admin/marketing', 'Marketing'], ['/admin/guides', 'Guides and languages'], ['/admin/academy', 'Academy setup'], ['/admin/deck', 'Investor deck'], ['/admin/investors', 'Investors']] as const;
export async function Shell({ children }: { children: React.ReactNode }) {
  const me = await requireStaff();
  // one round of reads after the sign-in check (ported from CarmaCars release 48 speed): the academy gate (off unless an
  // Admin turns it on: until their path is passed, only the academy and the guide open), the menu counts, the stuck help
  // and, for Admin, the usage banner all at once instead of one after another
  const path = (await headers()).get('x-pathname') ?? '/staff';
  const [gate, who, t, stuck, usage, lost] = await Promise.all([
    gateAllows(path, LEARN) ? null : learn.gate(me.id).catch(() => null),
    ask<{ name: string; role: string }>('staff_read', 'whoami'),
    settle(ask<{ alerts_unread: number; todos_open: number; leads: { pool: number }; sales: { bench: number; returns: number }; payouts: { due: number }; ids_pending: number }>('staff_read', 'today'),
      { alerts_unread: 0, todos_open: 0, leads: { pool: 0 }, sales: { bench: 0, returns: 0 }, payouts: { due: 0 }, ids_pending: 0 }, 'menu counts'),
    settle(ask<{ on: boolean; idle_minutes: number; errors: number }>('staff_read', 'stuck_settings'), { on: false, idle_minutes: 4, errors: 2 }, 'stuck help'),
    // Admin only: a service at its warning share or past it, in money where it costs money (usage guard)
    me.role === 'admin' ? settle(ask<Array<{ level: string; text: string }>>('admin_read', 'usage_banner'), [], 'usage banner') : Promise.resolve([] as Array<{ level: string; text: string }>),
    // phone alerts that stopped (the push service dropped this person's phone): a banner until they are back on
    settle(ask<{ devices: number; lost: Array<{ device: string; at: string }> }>('staff_read', 'push_lost'), { devices: 0, lost: [] }, 'push lost'),
  ]);
  if (gate?.blocked) redirect(LEARN.academy);
  const sales = me.role === 'admin' || me.role === 'sales';
  return (
    <div className="portal">
      <PortalMenu className="pnav">
        <p className="pnav__brand">BuyBack<span>Program</span></p>
        <Link href="/staff">Today</Link>
        {sales ? SALES.map(([h, l]) => <Link key={h} href={h}>{l}{h === '/staff/leads' && t.leads.pool ? <span className="pnav__n">{t.leads.pool}</span> : null}</Link>) : null}
        <Link href="/staff/sales">Sales</Link>
        {me.role === 'admin' || me.role === 'sales' || me.role === 'intake' ? <Link href="/staff/shop">Shop</Link> : null}
        {me.role === 'admin' || me.role === 'intake' ? INTAKE.map(([h, l]) => <Link key={h} href={h}>{l}{t.sales.bench + t.sales.returns ? <span className="pnav__n">{t.sales.bench + t.sales.returns}</span> : null}</Link>) : null}
        {me.role === 'admin' || me.role === 'finance' ? FINANCE.map(([h, l]) => <Link key={h} href={h}>{l}{h === '/staff/payouts' && t.payouts.due ? <span className="pnav__n">{t.payouts.due}</span> : h === '/staff/identity' && t.ids_pending ? <span className="pnav__n">{t.ids_pending}</span> : null}</Link>) : null}
        {ALL.map(([h, l]) => <Link key={h} href={h}>{l}{h === '/staff/alerts' && t.alerts_unread ? <span className="pnav__n">{t.alerts_unread}</span> : h === '/staff/todos' && t.todos_open ? <span className="pnav__n">{t.todos_open}</span> : null}</Link>)}
        {me.role === 'admin' ? <><p className="pnav__sec">Admin</p>{ADMIN.map(([h, l]) => <Link key={h} href={h}>{l}</Link>)}</> : null}
        <div className="pnav__who"><p>{who.name}</p><p>{who.role}</p><StaffGuide role={me.role} />
          <form action="/sso/logout" method="post"><button className="pb" style={{ marginTop: '.5rem' }}>Sign out</button></form>
          <MotionPauseToggle className="pnav__pause" /></div>
      </PortalMenu>
      <main className="pmain"><div className="ptools" data-guide="bug-open"><WhatsNew /><BugReportButton portal={me.role === 'admin' ? 'admin' : 'staff'} mineHref="/staff/bug-reports" buttonClass="pb" primaryClass="pb pb--primary" /></div>{lost.lost.length && !lost.devices ? <div className="pc pc--warn" role="status" data-testid="alerts-stopped"><p className="pm">Phone alerts stopped on your {lost.lost[0]?.device ?? "phone"}. Open the BuyBack app and turn them on again on <Link href="/staff/alerts">Alerts</Link>.</p></div> : null}{usage.length ? <div className="pc pc--warn" role="status">{usage.map((u) => <p key={u.text} className="pm"><Link href="/admin/usage">{u.text}</Link></p>)}</div> : null}{children}</main>
      <PushKeeper />
      <VoiceEnhancer buttonClass="pb" />
      <Assistant />
      <Stuck on={stuck.on} idleMinutes={stuck.idle_minutes} errors={stuck.errors} />
      <Suspense fallback={null}><PageSeen seen={seeAlerts} unread={t.alerts_unread} /></Suspense>
      <Live topics={['leads', 'todos', 'alerts', 'visitors', 'prices', 'activity', 'sales', 'intake', 'payouts', 'identity', 'chats', 'reviews', 'risk']} />
    </div>
  );
}
