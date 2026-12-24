import { useEffect, useState } from 'react';
import { api } from '../../../session';
import { useNav } from '../../../nav';
import { choosePhoto, takePhoto } from '../../../pickers';
import { Button, Card, Details, Disclosure, Note, P, Photo, Row, Sheet, success } from '../../../ui';
import { pickPdf } from '../../admin/upload';
import { ActionForm, Section, Tone, type ActionDef } from './kit';
import { when } from './logic';

// The files of one sale for staff: look at a photo or a label, add inspection photos and the label, what the photos say and the touch-ups,
// as on the website's sale page. A picture comes as data after the database said this person may open it.
const DOC: Record<string, string> = { id_front: 'ID (front)', id_back: 'ID (back)', device_photo: 'Seller photo', intake_photo: 'Inspection photo', label: 'Label', return_label: 'Return label' };
const TOUCH: Record<string, string> = { clean: 'Plain background', light: 'Fix the light', straighten: 'Straighten' };
const READ: Record<string, string> = { name: 'Name', birth_date: 'Birth date', expiry: 'Expires', doc_type: 'Document', imei: 'IMEI', serial: 'Serial', model: 'Model' };
export type SaleDoc = { id: string; kind: string; at: string };
export type Media = { reads: Array<{ doc_id: string; kind: string; fields: Record<string, string>; name_matches: boolean | null; imei_matches: boolean | null }>;
  touch_ups: Array<{ id: string; ask: ActionDef; edits: Array<{ id: string; kind: string; status: string; approve: ActionDef | null; reject: ActionDef | null }> }> };

/** A picture the server hands out as data (a sale file, a touch-up, a bug report picture). */
export function DataPhoto({ path, alt }: { path: string; alt: string }) {
  const [uri, setUri] = useState<string | null>(null); const [bad, setBad] = useState(false);
  useEffect(() => { let on = true; setUri(null); setBad(false); api.get<{ uri: string }>('staff', path).then((r) => { if (on) { if (r.ok) setUri(r.data.uri); else setBad(true); } }); return () => { on = false; }; }, [path]);
  return <Photo uri={uri} alt={alt} failed={bad} />;
}

/** The files of the sale. A photo opens in a sheet; a PDF opens in the PDF viewer. */
export function SaleFiles({ docs }: { docs: SaleDoc[] }) {
  const { openPdf } = useNav(); const [at, setAt] = useState<SaleDoc | null>(null); const [all, setAll] = useState(false); const [err, setErr] = useState<string | null>(null);
  const name = (d: SaleDoc) => DOC[d.kind] ?? 'File';
  const open = async (d: SaleDoc) => {
    setErr(null);
    if (d.kind === 'label' || d.kind === 'return_label') { const r = await api.get('staff', `/staff/ops/file/${d.id}`); if (!r.ok) { const p = await api.post<{ url: string }>('staff', '/staff/files/link', { kind: 'sale_file', id: d.id }); if (p.ok) openPdf(p.data.url, name(d)); else setErr(p.error); return; } }
    setAt(d);
  };
  return (
    <Section title="Files">
      {docs.length ? (all || docs.length <= 6 ? docs : docs.slice(0, 4)).map((d) => <Row key={d.id} title={name(d)} detail={when(d.at)} onPress={() => open(d)} />) : <P quiet>No files yet.</P>}
      {!all && docs.length > 6 ? <Button kind="quiet" title={`Show all ${docs.length}`} onPress={() => setAll(true)} /> : null}
      {err ? <Note kind="bad">{err}</Note> : null}
      <Sheet open={!!at} onClose={() => setAt(null)} title={at ? name(at) : ''}>{at ? <DataPhoto path={`/staff/ops/file/${at.id}`} alt={name(at)} /> : null}</Sheet>
    </Section>
  );
}

