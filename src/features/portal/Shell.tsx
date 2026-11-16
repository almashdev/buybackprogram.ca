import Link from 'next/link';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { gateAllows } from '@almash/kit/learn';
import { learn, LEARN } from '@/features/learn/server';
import { ask, requireStaff } from '@/server/staff';
import { settle } from '@/lib/settle';
import { Live } from './Act';
import { PortalMenu } from './PortalMenu';
import { Assistant } from '@/features/assistant/Assistant';
import { Stuck } from '@/features/help/Stuck';

// The one portal shell. Every role sees the pages its role may use; Admin sees everything, plus the Admin section.
const SALES = [['/staff/leads', 'Leads'], ['/staff/business', 'Business'], ['/staff/chats', 'Chats'], ['/staff/reviews', 'Reviews'], ['/staff/quotes', 'Quotes'], ['/staff/prices', 'Price table'], ['/staff/visitors', 'Live visitors'], ['/staff/live-map', 'Live map'], ['/staff/commissions', 'Commissions'], ['/staff/dashboard', 'Dashboard']] as const;
const INTAKE = [['/staff/intake', 'Intake']] as const;
const FINANCE = [['/staff/payouts', 'Payouts'], ['/staff/identity', 'ID checks'], ['/staff/risk', 'Risk'], ['/staff/money', 'Money'], ['/staff/accounting', 'Accounting'], ['/staff/model', 'Finance model']] as const;
const ALL = [['/staff/todos', 'To do'], ['/staff/alerts', 'Alerts'], ['/staff/activity', 'Activity'], ['/staff/guide', 'Guide'], ['/staff/academy', 'Academy'], ['/staff/scorecard', 'Scorecard'], ['/staff/connect', 'Connect an assistant']] as const;
const ADMIN = [['/admin', 'Overview'], ['/admin/settings', 'Settings'], ['/admin/seo', 'Search'], ['/admin/health', 'Site health'], ['/admin/usage', 'Usage'], ['/admin/kpis', 'KPIs'], ['/admin/api', 'API and connector'], ['/admin/growth', 'Growth'], ['/admin/marketing', 'Marketing'], ['/admin/guides', 'Guides and languages'], ['/admin/academy', 'Academy setup'], ['/admin/deck', 'Investor deck']] as const;
export async function Shell({ children }: { children: React.ReactNode }) {
  const me = await requireStaff();
  // the academy gate (off unless an Admin turns it on): until their path is passed, only the academy and the guide open
  const path = (await headers()).get('x-pathname') ?? '/staff';
  if (!gateAllows(path, LEARN) && (await learn.gate(me.id).catch(() => null))?.blocked) redirect(LEARN.academy);
  const [who, t] = await Promise.all([ask<{ name: string; role: string }>('staff_read', 'whoami'), settle(ask<{ alerts_unread: number; todos_open: number; leads: { pool: number }; sales: { bench: number; returns: number }; payouts: { due: number }; ids_pending: number }>('staff_read', 'today'),
    { alerts_unread: 0, todos_open: 0, leads: { pool: 0 }, sales: { bench: 0, returns: 0 }, payouts: { due: 0 }, ids_pending: 0 }, 'menu counts')]);
  const sales = me.role === 'admin' || me.role === 'sales';
  // Admin only: a service at its warning share or past it, in money where it costs money (usage guard)
  const stuck = await settle(ask<{ on: boolean; idle_minutes: number; errors: number }>('staff_read', 'stuck_settings'), { on: false, idle_minutes: 4, errors: 2 }, 'stuck help');
  const usage = me.role === 'admin' ? await settle(ask<Array<{ level: string; text: string }>>('admin_read', 'usage_banner'), [], 'usage banner') : [];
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
        <div className="pnav__who"><p>{who.name}</p><p>{who.role}</p><Link href="/staff/activity?bug=1" style={{ padding: 0, marginTop: '.5rem', textDecoration: 'underline' }}>Report a bug</Link>
          <form action="/sso/logout" method="post"><button className="pb" style={{ marginTop: '.5rem' }}>Sign out</button></form></div>
      </PortalMenu>
      <main className="pmain">{usage.length ? <div className="pc pc--warn" role="status">{usage.map((u) => <p key={u.text} className="pm"><Link href="/admin/usage">{u.text}</Link></p>)}</div> : null}{children}</main>
      <Assistant />
      <Stuck on={stuck.on} idleMinutes={stuck.idle_minutes} errors={stuck.errors} />
      <Live topics={['leads', 'todos', 'alerts', 'visitors', 'prices', 'activity', 'sales', 'intake', 'payouts', 'identity', 'chats', 'reviews', 'risk']} />
    </div>
  );
}
