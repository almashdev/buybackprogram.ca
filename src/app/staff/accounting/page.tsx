import { monthYear, shortDay } from '@/lib/dates';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ActForm } from '@/features/portal/Act';
import { Card, Head } from '@/features/portal/ui';
import { VIEWS, isDay, isView, ledgerTables, type LedgerView } from '@/features/ledger/ledger';
import { ask, requireStaff } from '@/server/staff';

// Accounting: BuyBack's own books. Every money event (payouts due and sent, e-Transfer fees, corrections, shop sales
// and their device cost, partner and Sales commissions, expenses) is posted as a balanced entry within five minutes,
// once. Finance and Admin read the trial balance, P&L, balance sheet, general ledger, GST/HST return and payouts owed;
// write and reverse manual entries; close months; and download any view as CSV or PDF. Expenses are added on Money.
type R = Record<string, unknown>;
const LINES = ['1', '2', '3', '4'];
export default async function Accounting({ searchParams }: { searchParams: Promise<{ view?: string; from?: string; to?: string; account?: string }> }) {
  const me = await requireStaff('/staff/accounting');
  if (me.role !== 'admin' && me.role !== 'finance') redirect('/staff');
  const sp = await searchParams;
  const view: LedgerView = isView(sp.view ?? '') ? (sp.view as LedgerView) : 'tb';
  const q = { view, ...(isDay(sp.from ?? '') ? { from: sp.from } : {}), ...(isDay(sp.to ?? '') ? { to: sp.to } : {}), ...(sp.account && /^\d{4}$/.test(sp.account) ? { account: sp.account } : {}) };
  const d = await ask<R>('staff_read', 'accounting', q);
  const qs = (k: string, more: Record<string, string> = {}) => new URLSearchParams({ view: k, from: String(d.from ?? ''), to: String(d.to ?? ''), ...more }).toString();
  const accounts = Array.isArray(d.accounts) ? (d.accounts as Array<{ code: string; name: string }>) : [];
  const periods = Array.isArray(d.periods) ? (d.periods as Array<{ month: string; closed_at: string; by: string | null }>) : [];
  const asOf = view === 'tb' || view === 'bs';
  const acct: Record<string, string> = sp.account && /^\d{4}$/.test(sp.account) ? { account: sp.account } : {};
  return (
    <>
      <Head title="Accounting" purpose="BuyBack keeps its own books. Every payout, fee, correction, shop sale, commission and expense is posted as a balanced entry within five minutes, once. Amounts in CAD." />
      <nav aria-label="Accounting views" style={{ display: 'flex', flexWrap: 'wrap', gap: '.4rem', marginBottom: '1rem' }}>{Object.entries(VIEWS).map(([k, label]) => (
        <Link key={k} href={`/staff/accounting?${qs(k)}`} aria-current={k === view ? 'page' : undefined} className={k === view ? 'pb pb--primary' : 'pb'}>{label}</Link>))}</nav>
      <Card title={VIEWS[view]}>
        <form method="get" action="/staff/accounting" className="pf pf--inline">
          <input type="hidden" name="view" value={view} />
          {asOf ? null : <><label className="pl" htmlFor="lg-from">From</label><input id="lg-from" type="date" name="from" defaultValue={String(d.from ?? '')} className="pi" /></>}
          <label className="pl" htmlFor="lg-to">{asOf ? 'As of' : 'To'}</label><input id="lg-to" type="date" name="to" defaultValue={String(d.to ?? '')} className="pi" />
          {view === 'gl' ? <><label className="pl" htmlFor="lg-acc">Account (blank: all)</label><input id="lg-acc" name="account" inputMode="numeric" maxLength={4} defaultValue={sp.account ?? ''} className="pi" style={{ width: '6rem' }} /></> : null}
          <span className="pf__end"><button className="pb">Show</button> <a className="pb" href={`/staff/accounting/export?${qs(view, { format: 'csv', ...acct })}`}>Download CSV</a> <a className="pb" href={`/staff/accounting/export?${qs(view, { format: 'pdf', ...acct })}`}>Download PDF</a></span>
        </form>
        {Number(d.problems) > 0 ? <p role="alert" className="pm" style={{ marginTop: '.5rem' }}>{Number(d.problems)} money events could not be posted. They are on the To do list for Finance.</p> : null}
      </Card>
      {ledgerTables(d).map((t) => (
        <Card key={t.title} title={t.title}>
          {t.rows.length === 0 ? <p className="pm">Nothing in this period.</p> : (
            <div style={{ overflowX: 'auto' }} tabIndex={0} role="region" aria-label={t.title}><table className="ptable" role="table" data-testid={`ledger-${view}`}><caption className="sr-only">{t.title}</caption>
              <thead role="rowgroup"><tr role="row">{t.head.map((h) => <th key={h} scope="col" role="columnheader">{h}</th>)}</tr></thead>
              <tbody role="rowgroup">{t.rows.map((r, i) => <tr key={i} role="row">{r.map((c, k) => <td key={k} role="cell" data-l={t.head[k] || undefined}>{c}</td>)}</tr>)}</tbody></table></div>)}
        </Card>))}
      {view === 'journal' ? (
        <>
          <Card title="Write a manual entry">
            <p className="pm" style={{ marginBottom: '.5rem' }}>For what the books do not post themselves: a GST/HST remittance, an opening balance, a device written off, a correction. Debits must equal credits. Entries are never changed; reverse one instead. Expenses are added on <Link href="/staff/money">Money</Link>.</p>
            <ActForm call="staff_do" name="ledger_entry" label="Post the entry" done="Posted.">
              <label className="pl" htmlFor="le-d">Date</label><input id="le-d" type="date" name="posted_on" className="pi" />
              <label className="pl" htmlFor="le-m">What it is for</label><input id="le-m" name="memo" required minLength={2} maxLength={300} className="pi" />
              <label className="pl" htmlFor="le-r">Reference (optional)</label><input id="le-r" name="ref" maxLength={80} className="pi" />
              {LINES.map((i) => <span key={i} style={{ display: 'flex', flexWrap: 'wrap', gap: '.4rem', width: '100%' }}>
                <label className="pl" htmlFor={`le-a${i}`}>Account {i}</label><select id={`le-a${i}`} name={`account_${i}`} defaultValue="" className="pi"><option value="">None</option>{accounts.map((a) => <option key={a.code} value={a.code}>{a.code} {a.name}</option>)}</select>
                <label className="pl" htmlFor={`le-dr${i}`}>Debit {i}</label><input id={`le-dr${i}`} name={`debit_${i}`} inputMode="decimal" className="pi" style={{ width: '7rem' }} />
                <label className="pl" htmlFor={`le-cr${i}`}>Credit {i}</label><input id={`le-cr${i}`} name={`credit_${i}`} inputMode="decimal" className="pi" style={{ width: '7rem' }} /></span>)}
            </ActForm>
          </Card>
          <Card title="Reverse an entry">
            <ActForm call="staff_do" name="ledger_entry" hidden={{ action: 'reverse' }} label="Reverse it" confirm="Post a reversing entry?" done="Reversed."><label className="pl" htmlFor="lr-id">Entry number</label><input id="lr-id" name="id" inputMode="numeric" required className="pi" style={{ width: '7rem' }} /></ActForm>
          </Card>
          <Card title="Close a month">
            <p className="pm" style={{ marginBottom: '.5rem' }}>A closed month takes no manual entry or expense; anything posted for it by itself lands on the first open day after. Close a month once the bank statement matches.</p>
            <ActForm call="staff_do" name="ledger_period" label="Close the month" confirm="Close this month?" done="Closed."><label className="pl" htmlFor="lp-m">Month (any day in it)</label><input id="lp-m" type="date" name="month" required className="pi" /></ActForm>
            {periods.length ? <ul style={{ marginTop: '.6rem' }}>{periods.map((p) => <li key={p.month} className="pm">{monthYear(p.month)} closed {shortDay(p.closed_at)}{p.by ? ` by ${p.by}` : ''}</li>)}</ul> : <p className="pm" style={{ marginTop: '.5rem' }}>No month is closed yet.</p>}
            {me.role === 'admin' && periods.length ? <ActForm call="staff_do" name="ledger_period" hidden={{ action: 'reopen' }} label="Reopen" done="Reopened.">
              <label className="pl" htmlFor="lp-r">Month</label><select id="lp-r" name="month" className="pi">{periods.map((p) => <option key={p.month} value={p.month}>{monthYear(p.month)}</option>)}</select></ActForm> : null}
          </Card>
        </>
      ) : null}
    </>
  );
}
