import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { startSaved } from '@almash/kit/native-app/saved-files';
import { createApi, timedFetch, type Api, type Audience, type KeyStore } from './api';
import { KEEP, STRIP } from './kept';
import { elevation } from './elevate';

// A seller keeps nothing on the phone. Staff keep one phone key, in the Keychain or Keystore only (never AsyncStorage),
// readable only while the phone is unlocked, on this phone only.
const K = { key: 'buyback.key', seller: 'buyback.seller', lock: 'buyback.biometric', who: 'buyback.who', chat: 'buyback.chat' };
const opts: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const get = (k: string) => SecureStore.getItemAsync(k, opts);
const put = (k: string, v: string | null) => (v ? SecureStore.setItemAsync(k, v, opts) : SecureStore.deleteItemAsync(k, opts));

export const hasKey = async () => (await get(K.key)) !== null;
type Side = 'staff' | 'seller';
const ended = new Set<(who: Side) => Promise<void>>();
/** Told when a sign-in ends or another one takes its place, so nothing of that person waits on this phone (src/uploads.ts). */
export const onEnded = (l: (who: Side) => Promise<void>): void => { ended.add(l); };
/** The old sign-in goes first with the chat it wrote, then what waited for it, and only then the new one is there: nothing goes out in another name. */
async function replace(who: Side, v: string | null): Promise<void> { const was = await get(K[who === 'staff' ? 'key' : 'seller']); if (was) await saved.forget(was); if (was && who === 'seller') await put(K.chat, null); await put(K[who === 'staff' ? 'key' : 'seller'], null); for (const l of ended) await l(who); if (v) await put(K[who === 'staff' ? 'key' : 'seller'], v); }
export const saveKey = (key: string) => replace('staff', key.trim());
export const hasSeller = async () => (await get(K.seller)) !== null;
/** `same`: the same person with a new token, after a new password. */
export async function saveSeller(token: string, same = false): Promise<void> { await (same ? put(K.seller, token) : replace('seller', token)); changed('seller', '/seller/sign-in'); }
export async function clearSeller(): Promise<void> { await replace('seller', null); }
/** Take the staff key off this phone. A seller signed in on the same phone stays signed in. */
export async function clearStaff(): Promise<void> { elevation.clear(); await replace('staff', null); }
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
/** What a photo sent behind the person needs (src/uploads.ts): the same address, build and phone key as every other call. */
export const apiBase = base, apiBuild = build, staffKey = () => get(K.key);
const store: KeyStore = { get: staffKey };
const sellerStore: KeyStore = { get: () => get(K.seller) };
/** What was opened before opens with no signal, for the person who opened it (src/kept.ts). */
const saved = startSaved({ base, keep: KEEP, strip: STRIP, version: Constants.expoConfig?.version ?? '0' });
const raw = createApi(base, build, store, saved.wrap(timedFetch()), sellerStore);
/** The sign-in a voice clip goes with: staff first, as they write the most. */
export const voiceToken = async () => (await get(K.key)) ?? (await get(K.seller));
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
