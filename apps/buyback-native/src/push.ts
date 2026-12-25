import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { deleteToken, getInitialNotification, getMessaging, getToken, onNotificationOpenedApp, onTokenRefresh, registerDeviceForRemoteMessages } from '@react-native-firebase/messaging';
import { api, platform } from './session';

/** Whose alerts: a staff phone key (the default) or the signed-in seller. Same server tables, different routes. */
export type Who = 'staff' | 'seller';
const route = (who: Who) => (who === 'seller' ? '/seller/push' : '/staff/push');
const register = (who: Who, token: string) => api.post<Record<string, unknown>>(who, route(who), { token, platform, device: device() });

// Phone alerts: the site sends through Firebase Cloud Messaging on both platforms (@almash/kit/push; iPhone through
// APNs with the key in Firebase), so the app registers its FCM token, never the raw APNs one. The topics and quiet hours
// are the person's notification choices on the server. Standard file from the kit (node_modules/@almash/kit/bin/native-app-scaffold.mjs).
Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: true }) });

async function fcmToken(): Promise<string> {
  if (platform === 'ios') await registerDeviceForRemoteMessages(getMessaging());
  return getToken(getMessaging());
}
const device = () => Device.modelName ?? 'Phone';

export async function turnOnAlerts(who: Who = 'staff'): Promise<{ ok: boolean; message: string }> {
  if (!Device.isDevice) return { ok: false, message: 'Alerts work on a phone, not a simulator.' };
  const cur = await Notifications.getPermissionsAsync();
  const p = cur.granted ? cur : await Notifications.requestPermissionsAsync();
  if (!p.granted) return { ok: false, message: 'Alerts are off for BuyBack Program in your phone settings. Turn them on there, then try again.' };
  const r = await register(who, await fcmToken());
  if (!r.ok) return { ok: false, message: r.error };
  return { ok: true, message: 'Alerts are on for this phone.' };
}
/** Runs `go` with the page of an alert the person tapped, whether the app was closed, in the background or open. Returns the stop function. */
export function onAlertTap(go: (url: string) => void): () => void {
  let last = '';
  const take = (id: string | undefined, url: unknown) => { if (typeof url !== 'string' || !url || (id && id === last)) return; last = id ?? ''; go(url); };
  getInitialNotification(getMessaging()).then((m) => take(m?.messageId, m?.data?.url)).catch(() => {});
  const fcm = onNotificationOpenedApp(getMessaging(), (m) => take(m.messageId, m.data?.url));
  const local = Notifications.addNotificationResponseReceivedListener((r) => take(r.notification.request.identifier, r.notification.request.content.data?.url));
  return () => { fcm(); local.remove(); };
}
let stopRefresh: (() => void) | null = null;
/** Re-register on every start and whenever Firebase rotates the token, so alerts never stop silently. */
export async function refreshAlerts(who: Who = 'staff'): Promise<void> {
  const p = await Notifications.getPermissionsAsync();
  if (p.granted && Device.isDevice) await register(who, await fcmToken());
  stopRefresh?.();
  stopRefresh = onTokenRefresh(getMessaging(), (t) => { void register(who, t); });
}
/** Takes this phone off the person's alerts, also when they sign out. When the site does not answer, the phone gives up its alert
 *  address, so nothing more arrives on it. False when neither worked. */
export async function turnOffAlerts(who: Who = 'staff'): Promise<boolean> {
  stopRefresh?.(); stopRefresh = null;
  if (!Device.isDevice) return true;
  const t = await fcmToken().catch(() => null);
  if (t && (await api.post(who, `${route(who)}/remove`, { token: t })).ok) return true;
  return deleteToken(getMessaging()).then(() => true, () => false);
}
export const ALERTS_OFF = 'Alerts are off for this phone.', ALERTS_NOT_OFF = 'Alerts could not be turned off. Check the connection and try again.';
