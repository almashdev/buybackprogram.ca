import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { saleCode, type Board as B, type SaleRow } from '../api';
import { api } from '../session';
import { useNav, useReturn } from '../nav';
import { Badge, Button, Card, Empty, Field, H1, H2, Note, P, PullActionsList, Reveal, Screen, Skeleton, success, useTheme } from '../ui';
import { space } from '../theme';
import type { ScreenProps } from './types';
import { statusWords } from './staff/ops/status';

type Section = { key: string; title: string; empty: string; warn: boolean; rows: SaleRow[] };
const sections = (b: B): Section[] => [
  { key: 'bench', title: 'On the bench: inspect these', empty: 'The bench is clear.', warn: b.bench.length > 0, rows: b.bench },
  { key: 'checks', title: 'IMEI checks to record', empty: 'No checks waiting.', warn: false, rows: b.checks },
  { key: 'returns', title: 'To send back', empty: 'Nothing to send back.', warn: false, rows: b.returns },
  { key: 'coming', title: 'Signed and on their way', empty: 'Nothing on its way.', warn: false, rows: b.coming }
];

/** /staff/intake: the Intake board. Scan a device in by the code on the packing slip, inspect them against the checklist, and send back what cannot be bought. */
export function Board(_: ScreenProps) {
  const { c } = useTheme(); const { open } = useNav();
  const [b, setB] = useState<B | null>(null); const [err, setErr] = useState<{ text: string; offline: boolean } | null>(null); const [ok, setOk] = useState<string | null>(null); const [bad, setBad] = useState<string | null>(null);
  const [code, setCode] = useState(''); const [busy, setBusy] = useState(false); const [scan, setScan] = useState(false);
  const [perm, ask] = useCameraPermissions();
  const load = useCallback(async () => { const r = await api.board(); if (r.ok) { setB(r.data); setErr(null); } else setErr({ text: r.error, offline: r.code === 'offline' }); }, []);
  useEffect(() => { load(); }, [load]);
  useReturn(() => { load(); });
  const receive = async (raw: string) => {
    const k = saleCode(raw); if (!k) { setScan(false); return setBad('Scan or type the sale code, like BB-7K3M9Q.'); }
    setBusy(true); const r = await api.receive(k); setBusy(false); setScan(false);
    if (!r.ok) { setOk(null); return setBad(r.error); }
    setBad(null); setCode(''); setOk('Received. It is on the bench list below.'); success(); load();
  };
  if (scan) {
    return (
      <Screen scroll={false}>
        {perm?.granted ? <CameraView style={{ flex: 1, borderRadius: 16 }} barcodeScannerSettings={{ barcodeTypes: ['qr', 'code128', 'code39'] }} onBarcodeScanned={busy ? undefined : (e) => { receive(e.data); }} /> : <Button title="Allow the camera" onPress={() => { ask(); }} />}
        <Button kind="quiet" title="Cancel" onPress={() => setScan(false)} />
      </Screen>
    );
  }
  if (!b && !err) return <Screen><Skeleton lines={5} /></Screen>;
  if (!b && err) return <Screen><Empty title={err.offline ? 'You are offline' : 'This did not load'} body={err.text} /><Button title="Try again" onPress={load} /></Screen>;
  const board = b!;
  const header = (
    <View style={{ gap: space.m, padding: space.l, paddingBottom: space.s }}>
      <H1>Intake</H1>
      <P quiet>Receive devices by scanning the code on the packing slip, inspect them against the checklist, and send back what cannot be bought.</P>
      <Card>
        <H2>Receive a device</H2>
        <Field label="Scan or type the sale code" value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} placeholder="BB-7K3M9Q" maxLength={12} />
        <Button title="Receive" kind="accent" busy={busy} disabled={!code.trim()} onPress={() => receive(code)} />
        <Button kind="quiet" title="Scan the packing slip" onPress={() => setScan(true)} />
      </Card>
      {ok ? <Note kind="ok">{ok}</Note> : null}
      {bad ? <Note kind="bad">{bad}</Note> : null}
      {err ? <Note kind="bad">{err.text}</Note> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {[['On their way', board.coming.length, false], ['On the bench', board.bench.length, board.bench.length > 0], ['IMEI checks to record', board.checks.length, board.checks.length > 0], ['To send back', board.returns.length, board.returns.length > 0]].map(([k, v, w], i) => (
          <View key={String(k)} style={{ flexGrow: 1, flexBasis: '45%' }}><Reveal i={i}><Card><P quiet>{String(k)}</P><Text style={{ fontSize: 20, fontWeight: '700', color: w ? c.warn : c.text }}>{String(v)}</Text></Card></Reveal></View>
        ))}
      </View>
    </View>
  );
  return (
    <PullActionsList<Section> data={sections(board)} keyExtractor={(s) => s.key} header={header} onRefresh={load} actions={[{ id: 'scan', label: 'Scan' }]} onAction={(a) => { if (a === 'scan') setScan(true); }}
      renderItem={({ item: s }) => (
        <View style={{ gap: space.s, paddingHorizontal: space.l, paddingVertical: space.s }}>
          <H2>{s.title}</H2>
          {s.rows.length === 0 ? <P quiet>{s.empty}</P> : s.rows.map((r, i) => (
            <Reveal key={r.id} i={i}>
              <Card onPress={() => open(`/staff/sales/${r.id}`)}>
                <Text style={{ color: c.text, fontWeight: '700', fontSize: 16 }}>{r.code}{r.title ? `: ${r.title}` : ''}</Text>
                <Badge kind={s.warn ? 'warn' : 'accent'}>{statusWords(r.status)}</Badge>
                <P quiet>{r.quantity} device{r.quantity === 1 ? '' : 's'}{r.next ? `. Next: ${r.next}` : ''}</P>
              </Card>
            </Reveal>
          ))}
        </View>
      )} ListFooterComponent={<View style={{ height: space.xxl }} />} />
  );
}
