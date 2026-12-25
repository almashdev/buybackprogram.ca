import 'server-only';
import { rpc } from './db';

/** Reads this person's own alerts: the ones they opened, or those that point at the page they are on (migration 0119). Returns how
 *  many became read; a failure reads none and never stops a page. */
export const alertSeen = (staffId: string, ids: string[], path: string): Promise<number> =>
  rpc<number>('alert_seen', { p_staff: staffId, p_ids: ids, p_path: path }).catch(() => 0);
