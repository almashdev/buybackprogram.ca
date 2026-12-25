// The Simulator walk's way in (native-sim.yml, `screens`): the real app, driven by drive.mjs on the same Mac. The workflow makes this the
// app's entry in its own copy only; no store build has it (package.json main stays index.ts).
import { useEffect, useState } from 'react';
import { DeviceEventEmitter, useWindowDimensions } from 'react-native';
import { registerRootComponent } from 'expo';
import * as SecureStore from 'expo-secure-store';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { startErrorReports } from '@almash/kit/native-app/problem';
import { getMessaging, setBackgroundMessageHandler } from '@react-native-firebase/messaging';
import App from '../../App';
import { glance } from '../../src/glance';

const DRIVER = 'http://localhost:3499/poll', KEYS = ['buyback.key', 'buyback.seller', 'buyback.who', 'buyback.investor'];
type Cmd = { id: number; store?: Record<string, string>; path?: string };
const real = globalThis.fetch; let busy = 0; const calls: string[] = [], errors: string[] = [];
globalThis.fetch = (async (...a: Parameters<typeof fetch>) => { busy++; calls.push(String(a[0]).replace(/^https?:\/\/[^/]+/, '')); try { return await real(...a); } finally { busy--; } }) as typeof fetch;
const said = console.error; console.error = (...a: unknown[]) => { errors.push(a.map(String).join(' ').slice(0, 400)); said(...a); };
startErrorReports({ url: 'http://localhost:3400/api/client-error', version: 'sim' });
const wait = (ms: number) => new Promise((r) => { setTimeout(r, ms); });

function Reporter({ onStore }: { onStore: () => void }) {
  const w = useWindowDimensions(), i = useSafeAreaInsets(); const seen = JSON.stringify({ w: w.width, h: w.height, scale: w.scale, font: w.fontScale, insets: i });
  useEffect(() => {
    let on = true, done = last;
    const loop = async () => {
      while (on) {
        try {
          const c = (await (await real(DRIVER, { method: 'POST', body: JSON.stringify({ done, busy, window: JSON.parse(seen), calls: calls.splice(0), errors: errors.splice(0) }) })).json()) as Cmd | null;
          if (c && c.id !== last) {
            last = c.id;
            if (c.store) { for (const k of KEYS) await SecureStore.deleteItemAsync(k); for (const [k, v] of Object.entries(c.store)) await SecureStore.setItemAsync(k, v, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }); onStore(); await wait(900); }
            for (let n = 0; c.path && n < 40 && DeviceEventEmitter.listenerCount('url') === 0; n++) await wait(100);
            if (c.path) DeviceEventEmitter.emit('url', { url: `https://buybackprogram.ca${c.path}` });
            await wait(250); done = c.id;
          }
        } catch (e) { errors.push(`walk: ${String(e)}`); await wait(500); }
        await wait(150);
      }
    };
    void loop(); return () => { on = false; };
  }, [seen, onStore]);
  return null;
}
let last = 0;
function Walk() { const [n, setN] = useState(0); const [again] = useState(() => () => setN((x) => x + 1)); return <><App key={n} /><SafeAreaProvider style={{ position: 'absolute', width: '100%', height: '100%', opacity: 0 }} pointerEvents="none"><Reporter onStore={again} /></SafeAreaProvider></>; }
setBackgroundMessageHandler(getMessaging(), () => glance.run(true));
registerRootComponent(Walk);
