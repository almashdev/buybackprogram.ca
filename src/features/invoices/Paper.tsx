import { cadExact } from '@/lib/cad';
import { longDate } from '@/lib/dates';
import { METHODS, taxLabel, type Doc } from './doc';
import './invoice.css';

/** The invoice itself, the same on the staff page and on the recipient's page. */
export function Paper({ doc: d, heading: H = 'h2' }: { doc: Doc; heading?: 'h1' | 'h2' }) {
  const dead = d.state === 'void' || d.replaced;
  return (
    <article className="inv" data-testid="invoice-paper">
      <header className="inv__top"><div><H className="inv__no">{d.sent ? `Invoice ${d.number}` : 'Invoice, draft'}</H>{d.version > 1 ? <p className="inv__q">Version {d.version}</p> : null}</div>
        <p className={`inv__state${d.late ? ' is-late' : d.state === 'paid' ? ' is-paid' : ''}`}>{d.state === 'void' ? 'Cancelled' : d.replaced ? 'Replaced' : !d.sent ? 'Not sent' : d.state === 'paid' ? 'Paid' : d.late ? 'Late' : d.state === 'partly_paid' ? 'Partly paid' : 'To pay'}</p></header>
      {d.state === 'void' ? <p className="inv__note">This invoice is cancelled. There is nothing to pay.</p> : null}
      <dl className="inv__facts">
        <div><dt>From</dt><dd><b>{d.from.name}</b>{d.from.address ? <><br />{d.from.address}</> : null}{d.from.hst_number && d.hst_cents ? <><br />GST/HST {d.from.hst_number}</> : null}</dd></div>
        <div><dt>To</dt><dd><b>{d.to.company ?? d.to.name}</b>{d.to.company && d.to.name ? <><br />{d.to.name}</> : null}{d.to.address ? <><br /><span className="inv__pre">{d.to.address}</span></> : null}{d.to.email ? <><br />{d.to.email}</> : null}</dd></div>
        <div><dt>Date</dt><dd>{d.issued_on ? longDate(d.issued_on) : 'The day it is sent'}</dd>
          <dt className="inv__due">Due</dt><dd>{d.due_on ? longDate(d.due_on) : 'Set when it is sent'}</dd></div>
      </dl>
      <table className="inv__lines"><caption className="sr-only">What the invoice is for</caption><thead><tr><th scope="col">For</th><th scope="col" className="inv__num">Amount</th></tr></thead>
        <tbody>{d.lines.map((l, i) => <tr key={i}><td>{l.description}<span className="inv__q">{l.quantity !== 1 ? `${l.quantity} x ${cadExact(l.unit_cents)}` : ''}{l.quantity !== 1 && !l.hst && d.hst_cents ? ', ' : ''}{!l.hst && d.hst_cents ? 'no HST' : ''}</span></td><td className="inv__num">{cadExact(l.amount_cents)}</td></tr>)}</tbody></table>
      <dl className="inv__sum">
        {d.hst_cents ? <><div><dt>Before tax</dt><dd>{cadExact(d.subtotal_cents)}</dd></div><div><dt>{taxLabel(d.hst_bps)}</dt><dd>{cadExact(d.hst_cents)}</dd></div></> : null}
        <div className="inv__total"><dt>Total</dt><dd>{cadExact(d.total_cents)}</dd></div>
        {dead ? null : d.payments.map((p, i) => <div key={i}><dt>Paid {longDate(p.on)}, {METHODS[p.method]}</dt><dd>{cadExact(-p.amount_cents)}</dd></div>)}
        {!dead && d.sent && d.paid_cents ? <div className="inv__total"><dt>To pay</dt><dd>{cadExact(d.owed_cents)}</dd></div> : null}
      </dl>
      {d.notes ? <p className="inv__pre inv__note">{d.notes}</p> : null}
      {!dead && d.owed_cents > 0 && (d.pay.etransfer || d.pay.bank) ? <section className="inv__pay"><h3>How to pay</h3>
        {d.pay.etransfer ? <p>Interac e-Transfer to <b>{d.pay.etransfer}</b>. Write {d.sent ? <b>{d.number}</b> : 'the invoice number'} in the message.</p> : null}
        {d.pay.bank ? <p className="inv__pre">{d.pay.bank}</p> : null}</section> : null}
    </article>
  );
}
