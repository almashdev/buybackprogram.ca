'use client';
import { createUploads, formSender, Refused, type Outbox } from '@almash/kit/uploads';
import { bugReportFinisher, bugShotSender } from '@almash/kit/bug-report/queue';
import { endChat } from '@/features/chat/chat-key';

// The photos that go out behind the person (kit uploads, REQ-112), one queue for each sign-in: staff, a seller's account and a
// seller's private sale link never see each other's files. The routes ask again who this is and whose sale it is. Each photo belongs
// to its record as soon as it arrives. The tray that shows a queue is in ./Tray.
export type Side = 'staff' | 'seller' | 'link';
export interface Step { name: string; fields: Record<string, string>; waits: string[] }

/** Files on their way (or refused, until the person takes them away) of the groups that start so. */
export const unsentOf = (b: Outbox, groups: string[]) => b.jobs.filter((j) => j.state !== 'done' && groups.some((g) => j.group.startsWith(g))).length;

const all = new Map<Side, Outbox>();
export function box(side: Side): Outbox {
  const had = all.get(side);
  if (had) return had;
  const made = createUploads({ name: `bb-${side}`, senders: { file: formSender('/api/upload'), shop: formSender('/api/shop-photo'), 'bug-shot': bugShotSender() },
    finishers: { 'bug-report': bugReportFinisher(), step: async (args, _files, { key }) => {
      const s = args as Step;
      // the server checks that the photos are there; until they are, the step stays on the device
      if (unsentOf(made, s.waits)) throw new Error('waiting for the photos');
      const r = await (await import('@/features/portal/actions')).doorStep(s.name, s.fields, key);
      if (!r.ok) throw new Refused(r.message);
    } } });
  // the last photo has arrived: a step that waited for it goes now
  made.onSaved(() => made.wake());
  all.set(side, made);
  return made;
}
/** Sign out: nothing of this person stays on the device. A slow browser store never holds the person up. */
export async function forget(...sides: Side[]): Promise<void> {
  if (sides.includes('seller')) endChat();
  await Promise.race([Promise.all(sides.map((s) => box(s).signOut())), new Promise((r) => setTimeout(r, 1500))]).catch(() => undefined);
}
