import { safeKey } from '../../lib/request-safety.ts';
// What a self-test screenshot stands for, from what the vision adapter read. Pure, so it is unit tested: a number
// that does not pass its check is never trusted, and the seller's phone then asks for the value to be typed.
export const luhnOk = (imei: string): boolean => {
  if (!/^[0-9]{15}$/.test(imei)) return false;
  let sum = 0;
  [...imei].forEach((c, i) => { let d = Number(c); if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; } sum += d; });
  return sum % 10 === 0;
};
const digits = (v: unknown): string => (typeof v === 'string' ? v.replace(/[^0-9]/g, '') : '');
export type ShotItem = 'imei_shot' | 'battery_shot';
export interface ShotResult { outcome: 'pass' | 'review'; value: Record<string, string>; shown: string }

export function shotResult(item: ShotItem, read: Record<string, string> | null): ShotResult {
  if (item === 'imei_shot') {
    const imei = digits(read?.imei), imei2 = digits(read?.imei2);
    if (!luhnOk(imei)) return { outcome: 'review', value: {}, shown: 'We could not read the IMEI from that picture. Our team will read it when the phone arrives.' };
    return { outcome: 'pass', value: { text: imei, ...(luhnOk(imei2) && imei2 !== imei ? { imei2 } : {}) }, shown: `IMEI ending ${imei.slice(-4)} read.` };
  }
  const health = Number(digits(read?.health)), cycles = digits(read?.cycles);
  if (!Number.isInteger(health) || health < 1 || health > 100) return { outcome: 'review', value: {}, shown: 'We could not read the battery health from that picture. Type the percent shown on the screen.' };
  return { outcome: 'pass', value: { number: String(health), ...(cycles && cycles.length <= 5 ? { cycles } : {}) }, shown: `Battery health ${health}% read.` };
}

/** An answer's extra facts from the phone: flat, short, and never a place or a person (no coordinates are accepted). */
export function cleanValue(v: unknown): Record<string, string | number | boolean> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: Record<string, string | number | boolean> = {};
  for (const [k, x] of Object.entries(v as Record<string, unknown>).slice(0, 12)) {
    if (!/^[a-z][a-z_]{0,19}$/.test(k) || !safeKey(k) || /^(lat|lng|lon|latitude|longitude|coords|position)$/.test(k)) continue;
    if (typeof x === 'number' && Number.isFinite(x)) out[k] = Math.round(x * 100) / 100;
    else if (typeof x === 'boolean') out[k] = x;
    else if (typeof x === 'string') out[k] = x.slice(0, 120);
  }
  return out;
}
