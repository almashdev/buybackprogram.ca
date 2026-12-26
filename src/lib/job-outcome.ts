// What one run of a scheduled job did, for Admin > Site health: "ok" alone hid a job that had nothing set up and did nothing for weeks.
export interface Outcome { done: number | null; note: string | null; idle: boolean }
export const NOT_SET_UP = 'Not set up yet: the rows wait';
const COUNTS = ['done', 'sent', 'added', 'read', 'synced', 'written', 'seeded', 'checked', 'purged'] as const;

/** A job answers a number, or an object with one of the counts above; `idle` says why it could not work, `note` is for the reader. */
export function outcomeOf(r: unknown): Outcome {
  if (typeof r === 'number') return { done: r, note: null, idle: false };
  if (!r || typeof r !== 'object') return { done: null, note: null, idle: false };
  const o = r as Record<string, unknown>;
  const n = COUNTS.flatMap((k) => (typeof o[k] === 'number' ? [o[k] as number] : []));
  const idle = typeof o.idle === 'string' ? o.idle : null, note = typeof o.note === 'string' ? o.note : null;
  return { done: n.length ? n.reduce((a, b) => a + b, 0) : null, note: idle ?? note, idle: idle !== null };
}
/** One cell of the jobs table: what it did last, in words. */
export const didWords = (j: { done?: number | null; note?: string | null }): string => [j.done == null || (j.done === 0 && j.note) ? '' : j.done === 0 ? 'Nothing to do' : j.done === 1 ? '1 done' : `${j.done} done`, j.note ?? ''].filter(Boolean).join('. ') || 'Finished';
