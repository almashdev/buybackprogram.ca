import { shortWhen } from '../../lib/dates.ts';
// A wrong step on a sale: what may be undone or moved by this person, in the same words on the website and in the app. The database decides (0185). Pure.
export interface Step { step: string; name: string; at: string; last: boolean; /** why this person may not change it */ closed: string | null; /** why it cannot be undone */ stays: string | null }
export interface StepFix { at: string; by: string; undo: boolean; name: string; reason: string; was: string | null; now: string | null }
export interface HistoryRow { to: string; at: string; by: string; undone?: string | null }
export const TITLE = 'Set a wrong step right';
export const INTRO = 'Nobody is emailed or texted, and a message about the wrong step that still waits is stopped. When you do the step again, its message goes out again. Your name and the reason are kept.';
/** The steps this person may change now; the last step carries the undo. */
export const open = (steps: Step[] | undefined): Step[] => (steps ?? []).filter((s) => !s.closed);
export const lastStep = (steps: Step[] | undefined): Step | null => open(steps).find((s) => s.last) ?? null;
/** What to tell a person who sees the steps and can change none of them. */
export const shut = (steps: Step[] | undefined): string | null => (steps?.length && !open(steps).length ? steps[0]!.closed : null);
export const fixLine = (f: StepFix): string => `${shortWhen(f.at)}: ${f.by} ${f.undo ? `undid "${f.name}"` : `changed the time of "${f.name}" from ${shortWhen(f.was)} to ${shortWhen(f.now)}`}. Why: ${f.reason}`;
export const historyLine = (h: HistoryRow, status: Record<string, string>): string => `${shortWhen(h.at)}: ${h.undone ? `${status[h.undone] ?? h.undone} undone, back to ${(status[h.to] ?? h.to).toLowerCase()}` : status[h.to] ?? h.to} (${h.by})`;
/** A time as the form's date and time field takes it, in Toronto. */
export const fieldTime = (iso: string): string => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso)).map((x) => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`; };
