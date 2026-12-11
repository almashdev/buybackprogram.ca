import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, clearSeller, hasKey, hasSeller, clearAll } from './session';
import { investorRole } from './screens/admin/investorSession';

// Who is using the app: a seller (signed in with email), a staff member (a phone key; roles come from the server), or nobody.
// The roles decide which portals the PortalShell shows. The server checks every call again; this only picks the tabs.
export type Me = { roles: string[]; sellerName: string | null; staffName: string | null };
const none: Me = { roles: [], sellerName: null, staffName: null };
type Ctx = Me & { ready: boolean; refresh: () => Promise<void>; signOut: () => Promise<void> };
const C = createContext<Ctx>({ ...none, ready: false, refresh: async () => {}, signOut: async () => {} });
export const useMe = () => useContext(C);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me>(none); const [ready, setReady] = useState(false);
  const refresh = useCallback(async () => {
    const roles: string[] = []; let sellerName: string | null = null, staffName: string | null = null;
    const s = await api.get<{ name: string | null }>('seller', '/seller/me');
    if (s.ok) { roles.push('seller'); sellerName = s.data.name; } else if (s.code === 'auth' && (await hasSeller())) await clearSeller();
    if (await hasKey()) {
      const t = await api.get<{ name: string | null; roles: string[] }>('staff', '/staff/me');
      if (t.ok) { roles.push(...t.data.roles); staffName = t.data.name; } else if (t.code === 'auth') await clearAll();
    }
    if (await investorRole()) roles.push('investor');
    setMe({ roles: [...new Set(roles)], sellerName, staffName }); setReady(true);
  }, []);
  useEffect(() => { Promise.resolve().then(refresh); }, [refresh]);
  const signOut = useCallback(async () => { await clearAll(); await refresh(); }, [refresh]);
  return <C.Provider value={{ ...me, ready, refresh, signOut }}>{children}</C.Provider>;
}
