'use client';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { Said } from '@almash/kit/ui/said';

// Staff: the photos of one device for sale, add (JPEG or PNG) or remove. The server reads the real type from the bytes;
// the checks here only save a wasted upload.
export function ShopPhotos({ itemId, photos, max }: { itemId: string; photos: string[]; max: number }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<{ busy: boolean; ok?: boolean; message?: string }>({ busy: false });
  async function post(body: FormData, done: string) {
    setState({ busy: true });
    try {
      const r = await fetch('/api/shop-photo', { method: 'POST', body });
      const d = (await r.json().catch(() => null)) as { ok?: boolean; message?: string } | null;
      setState({ busy: false, ok: !!d?.ok, message: d?.ok ? done : d?.message ?? 'That did not finish. Try again.' });
      if (d?.ok) { if (input.current) input.current.value = ''; router.refresh(); }
    } catch { setState({ busy: false, ok: false, message: 'We could not reach the site. Check your connection and try again.' }); }
  }
  function add(file: File | undefined) {
    if (!file) return;
    if (!['image/jpeg', 'image/png'].includes(file.type)) return setState({ busy: false, ok: false, message: 'Upload a JPEG or PNG photo.' });
    if (file.size > 12 * 1024 * 1024) return setState({ busy: false, ok: false, message: 'The file is larger than 12 MB.' });
    const b = new FormData(); b.set('item_id', itemId); b.set('file', file);
    void post(b, 'Photo added.');
  }
  return (
    <div>
      {photos.length ? <ul className="flex flex-wrap gap-2 mb-2">{photos.map((p, n) => <li key={p} className="text-center">
        {/* eslint-disable-next-line @next/next/no-img-element -- staff view of our own file */}
        <img src={`/shop-photo/${p}`} alt={`Photo ${n + 1}`} width={72} height={72} style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 6 }} />
        <button type="button" className="pb pb--ghost" style={{ marginTop: 4 }} disabled={state.busy} title={state.busy ? 'One moment: this is still working.' : undefined} onClick={() => { const b = new FormData(); b.set('remove', p); void post(b, 'Photo removed.'); }}>Remove</button></li>)}</ul> : <p className="pm">No photos yet. A device needs one before it is listed.</p>}
      {photos.length < max ? <><label className="pl" htmlFor={`ph-${itemId}`}>Add a photo (JPEG or PNG, up to 12 MB)</label>
        <input ref={input} id={`ph-${itemId}`} type="file" accept="image/jpeg,image/png" disabled={state.busy} onChange={(e) => add(e.target.files?.[0])} className="pi" /></> : null}
      {state.busy ? <p role="status" className="pm">Saving</p> : null}
      {state.ok ? <Said text={state.message} at={state} className="pf__ok" /> : state.message ? <p role="alert" className="pf__err">{state.message}</p> : null}
    </div>
  );
}
