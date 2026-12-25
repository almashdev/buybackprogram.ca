import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { createApi, timedFetch, type Api, type Audience, type KeyStore } from './api';
import { elevation } from './elevate';

// A seller keeps nothing on the phone. Staff keep one phone key, in the Keychain or Keystore only (never AsyncStorage),
// readable only while the phone is unlocked, on this phone only.
const K = { key: 'buyback.key', seller: 'buyback.seller', lock: 'buyback.biometric', who: 'buyback.who', chat: 'buyback.chat' };
const opts: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const get = (k: string) => SecureStore.getItemAsync(k, opts);
const put = (k: string, v: string | null) => (v ? SecureStore.setItemAsync(k, v, opts) : SecureStore.deleteItemAsync(k, opts));

export const hasKey = async () => (await get(K.key)) !== null;
export const saveKey = (key: string) => put(K.key, key.trim());
export const hasSeller = async () => (await get(K.seller)) !== null;
export async function saveSeller(token: string): Promise<void> { await put(K.seller, token); changed('seller', '/seller/sign-in'); }
export async function clearSeller(): Promise<void> { await put(K.seller, null); }
/** Take the staff key off this phone. A seller signed in on the same phone stays signed in. */
export async function clearStaff(): Promise<void> { elevation.clear(); await put(K.key, null); }
/** The roles last confirmed by the server, so the app opens on the right portal without a signal. They grant nothing: every call is checked. */
export const lastWho = () => get(K.who);
export const saveWho = (v: string | null) => put(K.who, v);

/** The open live chat on this phone, as the site keeps it in the browser. */
export const chatToken = () => get(K.chat);
export const saveChatToken = (v: string | null) => put(K.chat, v);

const extra = (Constants.expoConfig?.extra ?? {}) as { apiBase?: string; build?: number };
const base = extra.apiBase ?? 'https://buybackprogram.ca/api/m/v1';
/** The site this build talks to: the Live map's files come from it. */
export const SITE = base.replace(/\/api\/.*$/, '');
const build = extra.build ?? 1;
/** The site's address, for the pictures the lessons use. */
export const site = base.replace(/\/api\/m\/v1\/?$/, '');
const store: KeyStore = { get: () => get(K.key) };
const sellerStore: KeyStore = { get: () => get(K.seller) };
const raw = createApi(base, build, store, timedFetch(), sellerStore);
const listeners = new Set<(who: Audience, path: string) => void>();
const changed = (who: Audience, path: string) => listeners.forEach((l) => l(who, path));
/** Told after a write that the site accepted and after a seller sign-in: the widget and the card follow (src/glance.ts). */
export const onChange = (l: (who: Audience, path: string) => void): void => { listeners.add(l); };
export const api: Api = { ...raw, post: async (who, path, body, headers) => { const r = await raw.post<never>(who, path, body, headers); if (r.ok) changed(who, path); return r; } };
export const platform: 'ios' | 'android' = Platform.OS === 'android' ? 'android' : 'ios';

/** Face ID or fingerprint unlock for the staff tools, when the person turned it on in Settings. */
export const biometricOn = async () => (await get(K.lock)) === '1';
export async function setBiometric(on: boolean): Promise<boolean> {
  if (on) {
    const ok = (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
    if (!ok) return false;
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Turn on unlock for BuyBack' });
    if (!r.success) return false;
  }
  await put(K.lock, on ? '1' : '0');
  return true;
}
export async function unlock(): Promise<boolean> {
  if (!(await biometricOn())) return true;
  const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock BuyBack', fallbackLabel: 'Use passcode' });
  return r.success;
}
