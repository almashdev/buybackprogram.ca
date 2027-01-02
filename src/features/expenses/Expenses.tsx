import { ActForm } from '@/features/portal/Act';
import { Badge, Card, Table } from '@/features/portal/ui';
import { ReceiptFile } from '@/features/uploads/parts';
import { cadExact } from '@/lib/cad';
import { ADDED, CHECK_INTRO, COMPANY, dollars, type Draft, type Expense, type ExpenseView } from './words';

// The expenses of a month on Money, for Finance and Admin: receipts, who paid, paid back, and the costs that come back every month.
const From = ({ id }: { id: string }) => <><label className="pl" htmlFor={id}>Paid from</label><select id={id} name="paid_from" className="pi"><option value="1010">Bank account</option><option value="1020">Cash</option></select></>;

function DraftForm({ d }: { d: Draft }) {
  return <div>
    <ActForm call="staff_do" name="expense_draft_confirm" hidden={{ id: d.id }} label="Confirm" variant="primary" done="In the books. Add its receipt next.">
      <label className="pl" htmlFor={`dr-d-${d.id}`}>Date paid</label><input id={`dr-d-${d.id}`} name="spent_on" type="date" className="pi" defaultValue={d.due_on} required />
      <label className="pl" htmlFor={`dr-a-${d.id}`}>Total paid in dollars, tax included</label><input id={`dr-a-${d.id}`} name="$:amount_cents" className="pi" inputMode="decimal" defaultValue={dollars(d.amount_cents)} required style={{ width: '8rem' }} />
      <label className="pl" htmlFor={`dr-t-${d.id}`}>GST/HST on the bill (optional)</label><input id={`dr-t-${d.id}`} name="$:tax_cents" className="pi" inputMode="decimal" defaultValue={d.tax_cents ? dollars(d.tax_cents) : ''} style={{ width: '8rem' }} />
    </ActForm>
    <div style={{ marginTop: '.5rem' }}><ActForm call="staff_do" name="expense_draft_skip" hidden={{ id: d.id }} label="Not this month" inline confirm="Skip this one? It comes back next month." done="Skipped." /></div>
  </div>;
}
const Receipt = ({ id, current, at }: { id: string; current?: string; /** two lists can hold the same expense */ at: string }) => <>
  <ReceiptFile expenseId={id} current={current} />
  {current ? null : <details style={{ marginTop: '.5rem' }}><summary className="pm">There is no receipt</summary><ActForm call="staff_do" name="expense_no_receipt" hidden={{ id }} label="Save" done="Saved.">
    <label className="pl" htmlFor={`${at}-${id}`}>Why? For example: bank fee on the statement</label><input id={`${at}-${id}`} name="why" className="pi" maxLength={200} required /></ActForm></details>}
</>;

/** What waits for Finance, over every month: the list the monthly To do opens. */
export function ExpenseCheck({ v, always }: { v: ExpenseView; always?: boolean }) {
  const { drafts, missing } = v.waiting;
  if (!drafts.length && !missing.length) return always ? <Card id="check" title="Expenses to check"><p className="pm">Nothing waits. Every expense has its receipt and every repeating cost is confirmed.</p></Card> : null;
  return <Card id="check" title="Expenses to check" warn>
    <p className="pm" style={{ marginBottom: '.5rem' }}>{CHECK_INTRO}</p>
    {drafts.length ? <Table caption="Repeating costs that wait" list={{ tools: false }} rows={drafts} cols={[{ head: 'Repeating cost', cell: (d) => <b>{d.vendor}</b> }, { head: 'Category', cell: (d) => d.category }, { head: 'Due', cell: (d) => d.due_on }, { head: 'Who paid', cell: (d) => d.paid_by ?? COMPANY }, { head: 'Amount', num: true, cell: (d) => cadExact(d.amount_cents) },
      { head: '', cell: (d) => <details><summary className="pl" style={{ cursor: 'pointer' }}>Confirm or skip</summary><DraftForm d={d} /></details> }]} /> : null}
    {missing.length ? <div style={{ marginTop: drafts.length ? '1rem' : 0 }}><Table caption="Expenses without a receipt" rows={missing} cols={[{ head: 'No receipt yet', cell: (e) => <b>{e.vendor}</b> }, { head: 'Category', cell: (e) => e.category }, { head: 'Date', cell: (e) => e.spent_on }, { head: 'Amount', num: true, cell: (e) => cadExact(e.amount_cents) },
      { head: '', cell: (e) => <details><summary className="pl" style={{ cursor: 'pointer' }}>Add the receipt</summary><Receipt id={e.id} at="nc" /></details> }]} /></div> : null}
  </Card>;
}

