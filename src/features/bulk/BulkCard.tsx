import { exact } from '@/lib/cad';
import { ActForm } from '@/features/portal/Act';
import { Badge, Card, Kv, Table, when } from '@/features/portal/ui';
import { ask } from '@/server/staff';

export interface BulkLine { id: string; n: number; raw: string; model: string | null; model_found: boolean; storage: string | null; condition: string | null; quantity: number; imei: string | null;
  table_cents: number | null; unit_cents: number | null; by_hand: boolean; problem: string | null }
export interface Statement { code: string; company: string | null; signer: string | null; signer_title: string | null; status: string; offered_cents: number; final_cents: number; paid_cents: number; payout_ref: string | null;
  missing: number; lowered: number; not_bought: number; wiped: number; accepted_at: string | null; received_at: string | null; inspected_at: string | null; paid_at: string | null;
  devices: Array<{ n: number; model: string; storage: string | null; quoted: string; graded: string | null; missing: boolean; id_tail: string | null; wiped: boolean; offered_cents: number; final_cents: number | null; change_cents: number | null; note: string | null }> }
interface Bulk { lines: BulkLine[]; devices: number; total_cents: number; flagged: number; min_devices: number; pickup_min: number; adjust_pct: number; company: string | null; statement: Statement | null }

const COND: Record<string, string> = { 'like-new': 'Like new', good: 'Good', fair: 'Fair', broken: 'Broken' };

// The bulk desk on a bulk sale: paste the company's list, fix flagged lines, see the total; after inspection, the statement.
export async function BulkCard({ id, status, token, admin, sales }: { id: string; status: string; token: string | null; admin: boolean; sales: boolean }) {
  const b = await ask<Bulk | null>('staff_read', 'bulk_get', { id });
  if (!b) return null;
  const editable = sales && ['requested', 'expired', 'declined'].includes(status);
  return (
    <>
      {editable ? <Card title="Device list">
        <p className="pm" style={{ marginBottom: '.5rem' }}>Paste the company&apos;s list, one line per model, storage and condition, with a quantity. Copy it straight from a spreadsheet: tabs, commas or semicolons all work. Add an IMEI only on a line of one device. Each line is priced from the price table{b.adjust_pct ? ` with the bulk change of ${b.adjust_pct}%` : ''}; a line we cannot price is flagged and never guessed.</p>
        <ActForm call="staff_do" name="bulk_lines_import" hidden={{ id }} label={b.lines.length ? 'Replace the list' : 'Read the list'} done="Read. Check the flagged lines below.">
          <label className="pl" htmlFor="bl-text">Model, storage, condition, quantity, IMEI (optional)</label>
          <textarea id="bl-text" name="text" rows={6} className="pi" placeholder={'iPhone 13, 128GB, Good, 30\nGalaxy S22, 256GB, Fair, 12'} />
        </ActForm>
      </Card> : null}
      {b.lines.length ? <Card title={`List: ${b.devices} devices, ${exact(b.total_cents)}`}>
        <Kv rows={[['Flagged lines', b.flagged ? <Badge tone="bad">{b.flagged} to fix or remove</Badge> : <Badge tone="ok">none</Badge>],
          ['Bulk minimum', `${b.min_devices} devices${b.devices < b.min_devices ? ` (this list has ${b.devices})` : ''}`], ['Collection', b.devices >= b.pickup_min ? 'Free courier pickup' : `Prepaid labels (pickup from ${b.pickup_min} devices)`]]} />
        <Table caption="Device list lines" rows={b.lines} cols={[
          { head: '#', cell: (l) => l.n },
          { head: 'Line', cell: (l) => <>{l.model_found ? l.model : <s>{l.model}</s>}{l.storage ? `, ${l.storage}` : ''}{l.condition ? `, ${COND[l.condition] ?? l.condition}` : ''}{l.imei ? `, IMEI ${l.imei}` : ''}{l.problem ? <><br /><Badge tone="bad">{l.problem}</Badge> <span className="pm">{l.raw}</span></> : null}</> },
          { head: 'Qty', num: true, cell: (l) => l.quantity },
          { head: 'Each', num: true, cell: (l) => <>{exact(l.unit_cents)}{l.by_hand ? ' (by hand)' : ''}</> },
          { head: 'Line total', num: true, cell: (l) => exact(l.unit_cents === null ? null : l.unit_cents * l.quantity) },
          { head: 'Fix', cell: (l) => editable ? <details><summary className="pm" style={{ cursor: 'pointer' }}>{l.problem ? 'Fix' : 'Change'}</summary>
            <ActForm call="staff_do" name="bulk_line_set" hidden={{ id: l.id }} label="Save the line" done="Saved.">
              <label className="pl" htmlFor={`m-${l.id}`}>Model (name or price table code)</label><input id={`m-${l.id}`} name="model" className="pi" defaultValue={l.model ?? ''} maxLength={80} />
              <label className="pl" htmlFor={`s-${l.id}`}>Storage</label><input id={`s-${l.id}`} name="storage" className="pi" defaultValue={l.storage ?? ''} maxLength={8} />
              <label className="pl" htmlFor={`c-${l.id}`}>Condition</label><select id={`c-${l.id}`} name="condition" className="pi" defaultValue={l.condition ?? ''}><option value="">Keep</option><option value="like-new">Like new</option><option value="good">Good</option><option value="fair">Fair</option><option value="broken">Broken or cracked</option></select>
              <label className="pl" htmlFor={`q-${l.id}`}>Quantity</label><input id={`q-${l.id}`} name="quantity" className="pi" inputMode="numeric" defaultValue={String(l.quantity)} style={{ width: '6rem' }} />
              <label className="pl" htmlFor={`p-${l.id}`}>Price each in dollars (only to price by hand{admin ? '' : '; above the table needs an Admin'})</label><input id={`p-${l.id}`} name="$:unit_cents" className="pi" inputMode="decimal" style={{ width: '8rem' }} />
            </ActForm>
            <ActForm call="staff_do" name="bulk_line_set" hidden={{ id: l.id, remove: 'true' }} label="Remove this line" variant="danger" inline done="Removed." /></details> : null },
        ]} />
        {editable ? <p className="pm" style={{ marginTop: '.5rem' }}>When nothing is flagged, send the offer with the button at the top. The company gets one price for the whole list.</p> : null}
      </Card> : null}
      {b.statement ? <Card title="Statement">
        <Kv rows={[['Offered', exact(b.statement.offered_cents)], ['Final', exact(b.statement.final_cents)], ['Paid', b.statement.paid_cents ? `${exact(b.statement.paid_cents)}, ${when(b.statement.paid_at)}` : 'not yet'],
          ['Repriced', b.statement.lowered ? `${b.statement.lowered} devices` : 'none'], ['Not in the shipment', b.statement.missing ? `${b.statement.missing} devices` : 'none'], ['Erased', `${b.statement.wiped} of ${b.statement.devices.length - b.statement.missing}`],
          ['Signed by', b.statement.signer ? `${b.statement.signer}${b.statement.signer_title ? `, ${b.statement.signer_title}` : ''}` : null]]} />
        {token ? <p className="pm" style={{ marginTop: '.5rem' }}><a href={`/sale/${token}/statement`} target="_blank" rel="noopener">Open the statement (PDF)</a>. The company gets it by email once the payout is sent.</p> : null}
      </Card> : null}
    </>
  );
}
