import { exact } from '@/lib/cad';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ActForm } from '@/features/portal/Act';
import { Badge, Card, Head, Kv, when } from '@/features/portal/ui';
import { StaffChecklist, type StaffItem, type StaffResult } from '@/features/device-test/StaffChecklist';
import { StepForm } from '@/features/uploads/parts';
import { ask, requireStaff } from '@/server/staff';

interface Line { key: string; label: string; found?: string; reason?: string; here?: string; other?: string }
interface Grade { overall: string | null; zones: Record<string, string>; working: string; blocked: Line[]; drivers: Line[]; failed: Line[]; skipped: Line[]; not_possible: Line[]; differences: Line[]; counts: { pass: number; fail: number; skipped: number; answered: number } }
interface Got { device: { id: string; n: number; model_name: string; storage: string | null; quoted: string; unit_cents: number; final_unit_cents: number | null; graded_at: string | null; accessory_cut_cents: number }; sale: { id: string; code: string; status: string; box: boolean; charger: boolean };
  needed: boolean; os: string | null; run: { id: string; status: string; started_at: string; finished_at: string | null } | null; items: StaffItem[]; results: Record<string, StaffResult>;
  self: { status: string; finished_at: string | null; grade: Grade; results: Record<string, { outcome: string }> } | null; missing: Array<{ key: string; label: string; section: string; need: string }>; grade: Grade | null }
const GRADE: Record<string, string> = { A: 'A, like new', B: 'B, good', C: 'C, fair', D: 'D, broken', P: 'For parts' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// The staff device test for one phone or tablet: identity and locks, every button, the working checks, the glass and
// frame zone by zone, liquid, battery, parts, accessories and the photo set. Finishing it grades and prices the device.
export default async function DeviceTest({ params }: { params: Promise<{ id: string; device: string }> }) {
  const { id, device } = await params;
  const me = await requireStaff(`/staff/sales/${id}`);
  if (me.role !== 'admin' && me.role !== 'intake') redirect('/staff');
  if (!UUID.test(id) || !UUID.test(device)) notFound();
  const t = await ask<Got | null>('staff_read', 'intake_test_get', { device_id: device });
  if (!t || t.sale.id !== id) notFound();
  const open = t.run?.status === 'open', g = t.grade;
  return (
    <>
      <Head title={`Device test: ${t.device.model_name}${t.device.storage ? `, ${t.device.storage}` : ''}`} purpose="Answer every check. A failed check takes a photo, a skipped one a reason."><Link className="pb pb--ghost" href={`/staff/sales/${id}`}>Back to sale {t.sale.code}</Link></Head>
      <Card title="This device">
        <Kv rows={[['Described as', t.device.quoted], ['Offered', exact(t.device.unit_cents)], ['Accessories promised', [t.sale.box ? 'box' : null, t.sale.charger ? 'charger' : null].filter(Boolean).join(', ') || 'none'],
          ['Test', t.run ? `${open ? 'Open' : 'Finished'}, started ${when(t.run.started_at)}` : 'Not started'], ['Grade so far', g?.overall ? GRADE[g.overall] : null], ['Price for this grade', t.run && t.device.graded_at && !open ? (t.device.final_unit_cents === null ? 'no table price: enter the final offer on the sale' : exact(t.device.final_unit_cents)) : null],
          ['Accessories cut', t.device.accessory_cut_cents ? exact(t.device.accessory_cut_cents) : null]]} />
        {t.os === null ? <p className="pf__err">The device test is for phones and tablets. Grade this device with the grade form on the sale.</p> : null}
        {t.os !== null && !open && t.sale.status === 'received' ? <div style={{ marginTop: '.75rem' }}><ActForm call="staff_do" name="intake_test_start" hidden={{ device_id: device }} label={t.run ? 'Test this device again' : 'Start the device test'} variant="primary" done="Started." /></div> : null}
      </Card>
      {t.self ? <Card title="The seller's own test" warn={t.self.grade.counts.fail > 0}>
        <p className="pm">{t.self.status === 'done' ? `Finished ${when(t.self.finished_at)}` : 'Not finished'}: {t.self.grade.counts.pass} passed, {t.self.grade.counts.fail} failed, {t.self.grade.counts.skipped} skipped.</p>
        {t.self.grade.failed.length ? <p className="pm"><b>Failed:</b> {t.self.grade.failed.map((f) => f.label).join('; ')}.</p> : null}
        {t.self.grade.skipped.length ? <p className="pm"><b>Skipped:</b> {t.self.grade.skipped.map((f) => `${f.label} (${f.reason})`).join('; ')}.</p> : null}
        {t.self.grade.not_possible.length ? <p className="pm"><b>The phone's browser could not run:</b> {t.self.grade.not_possible.map((f) => f.label).join('; ')}.</p> : null}
      </Card> : null}
      {open ? <>
        <StaffChecklist deviceId={device} saleId={id} items={t.items} results={t.results} self={t.self?.results ?? null} missing={t.missing} />
        <Card title="Finish the test" warn={t.missing.length > 0}>
          {t.missing.length ? <><p className="pm">{t.missing.length} checks are not complete:</p><ul className="pm" style={{ paddingLeft: '1.2rem', listStyle: 'disc' }}>{t.missing.slice(0, 12).map((m) => <li key={m.key}>{m.section}: {m.label} needs {m.need}.</li>)}{t.missing.length > 12 ? <li>and {t.missing.length - 12} more</li> : null}</ul></> : <p className="pm">Every check is answered.</p>}
          <StepForm waits={[`check:${id}:${device}:`]} title={`Device test of ${t.sale.code}`} href={`/staff/sales/${id}/test/${device}`} call="staff_do" name="intake_test_finish" hidden={{ device_id: device }} label="Finish, grade and price this device" variant="primary" done="Graded. Go back to the sale to finish the inspection." />
        </Card></> : null}
      {g && !open ? <Card title="Result" warn={g.blocked.length > 0}>
        <p><Badge tone={g.overall === 'A' || g.overall === 'B' ? 'ok' : g.overall === 'C' ? 'warm' : 'bad'}>{GRADE[g.overall ?? 'A']}</Badge> {Object.entries(g.zones).map(([z, v]) => `${z} ${v}`).join(', ')}</p>
        {g.blocked.length ? <p className="pf__err">Cannot be bought: {g.blocked.map((b) => `${b.label} (${b.found ?? 'failed'})`).join('; ')}.</p> : null}
        {g.drivers.length ? <><p className="pm"><b>What lowered the grade</b> (each with its photos, shown to the seller):</p><ul className="pm" style={{ paddingLeft: '1.2rem', listStyle: 'disc' }}>{g.drivers.map((d) => <li key={d.key}>{d.label}: {d.found}</li>)}</ul></> : <p className="pm">Every check passed.</p>}
        {g.differences.length ? <p className="pm"><b>Different from the seller's own test:</b> {g.differences.map((d) => `${d.label} (we found it ${d.here === 'pass' ? 'works' : 'fails'})`).join('; ')}.</p> : null}
        {g.skipped.length ? <p className="pm"><b>Skipped:</b> {g.skipped.map((d) => `${d.label} (${d.reason})`).join('; ')}.</p> : null}
      </Card> : null}
    </>
  );
}
