import 'server-only';
import { fakeCheck, type ImeiResult } from './fake';

// The device check adapter. IMEI_PROVIDER=fake (never in production) uses the fake; IMEI_PROVIDER=http posts the IMEI to
// IMEI_CHECK_URL with IMEI_CHECK_KEY and reads { blacklisted, financed, locked } back. Without a provider nothing is
// checked automatically and Intake records the check by hand, as before.
export function providerOn(): boolean {
  const p = process.env.IMEI_PROVIDER;
  return (p === 'fake' && process.env.APP_ENV !== 'production') || (p === 'http' && !!process.env.IMEI_CHECK_URL && !!process.env.IMEI_CHECK_KEY);
}
export async function checkImei(imei: string): Promise<ImeiResult> {
  if (process.env.IMEI_PROVIDER === 'fake') return fakeCheck(imei);
  try {
    const r = await fetch(process.env.IMEI_CHECK_URL!, { method: 'POST', signal: AbortSignal.timeout(10_000), headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.IMEI_CHECK_KEY}` }, body: JSON.stringify({ imei }) });
    if (!r.ok) return { result: 'retry', note: `provider ${r.status}` };
    const j = (await r.json()) as { blacklisted?: boolean; financed?: boolean; locked?: boolean };
    const why = [j.blacklisted ? 'reported lost or stolen' : null, j.financed ? 'still under a payment plan' : null, j.locked ? 'activation lock on' : null].filter(Boolean);
    return why.length ? { result: 'flagged', note: `Device check: ${why.join(', ')}` } : { result: 'clear', note: 'Device check: no blacklist, financing or lock record' };
  } catch { return { result: 'retry', note: 'provider unreachable' }; }
}
