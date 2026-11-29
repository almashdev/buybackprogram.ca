import 'server-only';
import { statfs, writeFile, rm, mkdir } from 'node:fs/promises';
import { cpus, loadavg } from 'node:os';
import { rpc } from './db';

// The usage job: the server's own figures (disk used on the data volume, load against the cores) go to the database,
// which adds what it counts itself and decides the levels. When the load is past its limit the page store is told to
// serve saved copies (server/entry.mjs reads the flag file beside the store).
export const DEGRADE_FILE = '.degrade';
export async function runUsage(): Promise<{ degrade: boolean }> {
  const dir = process.env.PAGE_CACHE_DIR || '/data/page-cache';
  let disk: number | null = null;
  try { const s = await statfs(process.env.DATA_DIR || '/'); disk = s.blocks ? Math.round((1 - s.bavail / s.blocks) * 1000) / 10 : null; } catch { disk = null; }
  const load = Math.round(((loadavg()[0] ?? 0) / Math.max(cpus().length, 1)) * 1000) / 10;
  const r = await rpc<{ degrade: boolean }>('usage_collect', { p: { disk_pct: disk, load_pct: load } });
  try {
    if (r.degrade) { await mkdir(dir, { recursive: true }); await writeFile(`${dir}/${DEGRADE_FILE}`, String(Date.now())); }
    else await rm(`${dir}/${DEGRADE_FILE}`, { force: true });
  } catch { /* the page store may be off on this machine */ }
  return r;
}
