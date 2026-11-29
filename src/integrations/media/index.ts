import 'server-only';

// Media services, one adapter each, with a fake: photo touch-ups and scene photos (Gemini image model), photo reading
// (Gemini vision), short video rendering (a render service) and Google Drive folder listing. With the key set the real
// service is called; in CI and local runs the fake answers; in production without the key the job waits ("off"), so
// nothing fake ever reaches a page. Only fixed provider hosts are called, never an address a person typed.
export type Mode = 'real' | 'fake' | 'off';
const e = (k: string) => (process.env[k] ?? '').trim();
const testing = () => ['ci', 'local', 'development', 'test'].includes(e('APP_ENV'));
export const modeFor = (key: string): Mode => (e(key) ? 'real' : testing() ? 'fake' : 'off');
export class NotSetUp extends Error { constructor(what: string) { super(`${what} is not set up yet`); } }

// A 1 x 1 PNG: the fake's picture (CI only).
const FAKE_PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta/models';
type Part = { text?: string; inlineData?: { mimeType: string; data: string } };
async function gemini(model: string, parts: Part[], wantImage: boolean): Promise<Part[]> {
  const r = await fetch(`${GEMINI}/${model}:generateContent`, { method: 'POST', signal: AbortSignal.timeout(60_000), headers: { 'content-type': 'application/json', 'x-goog-api-key': e('GEMINI_API_KEY') },
    body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: wantImage ? { responseModalities: ['IMAGE'] } : { responseMimeType: 'application/json' } }) });
  if (!r.ok) throw new Error(`gemini ${r.status}`);
  const j = (await r.json()) as { candidates?: Array<{ content?: { parts?: Part[] } }> };
  return j.candidates?.[0]?.content?.parts ?? [];
}
const imageOf = (parts: Part[]) => { const p = parts.find((x) => x.inlineData?.data); if (!p?.inlineData) throw new Error('no image returned');
  const type = p.inlineData.mimeType === 'image/jpeg' ? 'image/jpeg' : 'image/png'; return { bytes: Uint8Array.from(Buffer.from(p.inlineData.data, 'base64')), type: type as 'image/jpeg' | 'image/png' }; };
const b64 = (u: Uint8Array) => Buffer.from(u).toString('base64');

const EDIT: Record<string, string> = {
  clean: 'Replace only the background with a plain light grey studio background. Keep the device exactly as it is: every scratch, crack, mark and colour stays. Do not add or remove anything on the device.',
  light: 'Correct only the exposure and white balance so the device looks as it does in daylight. Keep every scratch, crack and mark exactly as it is.',
  straighten: 'Straighten and crop the photo so the device is level and centred. Keep the device and every mark on it exactly as it is.'
};
/** A touch-up of an original photo. The device itself is never changed, so the photo still shows its true condition. */
export async function editPhoto(bytes: Uint8Array, contentType: string, kind: string): Promise<{ bytes: Uint8Array; type: 'image/jpeg' | 'image/png' }> {
  const m = modeFor('GEMINI_API_KEY');
  if (m === 'off') throw new NotSetUp('The image key');
  if (m === 'fake') return { bytes, type: contentType === 'image/png' ? 'image/png' : 'image/jpeg' };
  return imageOf(await gemini(e('GEMINI_IMAGE_MODEL') || 'gemini-2.5-flash-image', [{ text: EDIT[kind] ?? EDIT.clean }, { inlineData: { mimeType: contentType, data: b64(bytes) } }], true));
}
/** A marketing photo of a model in a scene. */
export async function scenePhoto(prompt: string, model: string): Promise<{ bytes: Uint8Array; type: 'image/jpeg' | 'image/png' }> {
  const m = modeFor('GEMINI_API_KEY');
  if (m === 'off') throw new NotSetUp('The image key');
  if (m === 'fake') return { bytes: FAKE_PNG, type: 'image/png' };
  return imageOf(await gemini(e('GEMINI_IMAGE_MODEL') || 'gemini-2.5-flash-image', [{ text: `A realistic photo of a used ${model}. ${prompt} No text, no watermark, no other brand names.` }], true));
}

export type Reading = Record<string, string>;
/** Reads an ID photo (name, birth_date, expiry, doc_type), a device photo (imei, serial, model), the *#06# screen (imei,
 *  imei2) or a battery screen (health, cycles). Unknown fields are left out. */
