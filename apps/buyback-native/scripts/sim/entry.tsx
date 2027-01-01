// The Simulator walk's way in (native-sim.yml, `screens`): the real app, driven by drive.mjs on the same Mac. The workflow makes this the
// app's entry in its own copy only; no store build has it (package.json main stays index.ts).
import { holds, press, says, stroll, tick, typeIn, typeLowest } from './touch';
import { useEffect, useState } from 'react';
import { DeviceEventEmitter, Keyboard, useWindowDimensions } from 'react-native';
import { registerRootComponent, requireNativeModule } from 'expo';
import * as FileSystem from 'expo-file-system/legacy';
import * as SecureStore from 'expo-secure-store';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { startErrorReports } from '@almash/kit/native-app/problem';
import { getMessaging, setBackgroundMessageHandler } from '@react-native-firebase/messaging';
import App from '../../App';
import { glance } from '../../src/glance';

const DRIVER = 'http://localhost:3499/poll', KEYS = ['buyback.key', 'buyback.seller', 'buyback.who', 'buyback.investor'];
type Cmd = { id: number; store?: Record<string, string>; path?: string; press?: string; type?: string; closeKeys?: boolean; offline?: boolean; words?: string; /** is this still typed in a field? */ holds?: string; /** a film: one step at the pace of a person */ film?: { press?: string; field?: string; text?: string; tick?: boolean; read?: boolean } };
const real = globalThis.fetch; let busy = 0, offline = false; const calls: string[] = [], errors: string[] = [];
globalThis.fetch = (async (...a: Parameters<typeof fetch>) => { if (offline) throw new TypeError('Network request failed'); busy++; calls.push(String(a[0]).replace(/^https?:\/\/[^/]+/, '')); try { return await real(...a); } finally { busy--; } }) as typeof fetch;
const said = console.error; console.error = (...a: unknown[]) => { errors.push(a.map((x) => (x instanceof Error ? `${x.message} ${(x.stack ?? '').split('\n').slice(1, 9).map((l) => l.trim()).join(' < ')}` : String(x))).join(' ').slice(0, 1200)); said(...a); };
startErrorReports({ url: 'http://localhost:3400/api/client-error', version: 'sim' });
// The phone's photo list is the system's own page, which nothing here can touch: it answers one photo from the walk's Mac. All that follows is the app's own.
(requireNativeModule('ExponentImagePicker') as Record<string, unknown>).launchImageLibraryAsync = async () => {
  const uri = `${FileSystem.cacheDirectory}walk-${Date.now()}.jpg`; await FileSystem.downloadAsync('http://localhost:3499/photo.jpg', uri); const i = await FileSystem.getInfoAsync(uri);
  return { canceled: false, assets: [{ uri, width: 900, height: 900, type: 'image', mimeType: 'image/jpeg', fileName: 'walk.jpg', fileSize: i.exists ? i.size : 0 }] };
};
const BROKEN = ['This page did not open', 'No connection. Check your signal'];
const wait = (ms: number) => new Promise((r) => { setTimeout(r, ms); });

function Reporter({ onStore }: { onStore: () => void }) {
  const w = useWindowDimensions(), i = useSafeAreaInsets(); const high = w.height; const seen = JSON.stringify({ w: w.width, h: w.height, scale: w.scale, font: w.fontScale, insets: i });
  useEffect(() => {
    let on = true, done = last, said: unknown = null;
    const loop = async () => {
      while (on) {
        try {
          const c = (await (await real(DRIVER, { method: 'POST', body: JSON.stringify({ done, said, busy, broken: BROKEN.map(says), window: JSON.parse(seen), calls: calls.splice(0), errors: errors.splice(0) }) })).json()) as Cmd | null;
          if (c && c.id !== last) {
            last = c.id;
            if (c.store) { for (const k of KEYS) await SecureStore.deleteItemAsync(k); for (const [k, v] of Object.entries(c.store)) await SecureStore.setItemAsync(k, v, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }); onStore(); await wait(900); }
            for (let n = 0; c.path && n < 40 && DeviceEventEmitter.listenerCount('url') === 0; n++) await wait(100);
            if (c.path) DeviceEventEmitter.emit('url', { url: `https://buybackprogram.ca${c.path}` });
            said = null;
            if (c.offline !== undefined) offline = c.offline;
            if (c.closeKeys) { Keyboard.dismiss(); await wait(700); }
            if (c.press) said = await press(c.press);
            if (c.type) { const t = await typeLowest(c.type, high, () => Keyboard.isVisible()).catch(() => null); said = t && { label: t.label, field: t.field, keys: Keyboard.metrics()?.screenY ?? null }; }
            if (c.film) { const x = c.film; if (x.press) said = await press(x.press, high); if (x.field) { said = await typeIn(x.field, x.text ?? '', high); Keyboard.dismiss(); await wait(500); } if (x.tick) said = (await tick(high)) ? '' : 'no box to tick'; if (x.read) await stroll(high); }
            if (c.words) said = says(c.words);
            if (c.holds) said = holds(c.holds);
            await wait(250); done = c.id;
          }
        } catch (e) { errors.push(`walk: ${String(e)}`); done = last; await wait(500); }
        await wait(150);
      }
    };
    void loop(); return () => { on = false; };
  }, [seen, high, onStore]);
  return null;
}
let last = 0;
function Walk() { const [n, setN] = useState(0); const [again] = useState(() => () => setN((x) => x + 1)); return <><App key={n} /><SafeAreaProvider style={{ position: 'absolute', width: '100%', height: '100%', opacity: 0 }} pointerEvents="none"><Reporter onStore={again} /></SafeAreaProvider></>; }
setBackgroundMessageHandler(getMessaging(), () => glance.run(true));
registerRootComponent(Walk);
