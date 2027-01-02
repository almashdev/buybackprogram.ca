import 'server-only';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { checkUpload, idPhotoProblem, RULES, type SharpLike } from '@almash/kit/security';
import { MemoryStore, s3Store, safeKey, type Store } from '@almash/kit/storage';
import { refusalMessage } from '@almash/kit/db';
import { storeOnce, uploadKey, uploadObjectKey } from '@almash/kit/uploads/server';
import { env } from '@/lib/env';
import { rpc } from './db';
import { isRefusal, ownerOf, rpc as receipts } from './uploads';

// Files (ID images, device and inspection photos) live in the server's own storage through the kit's Store shape:
// the mounted data folder (STORAGE_DIR, /data/files in the container) or an S3-compatible bucket when its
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
export type Saved = { ok: true; id: string } | { ok: false; message: string; status: 422 | 503 };
/**
 * Stores checked bytes and lets the database record them. A file that comes with a device's key (`headers`) is stored once however
 * often it is sent: the same key of the same account is the same place. Refused, the file leaves again; on an outage it stays for the next try.
 */
export async function storeFile(o: { headers?: Headers; owner: string; place: string; about: string; prefix: string; ext: string; bytes: Uint8Array; contentType: string }, record: (key: string) => Promise<{ id: string }>): Promise<Saved> {
  const key = uploadKey(o.headers);
  const at = uploadObjectKey(o.prefix, `${o.owner}:${o.place}:${o.about}`, key, o.ext);
  try {
    const r = await storeOnce(receipts, { owner: o.owner, place: o.place, key }, async () => {
      await store().put(at, o.bytes, o.contentType);
      try { return { id: (await record(at)).id }; } catch (e) { if (!key || isRefusal(e)) await store().delete(at).catch(() => undefined); throw e; }
    });
    return r.ok ? { ok: true, id: r.answer.id } : { ok: false, status: 503, message: 'One moment.' };
  } catch (e) { return { ok: false, status: isRefusal(e) ? 422 : 503, message: refusalMessage(e) }; }
}

/** One upload: size cap, the type read from the bytes, a key built here, then the database records it (and its rules). `item`: the check of the device test the photo is for. */
export async function saveUpload(file: File, kind: UploadKind, saleId: string, opts: { staffId?: string; deviceId?: string | null; item?: string | null; headers?: Headers }): Promise<Saved> {
  const rule = kind === 'label' || kind === 'return_label' || kind === 'other' || kind === 'id_front' || kind === 'id_back' ? RULES.document : RULES.photo;
  if (file.size > rule.maxBytes) return { ok: false, status: 422, message: `The file is larger than ${Math.round(rule.maxBytes / 1024 / 1024)} MB.` };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const c = checkUpload(bytes, rule);
  if (!c.ok) return { ok: false, status: 422, message: c.message };
  if (kind === 'id_front' || kind === 'id_back') {   // a photo nobody can read is asked for again at once, with the reason; the next one goes to Finance
    const why = await idPhotoProblem((await import('sharp')).default as unknown as SharpLike, bytes, saleId, kind);
    if (why) return { ok: false, status: 422, message: why };
  }
  return storeFile({ headers: opts.headers, owner: opts.staffId ? ownerOf.staff(opts.staffId) : ownerOf.sale(saleId), place: kind, about: saleId, prefix: PREFIX[kind], ext: c.ext, bytes, contentType: c.contentType },
    (key) => rpc<{ id: string }>('document_add', { p: { kind, sale_id: saleId, device_id: opts.deviceId ?? null, key, content_type: c.contentType, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), staff_id: opts.staffId ?? null, item: opts.item ?? null } }));
}

/** The receipt of an expense, from the website or the app: the same size cap, type from the bytes and server-made key as every other paper. `run` is this person's own door: the database checks the role. */
export async function saveReceipt(file: File, expenseId: string, opts: { staffId: string; headers?: Headers; run: (name: string, p: Record<string, unknown>) => Promise<unknown> }): Promise<Saved> {
  const rule = RULES.document;
  if (file.size > rule.maxBytes) return { ok: false, status: 422, message: `The file is larger than ${Math.round(rule.maxBytes / 1024 / 1024)} MB.` };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const c = checkUpload(bytes, rule);
  if (!c.ok) return { ok: false, status: 422, message: c.message };
  return storeFile({ headers: opts.headers, owner: ownerOf.staff(opts.staffId), place: 'receipt', about: expenseId, prefix: 'receipts', ext: c.ext, bytes, contentType: c.contentType },
    (key) => opts.run('expense_receipt_add', { id: expenseId, key, content_type: c.contentType, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }) as Promise<{ id: string }>);
}

/** The purge job: files past their date (ID images after review, a deleted account's files) leave storage for good. */
export async function purgeFiles(): Promise<number> {
  const due = await rpc<Array<{ id: string; key: string }>>('documents_purge_take', { p_limit: 100 });
  const done: string[] = [];
  for (const d of due) { try { await store().delete(d.key); done.push(d.id); } catch { /* next run */ } }
  if (done.length) await rpc('documents_purged', { p_ids: done });
  return done.length;
}
