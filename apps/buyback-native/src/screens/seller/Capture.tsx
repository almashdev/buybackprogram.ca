import { useRef, useState } from 'react';
import { Modal, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../../session';
import { Button, Note, P, success, useTheme } from '../../ui';
import { space } from '../../theme';
import { choosePhoto } from '../../pickers';

type Sent = { ok: boolean; message: string; outcome?: string };
/** Send one picture to one of the site's own upload doors (the same doors and checks as the website). */
async function send(path: string, uri: string, name: string, fields: Record<string, string>): Promise<Sent> {
  const m = await api.meta(); const lost = 'The upload did not finish. Check your connection and try again.';
  if (!m.ok) return { ok: false, message: m.error };
  const f = new FormData();
  f.append('file', { uri, name, type: 'image/jpeg' } as unknown as Blob);
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  try {
    const r = await fetch(`${m.data.site}${path}`, { method: 'POST', body: f });
    const j = (await r.json().catch(() => null)) as Partial<Sent> | null;
    return j?.ok ? { ok: true, message: j.message ?? 'Saved.', outcome: j.outcome } : { ok: false, message: j?.message ?? lost };
  } catch { return { ok: false, message: lost }; }
}
/** A photo for the sale: the ID or the device, with the sale's private token. */
export const uploadPhoto = (uri: string, kind: 'id_front' | 'device_photo', token: string) => send('/api/upload', uri, `${kind}.jpg`, { kind, token });
/** A screenshot for the seller's own test (the IMEI screen, the battery screen); the answer says what was read from it. */
export const sendShot = (uri: string, item: string, token: string) => send('/api/device-test/shot', uri, `${item}.jpg`, { item, token });

/** Take a photo with the phone's camera, or choose one from the library, and send it: the ID photo and the optional photos of the device. */
export function PhotoButton({ title, kind, token, many, onSaved }: { title: string; kind: 'id_front' | 'device_photo'; token: string; many?: boolean; onSaved: () => void }) {
  const { c, reduce } = useTheme(); const enter = reduce ? 'none' : 'slide'; const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [perm, ask] = useCameraPermissions(); const cam = useRef<CameraView>(null); const [count, setCount] = useState(0); const i = useSafeAreaInsets();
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
      <Modal visible={open} animationType={enter} supportedOrientations={['portrait', 'landscape']} onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: space.l + i.top, paddingBottom: space.l + i.bottom, paddingLeft: space.l + i.left, paddingRight: space.l + i.right, gap: space.m, justifyContent: 'center' }}>
          {perm?.granted ? <CameraView ref={cam} style={{ flex: 1, borderRadius: 16 }} facing="back" /> : <View style={{ flex: 1, justifyContent: 'center', gap: space.m }}><P>The camera takes the photo. It is used only for this photo.</P><Button title="Allow the camera" onPress={() => { ask(); }} /></View>}
          {msg && !msg.ok ? <Note kind="bad">{msg.text}</Note> : null}
          {perm?.granted ? <Button title={busy ? 'Uploading' : many && count ? `Take another (${count} saved)` : 'Take the photo'} busy={busy} onPress={snap} /> : null}
          <Button kind="quiet" title={count ? 'Done' : 'Close'} onPress={() => setOpen(false)} />
        </View>
      </Modal>
    </View>
  );
}