/** Add an inspection photo (of one device, or of the whole sale) or the label file. */
export function SaleAdd({ sale, kind, device, title, done }: { sale: string; kind: 'intake_photo' | 'label'; device?: string; title: string; done: () => void }) {
  const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const send = async (pick: () => Promise<{ name: string; data: string } | null | 'unreadable'>) => {
    setOpen(false); setMsg(null);
    const f = await pick(); if (!f) return;
    if (f === 'unreadable') return setMsg({ ok: false, text: 'That file could not be read. Try another one.' });
    setBusy(true); const r = await api.post('staff', '/staff/sale-file', { sale_id: sale, device_id: device, kind, name: f.name, data: f.data }); setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    success(); setMsg({ ok: true, text: 'Saved.' }); done();
  };
  const photo = (get: typeof takePhoto) => async () => { const p = await get(); return p ? (p.base64 ? { name: p.name, data: p.base64 } : 'unreadable' as const) : null; };
  return (
    <>
      <Button kind="quiet" title={title} busy={busy} onPress={() => setOpen(true)} />
      {msg ? <Note kind={msg.ok ? 'ok' : 'bad'}>{msg.text}</Note> : null}
      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        <Button title="Take a photo" onPress={() => send(photo(takePhoto))} /><Button kind="quiet" title="Choose from the library" onPress={() => send(photo(choosePhoto))} />
        {kind === 'label' ? <Button kind="quiet" title="Choose a PDF" onPress={() => send(pickPdf)} /> : null}
      </Sheet>
    </>
  );
}

/** What the photos say (it helps the person checking, it never approves) and the touch-ups for the shop listing. */
export function SaleMedia({ m, done }: { m: Media; done: () => void }) {
  const shown = m.reads.filter((r) => Object.keys(r.fields).length); const [at, setAt] = useState<string | null>(null);
  if (!shown.length && !m.touch_ups.length) return null;
  return (
    <Section title="What the photos say">
      {shown.length ? shown.map((r) => <Card key={r.doc_id}><P>{r.kind === 'id' ? 'ID photo' : 'Device photo'}</P><Details rows={Object.entries(r.fields).map(([k, v]) => [READ[k] ?? k, String(v)])} />
        {r.name_matches === null ? null : <Tone tone={r.name_matches ? 'ok' : 'hot'}>{r.name_matches ? 'name matches' : 'name differs from the account'}</Tone>}
        {r.imei_matches === null ? null : <Tone tone={r.imei_matches ? 'ok' : 'hot'}>{r.imei_matches ? 'IMEI matches' : 'IMEI not on this sale'}</Tone>}</Card>) : <P quiet>Nothing read yet.</P>}
      <P quiet>A reading helps you check; it never approves anything. Compare it with the photo.</P>
      {m.touch_ups.map((t, i) => (t.edits.length ? <Card key={t.id}><P>{`Photo ${i + 1}`}</P>
        {t.edits.map((e) => <Card key={e.id}><P>{`${TOUCH[e.kind] ?? e.kind}: ${e.status}`}</P>
          {e.status === 'done' || e.status === 'approved' ? <Button kind="quiet" title="See the result" onPress={() => setAt(e.id)} /> : null}
          {e.approve ? <ActionForm a={e.approve} quiet onDone={done} /> : null}{e.reject ? <ActionForm a={e.reject} quiet onDone={done} /> : null}</Card>)}</Card> : null))}
      {m.touch_ups.length ? <Disclosure title="Touch up a photo for the shop"><P quiet>The device and its marks are never changed.</P>
        {m.touch_ups.map((t, i) => <Card key={t.id}><P>{`Photo ${i + 1}`}</P><ActionForm a={t.ask} quiet onDone={done} /></Card>)}</Disclosure> : null}
      <Sheet open={!!at} onClose={() => setAt(null)} title="After the touch-up">{at ? <DataPhoto path={`/staff/photo-edit/${at}`} alt="The photo after the touch-up" /> : null}</Sheet>
    </Section>
  );
}
