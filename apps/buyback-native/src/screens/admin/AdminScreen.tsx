import { useCallback } from 'react';
import { Linking } from 'react-native';
import { query } from '../../api';
import { api } from '../../session';
import { useNav } from '../../nav';
import { PageView } from './PageView';
import type { AdminPage } from './model';

/** An Admin page by its server key (GET /admin/page/:key), optionally with a query such as the seller id. */
export function AdminScreen({ pageKey, q }: { pageKey: string; q?: Record<string, string> }) {
  const qs = q ? query(q) : ''; const { openPdf } = useNav();
  const load = useCallback(() => api.get<AdminPage>('staff', `/admin/page/${pageKey}${qs}`), [pageKey, qs]);
  // Investor documents: a PDF opens in the native viewer through a five minute signed link; a deck link opens as the web page it is.
  const openDoc = useCallback(async (version: string) => {
    const r = await api.post<{ kind: 'pdf' | 'link'; url: string }>('staff', '/staff/files/link', { kind: 'investor', version });
    if (!r.ok) return;
    if (r.data.kind === 'pdf') openPdf(r.data.url, 'Investor document'); else Linking.openURL(r.data.url).catch(() => {});
  }, [openPdf]);
  return <PageView load={load} openDoc={pageKey === 'investors' ? openDoc : undefined} />;
}
