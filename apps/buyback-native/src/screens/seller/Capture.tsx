import { api } from '../../session';

type Sent = { ok: boolean; message: string; outcome?: string };
/** Send one picture to one of the site's own upload doors (the same doors and checks as the website). */
async function send(path: string, uri: string, name: string, fields: Record<string, string>): Promise<Sent> {
  const m = await api.meta(); const lost = 'The upload did not finish. Check your connection and try again.';
  if (!m.ok) return { ok: false, message: m.error };
  const f = new FormData();
  f.append('file', { uri, name, type: 'image/jpeg' } as unknown as Blob);
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  try {
    const r = await fetch(`${m.data.site}${path}`, { method: 'POST', body: f });
    const j = (await r.json().catch(() => null)) as Partial<Sent> | null;
    return j?.ok ? { ok: true, message: j.message ?? 'Saved.', outcome: j.outcome } : { ok: false, message: j?.message ?? lost };
  } catch { return { ok: false, message: lost }; }
}
/** A screenshot for the seller's own test (the IMEI screen, the battery screen); the answer says what was read from it. */
export const sendShot = (uri: string, item: string, token: string) => send('/api/device-test/shot', uri, `${item}.jpg`, { item, token });
