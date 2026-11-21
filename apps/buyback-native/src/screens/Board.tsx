import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { saleCode, words, type Board as B, type SaleRow } from '../api';
import { api } from '../session';
import { Button, Card, Empty, Enter, Field, H1, Note, P, Screen, Skeleton, success, useTheme } from '../ui';
import { space } from '../theme';

/** Intake: what is coming and what is on the bench. Receive a device by scanning or typing the code on the packing slip. */
export function Board({ openSale }: { openSale: (id: string) => void }) {
  const { c } = useTheme();
  const [b, setB] = useState<B | null>(null); const [err, setErr] = useState<string | null>(null); const [ok, setOk] = useState<string | null>(null);
  const [code, setCode] = useState(''); const [busy, setBusy] = useState(false); const [scan, setScan] = useState(false); const [spin, setSpin] = useState(false);
  const [perm, ask] = useCameraPermissions();
  const load = useCallback(async () => { setSpin(true); const r = await api.board(); setSpin(false); if (r.ok) { setB(r.data); setErr(null); } else setErr(r.error); }, []);
  useEffect(() => { load(); }, [load]);
  const receive = async (raw: string) => {
    const k = saleCode(raw); if (!k) return setErr('Scan or type the sale code, like BB-7K3M9Q.');
    setBusy(true); const r = await api.receive(k); setBusy(false); setScan(false);
    if (!r.ok) return setErr(r.error);
    setErr(null); setCode(''); setOk(`Received ${k}.`); success(); load();
  };
  const list = (title: string, rows: SaleRow[]) => (
    <View style={{ gap: space.s }}>
      <Text accessibilityRole="header" style={{ fontSize: 16, fontWeight: '700', color: c.text }}>{title} ({rows.length})</Text>
      {rows.length === 0 ? <P quiet>Nothing here.</P> : rows.map((s, i) => (
        <Enter key={s.id} index={i}><Card><P>{s.code}{s.title ? ` · ${s.title}` : ''}</P><P quiet>{words(s.status)} · {s.quantity} device{s.quantity === 1 ? '' : 's'}</P><Button kind="quiet" title="Open" onPress={() => openSale(s.id)} /></Card></Enter>
      ))}
    </View>
  );
  if (scan) {
    return (
      <Screen>
        {perm?.granted ? <CameraView style={{ flex: 1, borderRadius: 16 }} barcodeScannerSettings={{ barcodeTypes: ['qr', 'code128', 'code39'] }} onBarcodeScanned={busy ? undefined : (e) => { receive(e.data); }} /> : <Button title="Allow the camera" onPress={() => { ask(); }} />}
        <Button kind="quiet" title="Cancel" onPress={() => setScan(false)} />
      </Screen>
    );
  }
  return (
    <ScrollView refreshControl={<RefreshControl refreshing={spin} onRefresh={load} />}>
      <Screen>
        <H1>Intake</H1>
        <Card>
          <Field label="Sale code" value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} placeholder="BB-7K3M9Q" />
          <Button title="Receive this device" busy={busy} disabled={!code.trim()} onPress={() => receive(code)} />
          <Button kind="quiet" title="Scan the packing slip" onPress={() => setScan(true)} />
        </Card>
        {ok ? <Note kind="ok">{ok}</Note> : null}
        {err ? <Note kind="bad">{err}</Note> : null}
        {!b && !err ? <Skeleton rows={3} /> : null}
        {b ? <>{list('On the bench', b.bench)}{list('Coming', b.coming)}{list('IMEI checks', b.checks)}{list('Returns due', b.returns)}</> : null}
        {b && !b.bench.length && !b.coming.length && !b.checks.length && !b.returns.length ? <Empty title="All clear" body="Nothing is waiting. Pull down to refresh." /> : null}
      </Screen>
    </ScrollView>
  );
}
