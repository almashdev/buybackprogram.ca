/** How a device was erased, in words: the staff form, the certificate, the public check and the app use the same ones. */
export const WIPE: Record<string, string> = { factory_reset: 'Factory reset, checked', drive_erased: 'Drive erased', destroyed: 'Destroyed' };
export const WIPE_ROLE: Record<string, string> = { intake: 'Intake staff', admin: 'Administrator' };
export const CERT_CODE = /^[0-9A-F]{4}(-[0-9A-F]{4}){3}$/;
/** The code as typed or scanned ("4f7a 09c2 ..."), or null when it cannot be one. */
export function certCode(raw: string): string | null { const h = raw.toUpperCase().replace(/[^0-9A-F]/g, ''); const c = h.replace(/(.{4})(?=.)/g, '$1-'); return CERT_CODE.test(c) ? c : null; }
