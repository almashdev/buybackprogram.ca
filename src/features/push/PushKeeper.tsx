'use client';
import { useEffect } from 'react';
import { call, has, inApp, platform } from '@/lib/native/bridge';
import { pushState, registerPush } from '@/features/push/actions';

// Phone alerts that stay on (ported from CarmaCars release 48 CM): on every portal page in the store app, a phone whose
// alerts are allowed but which the server no longer knows (the push service dropped it, another person signed in on it,
// the keys changed) is registered again, quietly. A person who turned alerts off on this phone is left alone.
export const PUSH_OFF_KEY = 'bb-push-off';
const FCM = 'FirebaseMessaging';
export function PushKeeper() {
  useEffect(() => {
    if (!inApp() || !has(FCM)) return;
    let off = false;
    try { off = localStorage.getItem(PUSH_OFF_KEY) === '1'; } catch { off = false; }
    if (off) return;
    void (async () => {
      try {
        if ((await call<{ receive: string }>(FCM, 'checkPermissions')).receive !== 'granted') return;
        const t = (await call<{ token?: string }>(FCM, 'getToken')).token;
        if (!t) return;
        const st = await pushState(t);
        if (st && !st.this_device) await registerPush({ token: t, platform: platform() ?? 'android', device: platform() === 'ios' ? 'iPhone' : 'Android phone' });
      } catch { /* the next page tries again */ }
    })();
  }, []);
  return null;
}