export type ReadKind = 'id' | 'device' | 'imei_screen' | 'battery_screen';
const FAKE_READ: Record<ReadKind, Reading> = { id: {}, device: { model: 'iPhone 13' }, imei_screen: { imei: '356938035643809' }, battery_screen: { health: '87', cycles: '412' } };
const ASK: Record<ReadKind, string> = {
  id: 'This is a photo of a Canadian ID. Answer JSON with name (as printed), birth_date (YYYY-MM-DD), expiry (YYYY-MM-DD) and doc_type. Leave out what you cannot read with confidence.',
  device: 'This is a photo of a phone, tablet or laptop, or of its settings screen. Answer JSON with imei (15 digits), serial and model. Leave out what you cannot read with confidence.',
  imei_screen: 'This is a screenshot of the screen a phone shows after dialling *#06#. Answer JSON with imei (the first IMEI, 15 digits, digits only) and imei2 (the second IMEI when one is shown). Leave out what you cannot read with confidence.',
  battery_screen: 'This is a screenshot of a phone battery health screen (iOS Settings, Android settings or the AccuBattery app). Answer JSON with health (the maximum capacity or health percent, digits only) and cycles (the cycle count, digits only, when shown). Leave out what you cannot read with confidence.'
};
export async function readPhoto(bytes: Uint8Array, contentType: string, kind: ReadKind): Promise<Reading> {
  const m = modeFor('GEMINI_API_KEY');
  if (m === 'off') throw new NotSetUp('The vision key');
  if (m === 'fake') return FAKE_READ[kind];
  const ask = ASK[kind];
  const parts = await gemini(e('GEMINI_VISION_MODEL') || 'gemini-2.5-flash', [{ text: ask }, { inlineData: { mimeType: contentType, data: b64(bytes) } }], false);
  try { const j = JSON.parse(parts.map((p) => p.text ?? '').join('')) as Record<string, unknown>; return Object.fromEntries(Object.entries(j).filter(([, v]) => typeof v === 'string' && v).map(([k, v]) => [k, String(v).slice(0, 80)])); }
  catch { return {}; }
}

/** Renders a short vertical video from the script lines; answers the video's https address. */
export async function renderVideo(v: { title: string; script: Array<{ s: number; text: string }>; seconds: number; cover_text: string }): Promise<string> {
  const m = modeFor('VIDEO_RENDER_KEY');
  if (m === 'off') throw new NotSetUp('The video key');
  if (m === 'fake') return 'https://buybackprogram.ca/og?fake-video=1';
  const base = e('VIDEO_RENDER_URL');
  if (!/^https:\/\//.test(base)) throw new NotSetUp('The video service address');
  const r = await fetch(base, { method: 'POST', signal: AbortSignal.timeout(30_000), headers: { 'content-type': 'application/json', authorization: `Bearer ${e('VIDEO_RENDER_KEY')}` },
    body: JSON.stringify({ format: '1080x1920', seconds: v.seconds, cover: v.cover_text, brand: { name: 'BuyBack Program', navy: '#0b1f3a', amber: '#f5a524' }, lines: v.script }) });
  const j = (await r.json().catch(() => ({}))) as { url?: string };
  if (!r.ok || !j.url || !/^https:\/\//.test(j.url)) throw new Error(`video ${r.status}`);
  return j.url;
}

const DRIVE = 'https://www.googleapis.com/drive/v3/files';
/** The images in a shared Drive folder (by its id only). */
export async function driveList(folderId: string): Promise<Array<{ id: string; name: string }>> {
  if (!/^[A-Za-z0-9_-]{10,80}$/.test(folderId)) throw new Error('bad folder id');
  const m = modeFor('GOOGLE_DRIVE_KEY');
  if (m === 'off') throw new NotSetUp('The Google Drive key');
  if (m === 'fake') return [{ id: `fake${folderId.slice(0, 12)}a`, name: 'Sample photo' }];
  const q = encodeURIComponent(`'${folderId}' in parents and mimeType contains 'image/' and trashed = false`);
  const r = await fetch(`${DRIVE}?q=${q}&fields=files(id,name)&pageSize=200&key=${encodeURIComponent(e('GOOGLE_DRIVE_KEY'))}`, { signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new Error(`drive ${r.status}`);
  return ((await r.json()) as { files?: Array<{ id: string; name: string }> }).files ?? [];
}
/** One Drive file's bytes (12 MB at most). */
export async function driveGet(fileId: string): Promise<{ bytes: Uint8Array; type: string }> {
  if (!/^[A-Za-z0-9_-]{10,120}$/.test(fileId)) throw new Error('bad file id');
  const m = modeFor('GOOGLE_DRIVE_KEY');
  if (m === 'off') throw new NotSetUp('The Google Drive key');
  if (m === 'fake') return { bytes: FAKE_PNG, type: 'image/png' };
  const r = await fetch(`${DRIVE}/${fileId}?alt=media&key=${encodeURIComponent(e('GOOGLE_DRIVE_KEY'))}`, { signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`drive ${r.status}`);
  const buf = new Uint8Array(await r.arrayBuffer());
  if (buf.length > 12 * 1024 * 1024) throw new Error('file larger than 12 MB');
  return { bytes: buf, type: r.headers.get('content-type') ?? '' };
}
