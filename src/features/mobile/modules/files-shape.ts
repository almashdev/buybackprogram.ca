// The pure parts of the app's file uploads (files-upload.ts): reading the base64 body and cleaning a file name. Unit tested.

/** Decode a base64 string the app sent; null when it is not base64 or is larger than `max` bytes. */
export function decodeBase64(s: unknown, max: number): Uint8Array | null {
  if (typeof s !== 'string' || s.length === 0 || s.length > Math.ceil(max / 3) * 4 + 8 || !/^[A-Za-z0-9+/\r\n]+={0,2}$/.test(s)) return null;
  const b = Buffer.from(s, 'base64');
  return b.length > 0 && b.length <= max ? new Uint8Array(b) : null;
}
/** A file name safe to keep in a log: letters, digits and a few marks, at most 80 characters. */
export const safeName = (s: unknown, fallback: string): string => (typeof s === 'string' ? s.replace(/[^\w. -]/g, '').slice(0, 80).trim() : '') || fallback;
