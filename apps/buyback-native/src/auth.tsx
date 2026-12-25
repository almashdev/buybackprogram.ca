import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, clearSeller, clearStaff, hasKey, hasSeller, lastWho, saveWho } from './session';
import { onAlmashSignIn } from './almash';
import { investorRole } from './screens/admin/investorSession';
import { mergeWho, type Who } from './who';

// Who is using the app: a seller (signed in with email), a staff member (a phone key; roles come from the server), or nobody.
// The roles decide which portals the app shows. The server checks every call again; this only picks the tabs.
export type Me = Who;
const none: Me = { roles: [], sellerName: null, staffName: null };
type Ctx = Me & { ready: boolean; refresh: () => Promise<void> };
const C = createContext<Ctx>({ ...none, ready: false, refresh: async () => {} });
export const useMe = () => useContext(C);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me>(none); const [ready, setReady] = useState(false);
  const refresh = useCallback(async () => {
    const [seller, key] = [await hasSeller(), await hasKey()];
    const [s, t, investor] = await Promise.all([
      seller ? api.get<{ name: string | null }>('seller', '/seller/me') : null,
      key ? api.get<{ name: string | null; roles: string[] }>('staff', '/staff/me') : null,
      investorRole()]);
    if (s && !s.ok && s.code === 'auth') await clearSeller();
    if (t && !t.ok && t.code === 'auth') await clearStaff();
    const who = mergeWho(s, t, investor, await lastWho());
    await saveWho(who.roles.length ? JSON.stringify(who) : null);
    setMe(who); setReady(true);
  }, []);
  useEffect(() => { Promise.resolve().then(refresh); return onAlmashSignIn(() => { void refresh(); }); }, [refresh]);
  return <C.Provider value={{ ...me, ready, refresh }}>{children}</C.Provider>;
}
