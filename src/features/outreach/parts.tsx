import { ActForm } from '@/features/portal/Act';
import { CHECKED, KIND, STEP, messageWord, type Message, type Prospect } from './words';

/** One company, to add or to change. */
export function CompanyForm({ p }: { p?: Prospect }) {
  const id = p ? 'oc' : 'on';
  return (
    <ActForm call="staff_do" name="outreach_save" hidden={p ? { id: p.id } : {}} label={p ? 'Save the change' : 'Add the company'} variant="primary" done={p ? 'Saved.' : 'Added. It is at the top of Companies.'}>
      <label className="pl" htmlFor={`${id}-k`}>Kind</label><select id={`${id}-k`} name="kind" className="pi" defaultValue={p?.kind ?? 'bulk'}><option value="bulk">{KIND.bulk}</option><option value="partner">{KIND.partner}</option></select>
      <label className="pl" htmlFor={`${id}-c`}>Company</label><input id={`${id}-c`} name="company" className="pi" maxLength={120} required defaultValue={p?.company} />
      <label className="pl" htmlFor={`${id}-p`}>City or town</label><input id={`${id}-p`} name="place" className="pi" maxLength={80} required defaultValue={p?.place} />
      <label className="pl" htmlFor={`${id}-w`}>Their website</label><input id={`${id}-w`} name="website" className="pi" inputMode="url" autoCapitalize="none" maxLength={300} defaultValue={p?.website ?? ''} placeholder="company.example" />
      <label className="pl" htmlFor={`${id}-e`}>Business email</label><input id={`${id}-e`} name="email" type="email" className="pi" maxLength={200} required defaultValue={p?.email} />
      <label className="pl" htmlFor={`${id}-u`}>The page of their website with this address</label><input id={`${id}-u`} name="found_url" className="pi" inputMode="url" autoCapitalize="none" maxLength={500} defaultValue={p?.found_url ?? ''} placeholder="company.example/contact" />
      <label className="pl" htmlFor={`${id}-d`}>Day you saw it there</label><input id={`${id}-d`} name="found_on" type="date" className="pi" defaultValue={p?.found_on ?? ''} />
      <label className="pl" htmlFor={`${id}-f`}>Why our message fits their work</label><input id={`${id}-f`} name="fits" className="pi" maxLength={300} required defaultValue={p?.fits} placeholder="They have a delivery team with phones" />
      <label className="pm"><input type="checkbox" name="b:no_refusal" /> {CHECKED}</label>
      <details open={p?.basis === 'consent'}><summary className="pm" style={{ cursor: 'pointer', padding: '.65rem 0' }}>A free or personal address: they agreed to hear from us</summary>
        <div className="pf"><label className="pl" htmlFor={`${id}-n`}>How they agreed, in their words</label><input id={`${id}-n`} name="consent_note" className="pi" maxLength={300} defaultValue={p?.consent_note ?? ''} />
          <label className="pl" htmlFor={`${id}-y`}>On which day</label><input id={`${id}-y`} name="consent_on" type="date" className="pi" defaultValue={p?.consent_on ?? ''} /></div></details>
    </ActForm>
  );
}
/** The exact text of each message, the first one open. */
export function Messages({ rows, open = 1 }: { rows: Message[]; open?: number }) {
  return <>{rows.map((m) => <details key={m.step} open={m.step === open} style={{ borderTop: '1px solid var(--p-line)' }}><summary style={{ cursor: 'pointer', padding: '.65rem 0' }}><b>{STEP[m.step]}</b>: {m.subject} <span className="pm">{messageWord(m)}</span></summary>
    <p style={{ whiteSpace: 'pre-line', padding: '0 0 .75rem' }}>{`Hello,\n\n${m.body}`}</p></details>)}</>;
}
