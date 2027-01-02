import { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { api } from '../../../session';
import { useNav } from '../../../nav';
import { Button, Note, Sheet, success } from '../../../ui';
import { MultiPhoto } from '@almash/kit/native-app/upload-parts';
import { receiptFile, shopPhotos, uploads } from '../../../uploads';
import { DataPhoto, PaperAdd } from '../sales/files';

// Files on the staff pages: company PDFs open in the native viewer, and Shop photos are added from the camera or the library,
// many at once, and removed. The site's checks run on the server (size, type read from the bytes, server-built storage key).
const listeners = new Set<() => void>();
/** Run `f` whenever a photo was added or removed, so the page loads again. */
export function useChanged(f: () => void) { useEffect(() => { listeners.add(f); return () => { listeners.delete(f); }; }, [f]); }
const changed = () => listeners.forEach((f) => f());
uploads.onSaved((g) => { if (/^(shop|step|receipt):/.test(g)) changed(); });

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

/** The receipt of an expense: open it (a photo in a sheet, a PDF in the viewer), add it or put a better one in its place. */
export function ReceiptPart({ expense, doc }: { expense: string; doc?: { id: string; pdf: boolean } }) {
  const { openPdf } = useNav(); const [at, setAt] = useState(false); const [swap, setSwap] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  useEffect(() => setSwap(false), [doc?.id]);
  const open = async () => {
    setErr(null); if (!doc!.pdf) return setAt(true);
    setBusy(true); const r = await api.post<{ url: string }>('staff', '/staff/files/link', { kind: 'sale_file', id: doc!.id }); setBusy(false);
    if (r.ok) openPdf(r.data.url, 'Receipt'); else setErr(r.error);
  };
  return <>{doc ? <Button kind="quiet" title="Open the receipt" busy={busy} onPress={open} /> : null}{err ? <Note kind="bad">{err}</Note> : null}
    {doc && !swap ? <Button kind="quiet" title="Replace the receipt" onPress={() => setSwap(true)} /> : <PaperAdd o={receiptFile(expense, doc?.id)} label="Receipt (photo or PDF)" />}
    {doc ? <Sheet open={at} onClose={() => setAt(false)} title="Receipt">{at ? <DataPhoto path={`/staff/ops/file/${doc.id}`} alt="Receipt" /> : null}</Sheet> : null}</>;
}

/** Add photos to a Shop device, many at once. */
export function PhotoAdd({ itemId, already, max }: { itemId: string; already: number; max: number }) {
  return <MultiPhoto {...shopPhotos(itemId)} already={already} max={max} label="Add photos" hint="A device needs one photo before it is listed." />;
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
