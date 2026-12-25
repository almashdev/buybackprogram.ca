'use server';
import { alertSeen } from '../alert-seen';
import { getStaff } from '../staff';

/** The website's side of alertSeen: the signed-in person's own alerts, by id or by the page in front of them. */
export async function seeAlerts(ids: string[], path: string): Promise<number> {
  const s = await getStaff();
  if (!s || s.suspended) return 0;
  return alertSeen(s.id, ids.filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 200), String(path).slice(0, 400));
}
