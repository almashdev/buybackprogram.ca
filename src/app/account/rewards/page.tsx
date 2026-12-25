import Link from 'next/link';
import { Page } from '@/components/Chrome';
import { SellerForm } from '@/features/seller/forms';
import { input, label } from '@/features/seller/styles';
import { rpc } from '@/server/db';
import { requireSeller } from '@/server/seller';
import { dollars, longDate } from '@/server/site';

interface R { tier: string; label: string; devices: number; birth_md: string | null; perk: string; next: { label: string; devices: number } | null; tiers: Array<{ label: string; min_devices: number; perk: string }>;
  codes: Array<{ code: string; cents: number; expires_at: string; used: boolean; kind: string }> }
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// Rewards: the seller's tier by devices sold to us in two years, what it brings, and their bonus codes.
export default async function Rewards() {
  const me = await requireSeller('/account/rewards');
  const r = await rpc<R | null>('seller_rewards', { p_seller: me.id });
  return (
    <Page offers={false} title="Your rewards" lead="The more devices you sell us in two years, the higher your tier. Platinum and Diamond sellers get a bonus on their birthday and in the holiday season." trail={[['Home', '/'], ['Your account', '/account'], ['Rewards']]}>
      {r ? <div className="max-w-[45rem] space-y-8">
        <section className="rounded-2xl border border-border bg-card p-6"><p className="text-sm text-grey-text">Your tier</p><p className="font-[var(--font-clash)] text-navy text-3xl font-bold">{r.label}</p>
          <p className="text-grey-text mt-2">{r.devices} {r.devices === 1 ? 'device' : 'devices'} sold to us in the last two years. {r.perk}</p>
          {r.next ? <p className="text-sm text-grey-text mt-2">{Math.max(r.next.devices - r.devices, 0)} more to reach {r.next.label}.</p> : null}</section>
        <section><h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-3">Tiers</h2><ul className="divide-y divide-border border border-border rounded-xl">{r.tiers.map((t) => <li key={t.label} className="p-3"><b className="text-navy">{t.label}</b>, from {t.min_devices} devices. <span className="text-grey-text">{t.perk}</span></li>)}</ul></section>
        <section><h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-3">Your bonus codes</h2>
          {r.codes.length ? <ul className="space-y-2">{r.codes.map((c) => <li key={c.code} className="rounded-lg border border-border p-3"><b>{c.code}</b>: {dollars(c.cents)} {c.kind} bonus, {c.used ? 'used' : `good until ${longDate(c.expires_at)}`}</li>)}</ul>
            : <p className="text-grey-text">None yet. A code is added to your next sale by itself when you use the same email address.</p>}</section>
        {!r.birth_md ? <section><h2 className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-3">Your birthday</h2><p className="text-sm text-grey-text mb-3">Optional. Only the month and day, saved once, used for the birthday bonus.</p>
          <SellerForm use="birthdaySave" button="Save my birthday" quiet>
            <div className="grid grid-cols-2 gap-3"><div><label className={label} htmlFor="bd-m">Month</label><select id="bd-m" name="month" className={input}>{MONTHS.map((m, i) => <option key={m} value={String(i + 1).padStart(2, '0')}>{m}</option>)}</select></div>
              <div><label className={label} htmlFor="bd-d">Day</label><input id="bd-d" name="day" inputMode="numeric" className={input} maxLength={2} required /></div></div></SellerForm></section>
          : <p className="text-sm text-grey-text">Birthday saved: {MONTHS[Number(r.birth_md.slice(0, 2)) - 1]} {Number(r.birth_md.slice(3))}.</p>}
      </div> : <p>Sign in again to see your rewards. <Link className="underline" href="/account">Your account</Link></p>}
    </Page>
  );
}
