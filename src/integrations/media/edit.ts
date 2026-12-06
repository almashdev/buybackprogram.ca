/** Plain image processing with sharp, on the server. No AI: the device is never changed, so the photo shows its true
 *  condition. clean = upright, trimmed, on a light grey ground; light = exposure and contrast evened out;
 *  straighten = upright and cropped square on the middle. */
export async function editPhoto(bytes: Uint8Array, contentType: string, kind: string): Promise<{ bytes: Uint8Array; type: 'image/jpeg' | 'image/png' }> {
  if (!/^image\/(jpeg|png)$/.test(contentType)) throw new Error('not a JPEG or PNG');
  const { default: sharp } = await import('sharp');
  let img = sharp(Buffer.from(bytes), { limitInputPixels: 80_000_000 }).rotate().resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true });
  if (kind === 'light') img = img.normalise().modulate({ brightness: 1.03 });
  else if (kind === 'straighten') { const m = await img.clone().toBuffer({ resolveWithObject: true }); const side = Math.min(m.info.width, m.info.height); img = sharp(m.data).extract({ left: Math.floor((m.info.width - side) / 2), top: Math.floor((m.info.height - side) / 2), width: side, height: side }); }
  else img = img.trim({ background: '#ffffff', threshold: 12 }).flatten({ background: '#e8eaed' }).extend({ top: 40, bottom: 40, left: 40, right: 40, background: '#e8eaed' });
  return { bytes: new Uint8Array(await img.jpeg({ quality: 88 }).toBuffer()), type: 'image/jpeg' };
}
