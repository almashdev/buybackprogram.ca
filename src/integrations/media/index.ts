import 'server-only';

// Media services, one adapter each, with a fake: photo touch-ups (plain image processing), photo reading (the server's
// own picture model), short video rendering (a render service) and Google Drive folder listing. With the key set the real
// service is called; in CI and local runs the fake answers; in production without the key the job waits ("off"), so
// nothing fake ever reaches a page. Only fixed provider hosts are called, never an address a person typed.
export type Mode = 'real' | 'fake' | 'off';
const e = (k: string) => (process.env[k] ?? '').trim();
const testing = () => ['ci', 'local', 'development', 'test'].includes(e('APP_ENV'));
export const modeFor = (key: string): Mode => (e(key) ? 'real' : testing() ? 'fake' : 'off');
export class NotSetUp extends Error { constructor(what: string) { super(`${what} is not set up yet`); } }

// A 1 x 1 PNG: the fake's picture (CI only).
const FAKE_PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
const b64 = (u: Uint8Array) => Buffer.from(u).toString('base64');
const localBase = () => e('LLM_URL').replace(/\/$/, '');

export { editPhoto } from './edit.ts';
/** A marketing photo of a model in a scene. The server's own model writes text only, so there is no generator: CI gets
 *  a fake, and anything else fails with a plain reason (staff import real photos from Drive instead). */
export async function scenePhoto(_prompt: string, _model: string): Promise<{ bytes: Uint8Array; type: 'image/jpeg' | 'image/png' }> {
  if (testing()) return { bytes: FAKE_PNG, type: 'image/png' };
  throw new Error('Scene photos are not made here: the server model writes text only. Import real photos from Drive.');
}

export type Reading = Record<string, string>;
/** Reads an ID photo (name, birth_date, expiry, doc_type), a device photo (imei, serial, model), the *#06# screen (imei,
 *  imei2) or a battery screen (health, cycles). Unknown fields are left out. It uses a picture-reading model on the
 *  server's own Ollama (LLM_VISION_MODEL at LLM_URL); without it the reading waits and staff type the values. */
export type ReadKind = 'id' | 'device' | 'imei_screen' | 'battery_screen';
const FAKE_READ: Record<ReadKind, Reading> = { id: {}, device: { model: 'iPhone 13' }, imei_screen: { imei: '356938035643809' }, battery_screen: { health: '87', cycles: '412' } };
const ASK: Record<ReadKind, string> = {
  id: 'This is a photo of a Canadian ID. Answer JSON with name (as printed), birth_date (YYYY-MM-DD), expiry (YYYY-MM-DD) and doc_type. Leave out what you cannot read with confidence.',
  device: 'This is a photo of a phone, tablet or laptop, or of its settings screen. Answer JSON with imei (15 digits), serial and model. Leave out what you cannot read with confidence.',
  imei_screen: 'This is a screenshot of the screen a phone shows after dialling *#06#. Answer JSON with imei (the first IMEI, 15 digits, digits only) and imei2 (the second IMEI when one is shown). Leave out what you cannot read with confidence.',
  battery_screen: 'This is a screenshot of a phone battery health screen (iOS Settings, Android settings or the AccuBattery app). Answer JSON with health (the maximum capacity or health percent, digits only) and cycles (the cycle count, digits only, when shown). Leave out what you cannot read with confidence.'
};
export const visionMode = (): Mode => (e('LLM_URL') && e('LLM_VISION_MODEL') ? 'real' : testing() ? 'fake' : 'off');
export async function readPhoto(bytes: Uint8Array, _contentType: string, kind: ReadKind): Promise<Reading> {
  const m = visionMode();
  if (m === 'off') throw new NotSetUp('The picture-reading model');
  if (m === 'fake') return FAKE_READ[kind];
  const r = await fetch(`${localBase()}/api/chat`, { method: 'POST', signal: AbortSignal.timeout(300_000), headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: e('LLM_VISION_MODEL'), stream: false, format: 'json', keep_alive: '30m', options: { temperature: 0, num_predict: 300 },
      messages: [{ role: 'user', content: `${ASK[kind]} Reply with JSON only.`, images: [b64(bytes)] }] }) });
  if (!r.ok) throw new Error(`local model ${r.status}`);
  const j = (await r.json()) as { message?: { content?: string } };
  try { const o = JSON.parse(j.message?.content ?? '') as Record<string, unknown>; return Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === 'string' && v).map(([k, v]) => [k, String(v).slice(0, 80)])); }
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
