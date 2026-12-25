import * as SecureStore from 'expo-secure-store';
import { keepRef, readRef } from './pub';

const KEY = 'buyback.page';
/** A visit to a Sales person's page: the next form sent from this phone is theirs, as the site's cookie does it (REQ-115). */
export const visited = (handle: string, days: number) => SecureStore.setItemAsync(KEY, keepRef(handle, days)).catch(() => undefined);
export const pageRef = async (): Promise<string | undefined> => readRef(await SecureStore.getItemAsync(KEY).catch(() => null));
