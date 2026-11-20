import 'server-only';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { checkUpload, RULES, storageKey } from '@almash/kit/security';
import { MemoryStore, s3Store, safeKey, type Store } from '@almash/kit/storage';
import { refusalMessage } from '@almash/kit/db';
import { env } from '@/lib/env';
import { rpc } from './db';

// Files (ID images, device and inspection photos) live in the server's own storage through the kit's Store shape:
// the mounted data folder (STORAGE_DIR, /data/buyback/files in the container) or an S3-compatible bucket when its
// keys are set. Never a public folder: a file is served only by /files/<id> after the database says who may open it.
function diskStore(root: string): Store {
  const at = (k: string) => join(root, safeKey(k));
  return {
    async put(k, body, contentType) { await mkdir(dirname(at(k)), { recursive: true }); await writeFile(at(k), body); await writeFile(`${at(k)}.type`, contentType); },
    async get(k) { try { return { body: new Uint8Array(await readFile(at(k))), contentType: (await readFile(`${at(k)}.type`, 'utf8').catch(() => 'application/octet-stream')).trim() }; } catch { return null; } },
    async delete(k) { await rm(at(k), { force: true }); await rm(`${at(k)}.type`, { force: true }); }
  };
}
const g = globalThis as unknown as { __bbStore?: Store };
export function store(): Store {
  if (g.__bbStore) return g.__bbStore;
  const e = env.raw;
  if (e('STORAGE_S3_ENDPOINT') && e('STORAGE_S3_BUCKET') && e('STORAGE_S3_ACCESS_KEY_ID')) g.__bbStore = s3Store({ endpoint: e('STORAGE_S3_ENDPOINT'), bucket: e('STORAGE_S3_BUCKET'), accessKeyId: e('STORAGE_S3_ACCESS_KEY_ID'), secretAccessKey: e('STORAGE_S3_SECRET_ACCESS_KEY'), region: e('STORAGE_S3_REGION') || undefined });
  else if (e('STORAGE_DIR')) g.__bbStore = diskStore(e('STORAGE_DIR'));
  else if (env.appEnv === 'production') throw new Error('STORAGE_DIR is not set');
  else g.__bbStore = new MemoryStore();
  return g.__bbStore;
}

export type UploadKind = 'id_front' | 'id_back' | 'device_photo' | 'intake_photo' | 'label' | 'return_label' | 'other' | 'test_shot';
const PREFIX: Record<UploadKind, string> = { id_front: 'id', id_back: 'id', device_photo: 'seller', intake_photo: 'intake', label: 'labels', return_label: 'labels', other: 'other', test_shot: 'seller' };
/** One upload: size cap, the type read from the bytes, a key built here, then the database records it (and its rules). */
export async function saveUpload(file: File, kind: UploadKind, saleId: string, opts: { staffId?: string; deviceId?: string | null }): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  const rule = kind === 'label' || kind === 'return_label' || kind === 'other' || kind === 'id_front' || kind === 'id_back' ? RULES.document : RULES.photo;
  if (file.size > rule.maxBytes) return { ok: false, message: `The file is larger than ${Math.round(rule.maxBytes / 1024 / 1024)} MB.` };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const c = checkUpload(bytes, rule);
  if (!c.ok) return c;
  const key = storageKey(PREFIX[kind], c.ext);
  await store().put(key, bytes, c.contentType);
  try {
    const r = await rpc<{ id: string }>('document_add', { p: { kind, sale_id: saleId, device_id: opts.deviceId ?? null, key, content_type: c.contentType, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), staff_id: opts.staffId ?? null } });
    return { ok: true, id: r.id };
  } catch (e) { await store().delete(key).catch(() => undefined); return { ok: false, message: refusalMessage(e) }; }
}

/** The purge job: files past their date (ID images after review, a deleted account's files) leave storage for good. */
export async function purgeFiles(): Promise<number> {
  const due = await rpc<Array<{ id: string; key: string }>>('documents_purge_take', { p_limit: 100 });
  const done: string[] = [];
  for (const d of due) { try { await store().delete(d.key); done.push(d.id); } catch { /* next run */ } }
  if (done.length) await rpc('documents_purged', { p_ids: done });
  return done.length;
}
