'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { cadExact } from '@/lib/cad';
import { findPeople, saveInvoice } from './actions';
import { beforeTax, cents, filled, lineCents, missing, personLabel, taxLabel, totals, typed, type Draft, type Form, type Line, type Person } from './doc';
import './invoice.css';

/** Write an invoice, or change one. What is typed lives here, so a refusal never empties the form. A sent invoice gets a new version. */
export function Editor({ id, start, form, linked, today }: { id?: string; start?: Draft; form: Form; /** the lead or partner it is tied to now */ linked?: string | null; today: string }) {
  const router = useRouter(), [busy, go] = useTransition();
  const fresh = (key: number): Line => ({ key, description: '', quantity: '1', price: '', hst: form.hst_on, item_id: null });
  const p0 = form.pick;
  const [d, setD] = useState<Draft>(start ?? { name: p0?.name ?? '', company: p0?.company ?? '', email: p0?.email ?? '', address: '', due_on: '', notes: '', lines: [fresh(1)] });
  const [who, setWho] = useState<Person | null>(start ? null : p0), [tied, setTied] = useState(start ? linked ?? null : null);
  const [q, setQ] = useState(''), [found, setFound] = useState<Person[] | null>(null), [err, setErr] = useState('');
  const set = (k: keyof Omit<Draft, 'lines'>) => (e: { target: { value: string } }) => setD((x) => ({ ...x, [k]: e.target.value }));
  const edit = (key: number, x: Partial<Line>) => setD((o) => ({ ...o, lines: o.lines.map((l) => (l.key === key ? { ...l, ...x } : l)) }));
  const next = Math.max(0, ...d.lines.map((l) => l.key)) + 1, need = missing(d), t = totals(d, form.hst_bps);
  const pick = (p: Person) => { setWho(p); setTied(null); setFound(null); setQ(''); setD((x) => ({ ...x, name: p.name ?? '', company: p.company ?? '', email: p.email ?? '' })); };
  const search = () => go(async () => { const r = await findPeople(q); if (typeof r === 'string') setErr(r); else { setErr(''); setFound(r); } });
  const addSold = (itemId: string) => {
    const s = form.items.find((x) => x.id === itemId); if (!s) return;
    const l = { ...fresh(next), description: `${s.title} (${s.number})`, price: (beforeTax(s.price_cents, form.hst_on ? form.hst_bps : 0) / 100).toFixed(2), item_id: s.id };
    setD((x) => ({ ...x, lines: [...x.lines.filter((y) => y.description.trim() || y.price.trim()), l] }));
  };
  const save = () => go(async () => {
    setErr('');
    const tie = who ? (who.kind === 'lead' ? { lead_id: who.id, partner_id: null } : { lead_id: null, partner_id: who.id }) : id && linked && !tied ? { lead_id: null, partner_id: null } : {};
    const r = await saveInvoice({ ...(id ? { id } : {}), ...tie, to_name: d.name, to_company: d.company, to_email: d.email, to_address: d.address, due_on: d.due_on, notes: d.notes, lines: filled(d) });
    if ('message' in r) setErr(r.message); else router.push(`/staff/invoices/${r.id}`);
  });
  const left = form.items.filter((x) => !d.lines.some((l) => l.item_id === x.id)), tie = who ? personLabel(who) : tied;
  return (
    <>
      <section className="pc"><h2>Who it is for</h2>
        {tie ? <p className="pm" style={{ marginBottom: '.75rem' }}>Tied to {tie}. <button type="button" className="underline" onClick={() => { setWho(null); setTied(null); }}>Untie</button></p> : null}
        <form className="pf pf--inline" role="search" style={{ marginBottom: '.75rem' }} onSubmit={(e) => { e.preventDefault(); search(); }}><label className="pl" htmlFor="iv-q">Find a lead or a partner (optional)</label><input id="iv-q" type="search" className="pi" value={q} onChange={(e) => setQ(e.target.value)} maxLength={60} autoComplete="off" /><button className="pb btn--sm" disabled={busy}>Find</button></form>
        {found ? <ul className="plist" aria-label="People found" style={{ marginBottom: '.75rem' }}>{found.length ? found.map((p) => <li key={p.id}><button type="button" className="underline text-left" onClick={() => pick(p)}>{personLabel(p)}</button> <span className="pm">{p.kind}</span></li>) : <li>Nobody found. Type the name below.</li>}</ul> : null}
        <div className="inv-form">
          <div><label className="pl" htmlFor="iv-name">Name</label><input id="iv-name" className="pi" value={d.name} onChange={set('name')} maxLength={120} autoComplete="off" /></div>
          <div><label className="pl" htmlFor="iv-company">Company</label><input id="iv-company" className="pi" value={d.company} onChange={set('company')} maxLength={120} autoComplete="off" /></div>
          <div><label className="pl" htmlFor="iv-email">Email</label><input id="iv-email" type="email" className="pi" value={d.email} onChange={set('email')} maxLength={200} autoComplete="off" /></div>
          <div><label className="pl" htmlFor="iv-due">Due date (empty: {form.due_days} days after it is sent)</label><input id="iv-due" type="date" className="pi" value={d.due_on} min={start?.due_on && start.due_on < today ? start.due_on : today} onChange={set('due_on')} /></div>
          <div className="inv-form__all"><label className="pl" htmlFor="iv-address">Address (optional)</label><textarea id="iv-address" className="pi" rows={3} value={d.address} onChange={set('address')} maxLength={300} /></div>
        </div>
      </section>
      <section className="pc"><h2>What it is for</h2>
        {d.lines.map((l, i) => { const n = typed(l.quantity) ?? 1, u = cents(l.price) ?? 0; return (
          <div key={l.key} className="inv-row" role="group" aria-label={`Line ${i + 1}`}>
            <div className="inv-row__for"><label className="pl" htmlFor={`iv-d${l.key}`}>For</label><input id={`iv-d${l.key}`} className="pi" value={l.description} onChange={(e) => edit(l.key, { description: e.target.value })} maxLength={300} /></div>
            <div><label className="pl" htmlFor={`iv-n${l.key}`}>Quantity</label><input id={`iv-n${l.key}`} className="pi" inputMode="decimal" value={l.quantity} onChange={(e) => edit(l.key, { quantity: e.target.value })} maxLength={12} /></div>
            <div><label className="pl" htmlFor={`iv-p${l.key}`}>Price each, $</label><input id={`iv-p${l.key}`} className="pi" inputMode="decimal" value={l.price} onChange={(e) => edit(l.key, { price: e.target.value })} maxLength={14} /></div>
            <div className="inv-row__end"><label className="pm"><input type="checkbox" checked={l.hst} onChange={(e) => edit(l.key, { hst: e.target.checked })} /> Add HST</label>
              {d.lines.length > 1 ? <button type="button" className="underline pm" onClick={() => setD((x) => ({ ...x, lines: x.lines.filter((y) => y.key !== l.key) }))}>Take off line {i + 1}</button> : null}
              <b>{Number.isFinite(n) && Number.isFinite(u) ? cadExact(lineCents(n, u)) : ''}</b></div>
          </div>); })}
        <p className="pf__end" style={{ marginTop: '.5rem' }}>{d.lines.length < 50 ? <button type="button" className="pb btn--sm" onClick={() => setD((x) => ({ ...x, lines: [...x.lines, fresh(next)] }))}>Add a line</button> : null}</p>
        {left.length && d.lines.length < 50 ? <div className="inv-form" style={{ marginTop: '.75rem' }}><div><label className="pl" htmlFor="iv-sold">Add a device sold in the shop</label><select id="iv-sold" className="pi" value="" onChange={(e) => addSold(e.target.value)}><option value="">Choose a device</option>{left.map((s) => <option key={s.id} value={s.id}>{s.number}: {s.title}, {cadExact(s.price_cents)}</option>)}</select></div></div> : null}
        <dl className="inv__sum" aria-live="polite">{t.hst ? <><div><dt>Before tax</dt><dd>{cadExact(t.subtotal)}</dd></div><div><dt>{taxLabel(form.hst_bps)}</dt><dd>{cadExact(t.hst)}</dd></div></> : null}<div className="inv__total"><dt>Total</dt><dd data-testid="invoice-total">{cadExact(t.total)}</dd></div></dl>
        {t.hst && !form.hst_ready ? <p className="pm" style={{ marginTop: '.5rem' }}><b>You can save this, not send it: our GST/HST number is not in Settings yet.</b></p> : null}
      </section>
      <section className="pc"><h2>Note and save</h2>
        <div className="inv-form"><div className="inv-form__all"><label className="pl" htmlFor="iv-notes">Note on the invoice (optional)</label><textarea id="iv-notes" className="pi" rows={3} value={d.notes} onChange={set('notes')} maxLength={2000} /></div></div>
        <p className="pf__end" style={{ marginTop: '.75rem' }}><button type="button" className="pb pb--primary" data-bm="primary" disabled={busy || need.length > 0} title={need.length ? `Still needed: ${need.join(', ')}.` : busy ? 'One moment: this is still working.' : undefined} onClick={save}>{busy ? 'Working' : id ? 'Save the changes' : 'Save the draft'}</button>
          {need.length ? <span className="pm">Still needed: {need.join(', ')}.</span> : <span className="pm">Nothing is sent yet.</span>}</p>
        {err ? <p role="alert" className="pf__err">{err}</p> : null}
      </section>
    </>
  );
}
