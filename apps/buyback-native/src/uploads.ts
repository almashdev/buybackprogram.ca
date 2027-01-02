import { useEffect } from 'react';
import { appSender, createAppUploads } from '@almash/kit/native-app/uploads';
import { bugReportFinisher, sendBugForm } from '@almash/kit/native-app/BugReport';
import { Refused, useUploads, type Finisher } from '@almash/kit/uploads';
import { api, apiBase, apiBuild, onEnded, SITE, staffKey } from './session';

// Photos and files that go out behind the person (kit uploads, REQ-112): one queue for the phone, of no one by name. A seller and a
// staff member can both be signed in on it, so every photo and step says which of them it belongs to (`as`), and it is dropped when
// that sign-in ends. A sale opened by its private link has no sign-in (`link`): the link itself opens the door.
export const ME = 'this-phone';
type Step = { as: 'staff'; path: string; body: unknown; waits: string[] };

const headers = () => ({ 'x-buyback-build': String(apiBuild) });
const getToken = async () => {
  const k = await staffKey();
  // the keychain is closed while the phone is locked: the photo waits
  if (!k) throw new Error('no key yet');
  return k;
};
const staff = (path: string, field?: string) => appSender({ url: apiBase + path, headers, getToken, field });
/** Sends a staff member's bug report, after its pictures. */
export const sendBug = sendBugForm(`${apiBase}/staff/bug-report`, getToken, headers);

/** Files on their way (or refused, until the person takes them away) of the groups that start so. */
export const unsentOf = (waits: string[]): number => uploads.jobs.filter((j) => j.state !== 'done' && waits.some((w) => j.group.startsWith(w))).length;

const step: Finisher = async (args, _files, { key }) => {
  const s = args as Step;
  // the server checks that the photos are there; until they are, the step stays on the phone
  if (unsentOf(s.waits)) throw new Error('waiting for the photos');
  const r = await api.post('staff', s.path, s.body, { 'idempotency-key': key });
  if (r.ok) return;
  if (r.code === 'offline' || r.code === 'rate') throw new Error(r.error);
  throw new Refused(r.error);
};
export const uploads = createAppUploads({ senders: { seller: appSender({ url: `${SITE}/api/upload`, getToken: async () => null }), sale: staff('/staff/sale-file'), shop: staff('/staff/ops/shop-photo'), page: staff('/staff/my-page/photo'), 'bug-shot': staff('/staff/bug-report', 'shot') }, finishers: { step, 'bug-report': bugReportFinisher(sendBug) } });
// the last photo has arrived: a step that waited for it goes now
uploads.onSaved(() => uploads.wake());
// a bug report is always a staff member's
const whose = (x: { args: unknown; kind?: string; sender?: string }) => (x.kind === 'bug-report' || x.sender === 'bug-shot' ? 'staff' : (x.args as Step).as);
onEnded(async (who) => {
  // what waits on the phone is read first: a sign-in can end before any screen has opened the queue
  await uploads.setUser(ME);
  for (const f of uploads.finishes.filter((x) => whose(x) === who)) uploads.discard(f.id);
  for (const j of uploads.jobs.filter((x) => whose(x) === who)) uploads.remove(j.id);
});

const LATER = 'Saves by itself when your photos arrive. You can carry on.';
/** A staff step whose photos are still on their way. Answers what to say, or null when there is nothing to wait for. `label` is a number, never a name. */
export function later(i: { id: string; path: string; body: unknown; waits: string[]; label: string; href: string }): { ok: boolean; text: string } | null {
  if (!unsentOf(i.waits)) return null;
  const { id, label, href, ...rest } = i;
  return uploads.finishWhenSent({ group: `step:${id}`, kind: 'step', args: { as: 'staff', ...rest } satisfies Step, label, href }) ? { ok: true, text: LATER } : { ok: false, text: uploads.words.signIn };
}
/** Read the page again when photos or a step of this record arrived. */
export function useArrived(id: string, reload: () => unknown): void {
  useUploads(uploads);
  useEffect(() => uploads.onSaved((g) => { if (g.includes(id)) void reload(); }), [id, reload]);
}

const PHOTO = { box: uploads, alone: true, maxMb: 12 } as const;
/** What the picker needs for the photos of a sale, of one of its devices or of one check of the device test. */
export const salePhotos = (sale: string, device?: string, item?: string) => ({ ...PHOTO, group: item ? `check:${sale}:${device}:${item}` : `sale:${sale}:${device ?? 'all'}`, sender: 'sale',
  args: { as: 'staff', kind: 'intake_photo', sale_id: sale, ...(device ? { device_id: device } : {}), ...(item ? { item } : {}) }, max: item ? 12 : 40 });
export const labelFile = (sale: string) => ({ ...PHOTO, group: `label:${sale}`, sender: 'sale', args: { as: 'staff', kind: 'label', sale_id: sale }, max: 1 });
/** The receipt of an expense: one photo or PDF. A new one has its own group, so replacing it starts clean. */
export const receiptFile = (expense: string, current?: string) => ({ ...PHOTO, group: `receipt:${expense}:${current ?? 'new'}`, sender: 'sale', args: { as: 'staff', kind: 'receipt', expense_id: expense }, max: 1 });
export const shopPhotos = (item: string) => ({ ...PHOTO, group: `shop:${item}`, sender: 'shop', args: { as: 'staff', item_id: item } });
/** The one photo of a person's own page. */
export const pagePhoto = { ...PHOTO, group: 'page-photo', sender: 'page', args: { as: 'staff' }, max: 1 };
/** The seller's own photos. The app keeps no copy of a photo of an ID. */
export const sellerPhotos = (s: { id: string; token: string }, kind: 'id_front' | 'id_back' | 'device_photo', signedIn: boolean) => ({ ...PHOTO, group: `sale:${s.id}:${kind}`, sender: 'seller',
  args: { as: signedIn ? 'seller' : 'link', kind, token: s.token }, ...(kind !== 'device_photo' ? { keep: false, max: 1, maxMb: 15 } : { max: 20 }) });
