'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Said } from '@almash/kit/ui/said';
import { ShopPicker } from '@/features/uploads/parts';

// Staff: the photos of one device for sale, add many at once or remove one. The server reads the real type from the bytes.
export function ShopPhotos({ itemId, photos, max }: { itemId: string; photos: string[]; max: number }) {
  const router = useRouter();
  const [state, setState] = useState<{ busy: boolean; ok?: boolean; message?: string }>({ busy: false });
  async function post(body: FormData, done: string) {
    setState({ busy: true });
    try {
      const r = await fetch('/api/shop-photo', { method: 'POST', body });
      const d = (await r.json().catch(() => null)) as { ok?: boolean; message?: string } | null;
      setState({ busy: false, ok: !!d?.ok, message: d?.ok ? done : d?.message ?? 'That did not finish. Try again.' });
      if (d?.ok) router.refresh();
    } catch { setState({ busy: false, ok: false, message: 'We could not reach the site. Check your connection and try again.' }); }
  }
  return (
    <div>
      {photos.length ? <ul className="flex flex-wrap gap-2 mb-2">{photos.map((p, n) => <li key={p} className="text-center">
        {/* eslint-disable-next-line @next/next/no-img-element -- staff view of our own file */}
        <img src={`/shop-photo/${p}`} alt={`Photo ${n + 1}`} width={72} height={72} style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 6 }} />
        <button type="button" className="pb pb--ghost" style={{ marginTop: 4 }} disabled={state.busy} title={state.busy ? 'One moment: this is still working.' : undefined} onClick={() => { const b = new FormData(); b.set('remove', p); void post(b, 'Photo removed.'); }}>Remove</button></li>)}</ul> : <p className="pm">No photos yet. A device needs one before it is listed.</p>}
      {photos.length < max ? <ShopPicker itemId={itemId} already={photos.length} max={max} /> : null}
      {state.busy ? <p role="status" className="pm">Saving</p> : null}
      {state.ok ? <Said text={state.message} at={state} className="pf__ok" /> : state.message ? <p role="alert" className="pf__err">{state.message}</p> : null}
    </div>
  );
}
