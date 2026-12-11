import { useRef, useState } from 'react';
import { Modal, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { api } from '../../session';
import { Button, Note, P, success, useTheme } from '../../ui';
import { space } from '../../theme';
import { choosePhoto } from '../../pickers';

/** Upload one photo to the site's seller upload door with the sale's private token (the same door and checks as the website). */
export async function uploadPhoto(uri: string, kind: 'id_front' | 'device_photo', token: string): Promise<{ ok: boolean; message: string }> {
  const m = await api.meta();
  if (!m.ok) return { ok: false, message: m.error };
  const f = new FormData();
  f.append('file', { uri, name: `${kind}.jpg`, type: 'image/jpeg' } as unknown as Blob);
  f.append('kind', kind); f.append('token', token);
  try {
    const r = await fetch(`${m.data.site}/api/upload`, { method: 'POST', body: f });
    const j = (await r.json().catch(() => null)) as { ok?: boolean; message?: string } | null;
    return j?.ok ? { ok: true, message: 'Saved.' } : { ok: false, message: j?.message ?? 'The upload did not finish. Check your connection and try again.' };
  } catch { return { ok: false, message: 'The upload did not finish. Check your connection and try again.' }; }
}

/** Take a photo with the phone's camera, or choose one from the library, and send it: the ID photo and the optional photos of the device. */
export function PhotoButton({ title, kind, token, many, onSaved }: { title: string; kind: 'id_front' | 'device_photo'; token: string; many?: boolean; onSaved: () => void }) {
  const { c } = useTheme(); const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [perm, ask] = useCameraPermissions(); const cam = useRef<CameraView>(null); const [count, setCount] = useState(0);
  const snap = async () => {
    if (busy) return;
    setBusy(true);
    const pic = await cam.current?.takePictureAsync({ quality: 0.7 }).catch(() => null);
    if (!pic) { setBusy(false); setMsg({ ok: false, text: 'The camera did not take the photo. Try again.' }); return; }
    const r = await uploadPhoto(pic.uri, kind, token); setBusy(false);
    setMsg({ ok: r.ok, text: r.message });
    if (r.ok) { success(); setCount((n) => n + 1); onSaved(); if (!many || count + 1 >= 8) setOpen(false); }
  };
  const pick = async () => {
    if (busy) return;
    setMsg(null); setBusy(true);
    const p = await choosePhoto().catch(() => null);
    if (!p) { setBusy(false); return; }
    const r = await uploadPhoto(p.uri, kind, token); setBusy(false);
    setMsg({ ok: r.ok, text: r.message });
    if (r.ok) { success(); onSaved(); }
  };
  return (
    <View style={{ gap: space.s }}>
      <Button kind="quiet" title={title} onPress={() => { setMsg(null); setCount(0); setOpen(true); }} />
      <Button kind="quiet" title="Choose from your photos" busy={busy && !open} onPress={pick} />
      {msg ? <Note kind={msg.ok ? 'ok' : 'bad'}>{msg.text}</Note> : null}
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, backgroundColor: c.bg, padding: space.l, gap: space.m, justifyContent: 'center' }}>
          {perm?.granted ? <CameraView ref={cam} style={{ flex: 1, borderRadius: 16 }} facing="back" /> : <View style={{ flex: 1, justifyContent: 'center', gap: space.m }}><P>The camera takes the photo. It is used only for this photo.</P><Button title="Allow the camera" onPress={() => { ask(); }} /></View>}
          {msg && !msg.ok ? <Note kind="bad">{msg.text}</Note> : null}
          {perm?.granted ? <Button title={busy ? 'Uploading' : many && count ? `Take another (${count} saved)` : 'Take the photo'} busy={busy} onPress={snap} /> : null}
          <Button kind="quiet" title={count ? 'Done' : 'Close'} onPress={() => setOpen(false)} />
        </View>
      </Modal>
    </View>
  );
}
