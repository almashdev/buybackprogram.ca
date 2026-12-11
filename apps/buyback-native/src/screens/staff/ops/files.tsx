import { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { api } from '../../../session';
import { useNav } from '../../../nav';
import { Button, Note, Sheet, P, success } from '../../../ui';
import { choosePhoto, takePhoto, type Picked } from '../../../pickers';

// Files on the staff pages: company PDFs open in the native viewer, and Shop photos are added from the camera or the library
// and removed. The site's checks run on the server (size, type read from the bytes, server-built storage key).
const listeners = new Set<() => void>();
/** Run `f` whenever a photo was added or removed, so the page loads again. */
export function useChanged(f: () => void) { useEffect(() => { listeners.add(f); return () => { listeners.delete(f); }; }, [f]); }
const changed = () => listeners.forEach((f) => f());

/** The buttons that open a company PDF: the app asks for a short-lived link, then draws it natively. */
export function PdfButtons({ pdfs }: { pdfs?: Array<{ label: string; title: string; what: Record<string, string> }> }) {
  const { openPdf } = useNav(); const [busy, setBusy] = useState(''); const [err, setErr] = useState<string | null>(null);
  if (!pdfs?.length) return null;
  const open = async (p: { label: string; title: string; what: Record<string, string> }) => {
    setBusy(p.label); setErr(null);
    const r = await api.post<{ url: string }>('staff', '/staff/files/link', p.what);
    setBusy('');
    if (r.ok) openPdf(r.data.url, p.title); else setErr(r.error);
  };
  return <>{pdfs.map((p) => <Button key={p.label} kind="quiet" title={p.label} busy={busy === p.label} onPress={() => open(p)} />)}{err ? <Note kind="bad">{err}</Note> : null}</>;
}

/** The JSON body for the photo route; null when the picker gave no bytes. */
export const photoBody = (itemId: string, p: Picked) => (p.base64 ? { item_id: itemId, name: p.name, data: p.base64 } : null);

/** Add a photo to a Shop device from the camera or the library. */
export function PhotoAdd({ itemId }: { itemId: string }) {
  const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const send = async (pick: () => Promise<Picked | null>) => {
    setOpen(false); setMsg(null);
    const p = await pick();
    if (!p) return;
    const body = photoBody(itemId, p);
    if (!body) return setMsg({ ok: false, text: 'That photo could not be read. Try another one.' });
    setBusy(true); const r = await api.post('staff', '/staff/ops/shop-photo', body); setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    success(); setMsg({ ok: true, text: 'Photo added.' }); changed();
  };
  return (
    <>
      <Button kind="quiet" title="Add a photo" busy={busy} onPress={() => setOpen(true)} />
      {msg ? <Note kind={msg.ok ? 'ok' : 'bad'}>{msg.text}</Note> : null}
      <Sheet open={open} onClose={() => setOpen(false)} title="Add a photo"><P quiet>A device needs one photo before it is listed.</P>
        <Button title="Take a photo" onPress={() => send(takePhoto)} /><Button kind="quiet" title="Choose from the library" onPress={() => send(choosePhoto)} /></Sheet>
    </>
  );
}

/** Take a Shop photo off a device, after asking. */
export function PhotoRemove({ id }: { id: string }) {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const go = async () => { setBusy(true); const r = await api.post('staff', '/staff/ops/shop-photo', { remove: id }); setBusy(false); if (r.ok) { success(); changed(); } else setErr(r.error); };
  return (
    <>
      <Button kind="quiet" title="Remove this photo" busy={busy} onPress={() => Alert.alert('Remove this photo?', 'It leaves the shop page at once.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: go }])} />
      {err ? <Note kind="bad">{err}</Note> : null}
    </>
  );
}
