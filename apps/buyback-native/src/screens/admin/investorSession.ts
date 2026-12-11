import * as SecureStore from 'expo-secure-store';
import { api } from '../../session';

// The investor's session token ("bbi_" and the site's 43-character session), in the Keychain or Keystore on this phone only.
const KEY = 'buyback.investor';
const opts: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
export const getInvestorToken = (): Promise<string | null> => SecureStore.getItemAsync(KEY, opts);
export const saveInvestorToken = (t: string): Promise<void> => SecureStore.setItemAsync(KEY, t, opts);
export async function clearInvestor(): Promise<void> {
  const t = await getInvestorToken();
  if (t) await api.post('public', '/investor/sign-out', { token: t });
  await SecureStore.deleteItemAsync(KEY, opts);
}
/** True when a saved session is still good: App-level auth can add the role "investor" from this. */
export async function investorRole(): Promise<boolean> {
  const t = await getInvestorToken(); if (!t) return false;
  const r = await api.post('public', '/investor/page/documents', { token: t });
  if (!r.ok && r.code === 'auth') await SecureStore.deleteItemAsync(KEY, opts);
  return r.ok;
}
