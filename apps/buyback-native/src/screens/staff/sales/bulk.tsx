import { useState } from 'react';
import { useNav } from '../../../nav';
import { Button, Details, Disclosure, P, Row, Sheet } from '../../../ui';
import { ActionForm, Section, Tone, type ActionDef } from './kit';
import { exact, when } from './logic';

type Line = { id: string; n: number; raw: string; model: string | null; model_found: boolean; storage: string | null; condition: string | null; quantity: number; imei: string | null; unit_cents: number | null; by_hand: boolean; problem: string | null; set: ActionDef | null; remove: ActionDef | null };
type Statement = { signer: string | null; signer_title: string | null; offered_cents: number; final_cents: number; paid_cents: number; missing: number; lowered: number; wiped: number; paid_at: string | null; devices: unknown[] };
export type Bulk = { lines: Line[]; devices: number; total_cents: number; flagged: number; min_devices: number; pickup_min: number; adjust_pct: number; statement: Statement | null; editable: boolean; import: ActionDef | null; statement_url: string | null };
const COND: Record<string, string> = { 'like-new': 'Like new', good: 'Good', fair: 'Fair', broken: 'Broken' };

/** The bulk desk on a bulk sale: paste the company's list, fix the flagged lines, see the total; after inspection, the statement. */
export function BulkDesk({ b, done }: { b: Bulk; done: () => void }) {
  const { openPdf } = useNav(); const [at, setAt] = useState<string | null>(null); const l = b.lines.find((x) => x.id === at), t = b.statement;
  return (
    <>
      {b.import ? <Section title="Device list">
        <P quiet>{`Paste the company's list, one line per model, storage and condition, with a quantity. Tabs, commas or semicolons all work. Each line is priced from the price table${b.adjust_pct ? ` with the bulk change of ${b.adjust_pct}%` : ''}; a line we cannot price is flagged and never guessed.`}</P>
        {b.lines.length ? <Disclosure title="Replace the list"><ActionForm a={b.import} quiet onDone={done} /></Disclosure> : <ActionForm a={b.import} quiet onDone={done} />}</Section> : null}
      {b.lines.length ? <Section title={`List: ${b.devices} devices, ${exact(b.total_cents)}`}>
        <Details rows={[['Flagged lines', b.flagged ? `${b.flagged} to fix or remove` : 'none'], ['Bulk minimum', `${b.min_devices} devices${b.devices < b.min_devices ? ` (this list has ${b.devices})` : ''}`], ['Collection', b.devices >= b.pickup_min ? 'Free courier pickup' : `Prepaid labels (pickup from ${b.pickup_min} devices)`]]} />
        {b.lines.map((x) => <Row key={x.id} title={`${x.n}. ${[x.model, x.storage, x.condition ? COND[x.condition] ?? x.condition : null].filter(Boolean).join(', ')}`} detail={x.problem ? `${x.problem}. Pasted: ${x.raw}` : `${x.quantity} at ${exact(x.unit_cents)} each${x.by_hand ? ', priced by hand' : ''}${x.imei ? `, IMEI ${x.imei}` : ''}`}
          trailing={x.problem ? 'Fix' : exact(x.unit_cents === null ? null : x.unit_cents * x.quantity)} onPress={x.set ? () => setAt(x.id) : undefined} />)}
        {b.editable ? <P quiet>When nothing is flagged, send the offer with the button at the top. The company gets one price for the whole list.</P> : null}
        <Sheet open={!!l} onClose={() => setAt(null)} title={l ? `Line ${l.n}` : ''}>{l?.set ? <><P quiet>{`Pasted: ${l.raw}`}</P>{l.problem ? <Tone tone="bad">{l.problem}</Tone> : null}<ActionForm key={l.id} a={l.set} quiet onDone={() => { setAt(null); done(); }} />{l.remove ? <ActionForm a={l.remove} quiet onDone={() => { setAt(null); done(); }} /> : null}</> : null}</Sheet>
      </Section> : null}
      {t ? <Section title="Statement">
        <Details rows={[['Offered', exact(t.offered_cents)], ['Final', exact(t.final_cents)], ['Paid', t.paid_cents ? `${exact(t.paid_cents)}, ${when(t.paid_at)}` : 'not yet'], ['Repriced', t.lowered ? `${t.lowered} devices` : 'none'], ['Not in the shipment', t.missing ? `${t.missing} devices` : 'none'], ['Erased', `${t.wiped} of ${t.devices.length - t.missing}`], ['Signed by', t.signer ? `${t.signer}${t.signer_title ? `, ${t.signer_title}` : ''}` : null]]} />
        {b.statement_url ? <Button kind="quiet" title="Open the statement (PDF)" onPress={() => openPdf(b.statement_url!, 'Statement')} /> : null}</Section> : null}
    </>
  );
}
