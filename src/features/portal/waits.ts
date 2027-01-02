// Write to everybody who waits (0181): the words and shapes the site and the phone app share. The database decides who gets it.
export interface Waiting { id: string; name: string | null; email: string; kind: string; since: string; text: string }
export interface NotWritten { id: string; name: string | null; kind: string; since: string; why: string }
export interface WaitsLook { subject: string; version: string; night: boolean; max: number; days: number; count: number; rows: Waiting[]; out: NotWritten[] }
export interface WaitsSent { sent: number; left: number }

export const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;
/** What to say after Send. Somebody can be taken or answered between the preview and the press. */
export const sentWords = (r: WaitsSent) => r.sent === 0 ? 'Nobody was written to: somebody answered them, or wrote to them today, since you opened this page.'
  : `Sent to ${people(r.sent)}.${r.left ? ` ${people(r.left)} got nothing: somebody answered them, or wrote to them today, since you opened this page.` : ''} They still wait for a real answer, so they stay in the inbox.`;
/** What the phone sent, as the database call takes it. */
export function waitsParams(b: unknown): { ids: string[]; version: string } {
  const o = (b && typeof b === 'object' ? b : {}) as Record<string, unknown>;
  return { ids: Array.isArray(o.ids) ? o.ids.filter((x): x is string => typeof x === 'string').slice(0, 500) : [], version: typeof o.version === 'string' ? o.version.slice(0, 64) : '' };
}
