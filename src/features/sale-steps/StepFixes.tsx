import { ActForm } from '@/features/portal/Act';
import { Card, when } from '@/features/portal/ui';
import { fieldTime, fixLine, INTRO, lastStep, open, shut, TITLE, type Step, type StepFix } from './words';

/** The sale page: undo the last step, or correct the time of a step. Shown to the roles that do the steps; the database decides. */
export function StepFixes({ id, steps, fixes }: { id: string; steps: Step[]; fixes: StepFix[] }) {
  const may = open(steps), last = lastStep(steps), no = shut(steps);
  if (!steps.length && !fixes.length) return null;
  return <Card id="steps" title={TITLE}>
    {no ? <p className="pm">{no}</p> : null}
    {may.length ? <details><summary className="pl" style={{ cursor: 'pointer' }}>Undo a step or correct its time</summary>
      <p className="pm" style={{ margin: '.5rem 0' }}>{INTRO}</p>
      {last ? last.stays ? <p className="pm"><b>{last.name}</b>, {when(last.at)}: {last.stays}</p>
        : <ActForm call="staff_do" name="sale_step_undo" hidden={{ id, step: last.step }} label={`Undo "${last.name}"`} variant="danger" confirm={`Undo "${last.name}"? The sale goes back one step. Nobody is told.`} done="Undone. Nobody was told.">
          <label className="pl" htmlFor="su-why">What was wrong with &quot;{last.name}&quot; ({when(last.at)})?</label><input id="su-why" name="reason" className="pi" maxLength={300} required /></ActForm> : null}
      <hr style={{ margin: '1rem 0', borderColor: 'var(--p-line)' }} />
      <ActForm call="staff_do" name="sale_step_move" hidden={{ id }} label="Correct the time" done="Corrected. Nobody was told.">
        <label className="pl" htmlFor="sm-st">Step</label><select id="sm-st" name="step" className="pi">{may.map((s) => <option key={s.step} value={s.step}>{s.name}, {when(s.at)}</option>)}</select>
        <label className="pl" htmlFor="sm-at">When it really happened (Toronto)</label><input id="sm-at" name="at" type="datetime-local" className="pi" defaultValue={fieldTime(may[0]!.at)} required />
        <label className="pl" htmlFor="sm-why">Why does it change?</label><input id="sm-why" name="reason" className="pi" maxLength={300} required /></ActForm></details> : null}
    {fixes.length ? <ul style={{ marginTop: '.5rem' }}>{fixes.map((f) => <li key={f.at} className="pm" style={{ padding: '.3rem 0' }}>{fixLine(f)}</li>)}</ul> : null}
  </Card>;
}
