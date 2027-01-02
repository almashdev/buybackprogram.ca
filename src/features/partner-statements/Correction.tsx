import { WAYS } from './doc';

/** The fields of a correction (two staff pages use them). The phone's number keys have no minus, so the direction is its own choice. */
export function CorrectionFields() {
  return <>
    <label className="pl" htmlFor="pc-w">What to do</label><select id="pc-w" name="way" className="pi">{WAYS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
    <label className="pl" htmlFor="pc-c">Amount, $</label><input id="pc-c" name="$:cents" className="pi" inputMode="decimal" required maxLength={12} autoComplete="off" />
    <label className="pl" htmlFor="pc-r">What it corrects (the partner reads it)</label><input id="pc-r" name="reason" className="pi" required minLength={5} maxLength={200} autoComplete="off" /></>;
}
