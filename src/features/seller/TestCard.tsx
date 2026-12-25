import { stop } from '@/lib/dates';
import { qrSvgPath } from '@/portable/checklist/qr';
import { ORIGIN } from '@/lib/site-seo';
import { longWhen } from '@/lib/dates';
import { SellerForm, type Target } from './forms';
import { PhotoGrid } from './PhotoGrid';

interface Row { key: string; section: string; label: string; outcome: string; grade: string | null; reason: string | null; doc_ids: string[]; found: string | null }
interface Grade { overall: string | null; counts: { pass: number; fail: number; skipped: number; not_possible: number }; differences?: Array<{ key: string; label: string; here: string }> }
export interface DeviceTests { n: number; model_name: string; can_start: boolean; accessory_cut_cents: number;
  self: { status: string; token: string | null; finished_at: string | null; grade: Grade; results: Row[] } | null; staff: { finished_at: string | null; grade: Grade; results: Row[] } | null }
const box = 'rounded-xl border border-border bg-card p-6';
const h2 = 'font-[var(--font-clash)] text-navy text-xl font-semibold mb-3';
const WORD: Record<string, [string, string]> = { pass: ['Passed', 'text-emerald-700'], na: ['Not on this phone', 'text-grey-text'], fail: ['Failed', 'text-destructive'], skipped: ['Skipped', 'text-navy'], unsupported: ['Could not run in the browser', 'text-grey-text'], review: ['To be read by our team', 'text-grey-text'] };
const GRADE: Record<string, string> = { A: 'Like new', B: 'Good', C: 'Fair', D: 'Broken', P: 'For parts' };

function Results({ rows, q, open }: { rows: Row[]; q: string; open?: boolean }) {
  const sections = [...new Set(rows.map((r) => r.section))];
  // failed and skipped first: they are what changes a price, so they are never folded away
  const loud = rows.filter((r) => r.outcome === 'fail' || r.outcome === 'skipped');
  const line = (r: Row) => { const [word, tone] = WORD[r.outcome] ?? [r.outcome, 'text-navy']; return (
    <li key={r.key} className="py-2 text-sm flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"><span className="text-navy">{r.label}</span>
      <span className="text-right"><span className={`font-semibold ${tone}`}>{r.found && r.outcome !== 'skipped' ? r.found : word}</span>{r.reason ? <span className="text-grey-text"> ({r.reason})</span> : null}</span>
      {r.doc_ids.length ? <PhotoGrid ids={r.doc_ids} q={q} name={`${r.label}, photo`} className="w-full" small /> : null}</li>); };
  return (
    <div>
      {loud.length ? <div className="rounded-lg border border-destructive/40 p-3 mb-3" data-testid="tests-loud"><p className="text-sm font-semibold text-navy">Failed or skipped</p><ul className="divide-y divide-border">{loud.map(line)}</ul></div> : null}
      <details open={open}><summary className="cursor-pointer text-sm underline text-navy">Every result ({rows.length})</summary>
        {sections.map((s) => <div key={s} className="mt-3"><p className="text-xs uppercase tracking-wider text-grey-text">{s}</p><ul className="divide-y divide-border">{rows.filter((r) => r.section === s).map(line)}</ul></div>)}</details>
    </div>
  );
}

// The device tests on the seller's sale page: the QR code that opens the self-test on the phone being sold, the
// self-test results, and after inspection every result of our own test with its photos.
export function TestCard({ tests, target, readOnly }: { tests: DeviceTests[]; target: Target; readOnly?: boolean }) {
  const q = target.token ? `?t=${target.token}` : '';
  return (
    <>{tests.map((t) => {
      const link = t.self?.token ? `${ORIGIN}/test/${t.self.token}` : null, qr = link ? qrSvgPath(link) : null;
      if (!t.self && !t.staff && (!t.can_start || readOnly)) return null;
      return (
        <section key={t.n} className={box} data-testid="device-tests">
          <h2 className={h2}>{t.staff ? 'What our tests found' : 'Test your phone'}{tests.length > 1 ? `: ${t.n}. ${t.model_name}` : ''}</h2>
          {t.staff ? <>
            <p className="text-grey-text text-sm mb-3">We tested your {t.model_name} on {stop(longWhen(t.staff.finished_at))} Grade found: <b className="text-navy">{GRADE[t.staff.grade.overall ?? 'A']}</b>. Each result is below, with the photo where one was taken.</p>
            {t.staff.grade.differences?.length ? <p className="text-sm text-navy mb-3">Different from your own test: {t.staff.grade.differences.map((d) => `${d.label} (we found it ${d.here === 'pass' ? 'works' : 'does not work'}, tested twice)`).join('; ')}.</p> : null}
            {t.accessory_cut_cents ? <p className="text-sm text-navy mb-3">Accessories promised in the offer were not in the box.</p> : null}
            <Results rows={t.staff.results} q={q} />
          </> : null}
          {!t.staff && t.self?.status === 'done' ? <>
            <p className="text-grey-text text-sm mb-3">Your own test, {longWhen(t.self.finished_at)}: {t.self.grade.counts.pass} passed, {t.self.grade.counts.fail} failed, {t.self.grade.counts.skipped} skipped. We run the same tests when the phone arrives; a test that fails there can change the offer.</p>
            <Results rows={t.self.results} q={q} />
          </> : null}
          {!t.staff && t.self?.status === 'open' && link && qr ? <div className="flex flex-wrap gap-5 items-start">
            <svg role="img" aria-label="QR code that opens the phone test" viewBox={`0 0 ${qr.size} ${qr.size}`} width="180" height="180" className="bg-white rounded-lg border border-border shrink-0" shapeRendering="crispEdges" data-testid="test-qr"><path d={qr.d} fill="#000" /></svg>
            <div className="text-sm text-navy space-y-2 max-w-[21.25rem]"><p><b>Scan this code with the phone you are selling.</b> The test opens on that phone and takes about eight minutes.</p>
              <p>Reading this on that phone? <a className="underline" href={`/test/${t.self.token}`} data-testid="test-link">Open the test here</a>.</p>
              <p className="text-grey-text">{t.self.results.length ? `${t.self.results.length} tests answered so far. ` : ''}The results show on this page when you send them.</p></div></div> : null}
          {!t.staff && t.can_start && !readOnly && t.self?.status !== 'open' ? <div className={t.self ? 'mt-4' : ''}>
            {!t.self ? <p className="text-grey-text text-sm mb-4">Test the screen, sound, cameras, sensors, charging and battery of your {t.model_name} in about eight minutes. A phone that passes here rarely gets a lower offer at inspection.</p> : null}
            <SellerForm use="act" action="test_start" target={target} hidden={{ n: String(t.n) }} button={t.self ? 'Test the phone again' : 'Get the test code'} quiet={!!t.self} /></div> : null}
        </section>
      );
    })}</>
  );
}