function Paid({ e }: { e: Expense }) {
  if (!e.paid_by) return <>{COMPANY}</>;
  if (e.paid_back_on) return <>{e.paid_by}, <Badge tone="ok">paid back {e.paid_back_on}</Badge>{e.paid_back_by ? <span className="pm"> recorded by {e.paid_back_by}</span> : null}
    {e.mine ? null : <ActForm call="staff_do" name="expense_paid_back_undo" hidden={{ id: e.id }} label="Not paid back" inline confirm="Undo this? The books owe the person again." done="Undone." />}</>;
  return <>{e.paid_by} <Badge tone="warm">not paid back</Badge>
    {e.mine ? <p className="pm">A colleague records that you were paid back.</p> : <details><summary className="pm" style={{ cursor: 'pointer' }}>Record the pay back</summary>
      <ActForm call="staff_do" name="expense_paid_back" hidden={{ id: e.id }} label={`Paid back ${cadExact(e.amount_cents)}`} done="Recorded.">
        <p className="pm">This only records it. Send the money from the bank yourself.</p>
        <label className="pl" htmlFor={`pb-d-${e.id}`}>Day it was paid back</label><input id={`pb-d-${e.id}`} name="on" type="date" className="pi" min={e.spent_on} required />
        <label className="pl" htmlFor={`pb-f-${e.id}`}>From</label><select id={`pb-f-${e.id}`} name="from" className="pi"><option value="1010">Bank account</option><option value="1020">Cash</option></select>
      </ActForm></details>}</>;
}

export function ExpensesCard({ v, final }: { v: ExpenseView; final: boolean }) {
  return <Card id="expenses" title="Expenses">
    {!final ? <ActForm call="staff_do" name="expense_add" label="Add the expense" done={ADDED}>
      <label className="pl" htmlFor="ex-d">Date paid</label><input id="ex-d" name="spent_on" type="date" className="pi" required />
      <label className="pl" htmlFor="ex-c">Category</label><select id="ex-c" name="category" className="pi">{v.categories.map((c) => <option key={c.slug} value={c.slug}>{c.label}</option>)}</select>
      <label className="pl" htmlFor="ex-a">Total paid in dollars, tax included</label><input id="ex-a" name="$:amount_cents" className="pi" inputMode="decimal" required style={{ width: '8rem' }} />
      <label className="pl" htmlFor="ex-t">GST/HST on the bill (optional)</label><input id="ex-t" name="$:tax_cents" className="pi" inputMode="decimal" style={{ width: '8rem' }} />
      <label className="pl" htmlFor="ex-w">Who paid</label><select id="ex-w" name="paid_by" className="pi"><option value="">{COMPANY}</option>{v.people.map((p) => <option key={p.id} value={p.id}>{p.name}, with their own money</option>)}</select>
      <From id="ex-p" />
      <label className="pl" htmlFor="ex-v">Paid to</label><input id="ex-v" name="vendor" className="pi" maxLength={120} required />
      <label className="pl" htmlFor="ex-n">Note (optional)</label><input id="ex-n" name="note" className="pi" maxLength={300} />
      <label className="pm"><input type="checkbox" name="b:repeat" /> It comes back every month: wait for me to confirm the next one</label></ActForm> : null}
    <Table caption="Expenses" rows={v.expenses} empty="No expenses this month." cols={[{ head: 'Date', cell: (e) => e.spent_on }, { head: 'Category', cell: (e) => `${e.category} (${e.gl})` }, { head: 'Paid to', cell: (e) => e.vendor + (e.note ? `: ${e.note}` : '') }, { head: 'Amount', num: true, cell: (e) => cadExact(e.amount_cents) },
      { head: 'Who paid', cell: (e) => <Paid e={e} /> },
      { head: 'Receipt', cell: (e) => <>{e.receipt ? <a href={`/files/${e.receipt.id}`} target="_blank" rel="noopener">Open the receipt</a> : e.no_receipt_why ? <span className="pm">None: {e.no_receipt_why}</span> : <Badge tone="warm">missing</Badge>}
        <details><summary className="pm" style={{ cursor: 'pointer' }}>{e.receipt ? 'Replace it' : 'Add the receipt'}</summary><Receipt id={e.id} current={e.receipt?.id} at="ne" /></details></> },
      { head: '', cell: (e) => !final && !e.paid_back_on ? <ActForm call="staff_do" name="expense_remove" hidden={{ id: e.id }} label="Remove" inline confirm="Remove this expense?" done="Removed." /> : null }]} />
    {v.repeats.length ? <div style={{ marginTop: '1rem' }}><Table caption="Costs that come back every month" list={{ tools: false }} rows={v.repeats} cols={[{ head: 'Every month', cell: (r) => <b>{r.vendor}</b> }, { head: 'Category', cell: (r) => r.category }, { head: 'Who pays', cell: (r) => r.paid_by ?? COMPANY }, { head: 'Next', cell: (r) => r.next_on }, { head: 'Amount', num: true, cell: (r) => cadExact(r.amount_cents) },
      { head: '', cell: (r) => <ActForm call="staff_do" name="expense_repeat_stop" hidden={{ id: r.id }} label="Stop" inline confirm="Stop this cost? No new draft comes." done="Stopped." /> }]} /></div> : null}
  </Card>;
}
