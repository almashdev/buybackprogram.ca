import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { getMessaging, getToken } from '@react-native-firebase/messaging';

/** This phone's alert address when alerts are allowed, else null (used to ask which choices belong to this phone). */
export async function thisToken(): Promise<string | null> {
  try {
    if (!Device.isDevice) return null;
    const p = await Notifications.getPermissionsAsync();
    return p.granted ? await getToken(getMessaging()) : null;
  } catch { return null; }
}
