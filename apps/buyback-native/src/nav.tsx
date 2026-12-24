import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { BackHandler, Linking, Text, View } from 'react-native';
import { useEffect } from 'react';
import { ScreenGuard } from '@almash/kit/native-app/problem';
import { Pressy, H2, P, Screen, Button, useTheme } from './ui';
import { HIT, space, type } from './theme';
import parity from '../parity.json';
import { SCREENS } from './screens';
import { PdfViewer } from './PdfViewer';
import { isExternal, isIntent, resolve, type ParityMap } from './routes';

// In-app navigation by site path: every link in the app is a site path, and parity.json says which native screen shows it.
const MAP = parity as ParityMap;
type Nav = { open: (to: string) => void; openPdf: (url: string, title?: string) => void; back: () => void; depth: number };
const N = createContext<Nav>({ open: () => {}, openPdf: () => {}, back: () => {}, depth: 0 });
const PDF = 'pdf:';
export const useNav = () => useContext(N);

/** A site path drawn as its native screen. Used for tabs and for pushed pages. */
export function Route({ path }: { path: string }) {
  const r = resolve(MAP, path);
  const C = r ? SCREENS[r.screen] : undefined;
  if (!r || !C) return <Screen><H2>This page is not in the app yet</H2><P quiet>{path}</P></Screen>;
  return <C key={path} path={r.path} params={r.params} query={r.query} />;
}

export function NavProvider({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<string[]>([]);
  const { c } = useTheme();
  const open = useCallback((to: string) => {
    if (isIntent(to)) { Linking.openURL(to).catch(() => {}); return; }
    if (isExternal(to)) return; // no web pages: a web address never opens inside or outside the app
    setStack((s) => [...s, to]);
  }, []);
  const openPdf = useCallback((url: string, title = 'Document') => { if (/^https:\/\//.test(url)) setStack((s) => [...s, PDF + JSON.stringify({ url, title })]); else Linking.openURL(url).catch(() => {}); }, []);
  const back = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (stack.length === 0) return false; back(); return true; });
    return () => sub.remove();
  }, [stack.length, back]);
  const top = stack[stack.length - 1];
  return (
    <N.Provider value={{ open, openPdf, back, depth: stack.length }}>
      <View style={{ flex: 1, display: top ? 'none' : 'flex' }}>{children}</View>
      {top ? (
        <View style={{ flex: 1, backgroundColor: c.bg }}>
          <View style={{ minHeight: HIT, justifyContent: 'center', paddingHorizontal: space.l, borderBottomWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
            <Pressy label="Back" onPress={back}><Text style={{ color: c.ink, fontSize: type.body, fontWeight: '600' }}>Back</Text></Pressy>
          </View>
          <ScreenGuard key={top}>{top.startsWith(PDF) ? <PdfViewer url={(JSON.parse(top.slice(PDF.length)) as { url: string }).url} /> : <Route path={top} />}</ScreenGuard>
        </View>
      ) : null}
    </N.Provider>
  );
}
