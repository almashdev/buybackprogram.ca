import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as SecureStore from 'expo-secure-store';
import { almashLogin } from './almash-login';
import { api, saveSeller, SITE } from './session';

const KEY = 'buyback.almash', opts: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const changed = new Set<() => void>();
/** Runs `f` when an Almash sign-in put a seller on this phone. Returns the stop function. */
export const onAlmashSignIn = (f: () => void) => { changed.add(f); return () => { changed.delete(f); }; };
/** The Almash sign-in of this phone (src/almash-login.ts holds the rules). */
export const almash = almashLogin({
  site: SITE, now: () => Date.now(), random: () => Crypto.getRandomBytes(32),
  digest: (t) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, t, { encoding: Crypto.CryptoEncoding.BASE64 }),
  read: () => SecureStore.getItemAsync(KEY, opts), write: (v) => (v ? SecureStore.setItemAsync(KEY, v, opts) : SecureStore.deleteItemAsync(KEY, opts)),
  browse: (url) => Linking.openURL(url), exchange: (code, verifier) => api.post<{ token: string }>('public', '/seller/almash', { code, verifier }), signedIn: async (t) => { await saveSeller(t); changed.forEach((f) => f()); }
});
// the return can arrive while the app runs (also while it is locked) or as the address that started it
Linking.addEventListener('url', (e) => { almash.finish(e.url).catch(() => {}); });
Linking.getInitialURL().then((u) => (u ? almash.finish(u) : undefined)).catch(() => {});
