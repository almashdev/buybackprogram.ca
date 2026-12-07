import { useCallback } from 'react';
import { query } from '../../api';
import { api } from '../../session';
import { PageView } from './PageView';
import type { AdminPage } from './model';

/** An Admin page by its server key (GET /admin/page/:key), optionally with a query such as the seller id. */
export function AdminScreen({ pageKey, q }: { pageKey: string; q?: Record<string, string> }) {
  const qs = q ? query(q) : '';
  const load = useCallback(() => api.get<AdminPage>('staff', `/admin/page/${pageKey}${qs}`), [pageKey, qs]);
  return <PageView load={load} />;
}
