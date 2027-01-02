// "What happens now" on a sale: what the seller does, what we do and by when. One set of words for the website (SaleView)
// and the phone app (seller-shape). Dates and times come from the sale and the settings; nothing is promised that is not in
// one of them. Pure (unit tested).
import { exact } from '../../lib/cad.ts';
import { longDate, longWhen, stop } from '../../lib/dates.ts';
export { stop };

export interface StepLink { label: string; to: string }
/** One thing the seller does. `to` is a site path, "#part" for a part of the same page, or a file (/files/...). */
export interface Todo { text: string; link?: StepLink }
export interface Track { carrier: string; number: string; url: string | null }
export interface NextStep { title: string; you: Todo[]; we: string | null; by: string | null; bad?: boolean; track: Track | null; cta: StepLink | null }
export interface ReadyStep { key: string; title: string; lines: Todo[]; done: boolean }
export interface StepSale {
  id?: string; token: string; status: string; kind: string; title: string; route: string | null; offer_cents: number; final_cents: number | null; expired: boolean; expires_at: string | null;
  carrier: string | null; tracking: string | null; dropoff_at: string | null; dropoff_address: string | null; received_at: string | null; return_reason: string | null; return_tracking: string | null; return_days: number;
  signed: unknown; /** Staff asked for a new signature and we wait for it (0179). */ sign_again?: { reason: string } | null; identity: string; identity_reason?: string | null; identity_side?: 'front' | 'back' | null; id_required: boolean; payout: { status: string; amount_cents: number; sent_at: string | null; reference: string | null } | null; payout_time: string;
  devices: Array<{ type?: string | null; missing?: boolean }>;
  answer_by?: string | null; return_due_by?: string | null; label_doc?: { id: string; pdf: boolean } | null; ready_steps?: string[]; certificate?: { code: string } | null;
}
export const ENDED = ['declined', 'expired', 'returned', 'cancelled', 'return_due'];
/** While the device is still with the seller (the database checks it again). */
export const canCancel = (status: string) => ['accepted', 'label_sent', 'dropoff_booked'].includes(status);

/** The carrier's own public tracking page for a parcel, or null when the carrier is not one we know. */
export function trackingUrl(carrier: string | null, number: string | null): string | null {
  const n = encodeURIComponent((number ?? '').replace(/\s/g, '')), c = (carrier ?? '').toLowerCase();
  if (!n) return null;
  if (/canada\s*post|postes/.test(c)) return `https://www.canadapost-postescanada.ca/track-reperage/en#/search?searchFor=${n}`;
  if (/purolator/.test(c)) return `https://www.purolator.com/en/shipping/tracker?pin=${n}`;
  if (/\bups\b/.test(c)) return `https://www.ups.com/track?tracknum=${n}`;
  if (/fed\s*ex/.test(c)) return `https://www.fedex.com/fedextrack/?trknbr=${n}`;
  return null;
}
/** Signed once: a new signature that is asked for does not take the other steps away. */
const onceSigned = (s: StepSale) => !!s.signed || !!s.sign_again;
export const needsId = (s: StepSale) => s.id_required && onceSigned(s) && (s.identity === 'none' || s.identity === 'rejected') && !ENDED.includes(s.status) && !['paid_out', 'closed'].includes(s.status);

/** Which side of the ID to send now: the back only when that is the one thing we asked for. */
export const idSide = (s: Pick<StepSale, 'identity' | 'identity_side'>): 'id_front' | 'id_back' => (s.identity === 'rejected' && s.identity_side === 'back' ? 'id_back' : 'id_front');
/** The words under "Add a photo of your ID", or under the one thing to fix. */
export const idWords = (s: Pick<StepSale, 'identity'>) => (s.identity === 'rejected' ? 'Send the new picture here. We check it and carry on with your payout. There is nothing else to do. The photo is deleted after it is reviewed.'
  : "The law on second-hand goods asks us to confirm who we buy from. Take a photo of the front of your driver's licence, passport or provincial photo card. The name must match the name you signed with. The photo is deleted after it is reviewed. Nothing is paid before this step.");

/** The reason kept on the sale is written for staff; the seller reads it about themselves. */
const whyBack = (r: string | null) => (!r ? null : /^the seller declined the final offer\.?$/i.test(r) ? 'You declined the final offer, so it comes back to you at no cost.' : stop(r));

export function nextStep(s: StepSale, o: { account: boolean }): NextStep {
  if (s.sign_again && !ENDED.includes(s.status)) {
    const n = nextStep({ ...s, signed: s.signed ?? true, sign_again: null }, o), rest = n.you.filter((t) => t.text !== 'Nothing right now.' && !t.link?.to.endsWith('/slip')); // the slip prints the signed name: it opens after the new signature
    return { ...n, title: `Sign the ${s.kind === 'bulk' ? 'bulk sale agreement' : 'bill of sale'} again`, bad: false, we: 'Your earlier copy is kept and marked as replaced. Nothing is paid before you sign. The price and how you are paid stay the same.',
      you: [{ text: `We need a new signature: ${stop(s.sign_again.reason)}`, link: o.account ? { label: 'Go to the form', to: '#sign' } : { label: 'Sign in and sign', to: `/account/sales/${s.id}` } }, ...rest] };
  }
  const bulk = s.kind === 'bulk', it = bulk ? 'your devices' : 'your device', base = `/sale/${s.token}`;
  const out = (title: string, x: Partial<NextStep> = {}): NextStep => ({ title, you: [], we: null, by: null, track: null, cta: null, ...x });
  const id: Todo[] = needsId(s) ? [s.identity === 'rejected' ? { text: `Fix one thing on your ID. ${stop(s.identity_reason || 'Please send it again')}`, link: { label: 'Send the new picture', to: '#your-id' } } : { text: 'Add a photo of your ID. Nothing is paid before we have it.', link: { label: 'Add my ID', to: '#your-id' } }] : [];
  const nothing: Todo[] = id.length ? id : [{ text: 'Nothing right now.' }];
  const slip: StepLink = { label: 'Open the packing slip', to: `${base}/slip` };
  // an offer past its last day reads as expired before the timer marks it
  const gone = out('This offer has passed its last day', { you: [{ text: 'Get a fresh quote in a few seconds, or reply to our email and we will reopen this one.' }], we: 'Prices move, so an offer is held for a set number of days.', cta: { label: 'Get a new quote', to: '/#estimator' } });
  switch (s.status) {
    case 'offered':
      if (!s.expired) return out('Read your offer and sign', { you: [{ text: 'Check the offer below, fill in your details and sign.', link: { label: 'Go to the form', to: '#sign' } }],
        we: bulk ? 'Once you sign, we email you to book the courier pickup.' : 'Once you sign, we email your prepaid label or your drop-off time.', by: s.expires_at ? stop(`Sign by ${longDate(s.expires_at)}`) : null });
      return gone;
    case 'expired': return gone;
    case 'declined': return out('You declined this offer', { you: [{ text: 'Changed your mind? Reply to our email and we will reopen it.' }] });
    case 'cancelled': return out('This sale was cancelled', { you: [{ text: 'Start a new quote any time.' }], cta: { label: 'Get a new quote', to: '/#estimator' } });
    case 'accepted':
      if (!s.signed) return out('Sign the bill of sale', { you: [{ text: 'Fill in your details below and sign.', link: { label: 'Go to the form', to: '#sign' } }], we: bulk ? 'Once you sign, we email you to book the courier pickup.' : 'Once you sign, we email your prepaid label or your drop-off time.' });
      return out(`Get ${it} ready`, { you: [{ text: 'Work through the steps below while you wait for our email.' }, ...id],
        we: s.route === 'dropoff' ? 'We will email you a drop-off time and the address.' : s.route === 'pickup' ? 'We will email you to book the courier pickup from your office. Keep the devices together, each with its charger if you have it.' : 'We are preparing your prepaid label. It arrives by email, usually the same business day.' });
    case 'label_sent': return out('Your prepaid label is ready', {
      you: [{ text: `Get ${it} ready: the steps are below.` }, s.label_doc ? { text: 'Print your prepaid label and tape it to the box.', link: { label: 'Open the label', to: `/files/${s.label_doc.id}` } } : { text: 'Print your prepaid label and tape it to the box. If you do not have it, write to us below and we will send it.' },
        { text: 'Print the packing slip and put it in the box.', link: slip }, { text: `Hand the parcel to ${s.carrier ?? 'the carrier'}.` }, ...id],
      we: `Shipping is on us. We email you when ${bulk ? 'your devices arrive' : 'your device arrives'}.`, track: s.tracking ? { carrier: s.carrier ?? 'the carrier', number: s.tracking, url: trackingUrl(s.carrier, s.tracking) } : null });
    case 'dropoff_booked': return out('Your drop-off is booked', { you: [{ text: `Get ${it} ready: the steps are below.` }, { text: `Bring ${it} and a piece of government photo ID${s.dropoff_address ? ` to ${s.dropoff_address}` : ''}.` }, { text: 'Put the time in your calendar.', link: { label: 'Add to my calendar', to: `/calendar/sale/${s.token}` } }, { text: 'Show the packing slip on your phone.', link: slip }, ...id],
      we: 'We check it in and email you the result of the inspection.', by: s.dropoff_at ? stop(`Come on ${longWhen(s.dropoff_at)}`) : null });
    case 'received': return out(bulk ? 'Your devices are with us' : 'Your device is with us', { you: nothing, we: `${s.received_at ? `${stop(`We received it on ${longWhen(s.received_at)}`)} ` : ''}Inspection is next, usually within one business day. You get an email either way.` });
    case 'final_offer_sent': return out(`Your final offer is ${exact(s.final_cents)}`, { you: [{ text: 'See what we found and the photos, then accept or decline.', link: { label: 'Go to the final offer', to: '#final-offer' } }, ...id],
      we: `Accept, and we pay you ${stop(s.payout_time || 'shortly')} Decline, and we send ${bulk ? 'the devices' : 'the device'} back within ${s.return_days} days at no cost.`, by: s.answer_by ? stop(`Please answer by ${longDate(s.answer_by)}`) : null });
    case 'inspected': case 'final_offer_accepted':
      if (s.payout?.status === 'failed') return out('Your payout could not be sent', { bad: true, you: [{ text: `Check your payout details${o.account ? '' : ' by signing in to your account'}.`, link: { label: o.account ? 'Open my payout details' : 'Sign in', to: '/account/profile' } }], we: 'We send it again once they are right.' });
      return out(`The price is settled: ${exact(s.final_cents)}`, { you: nothing, we: `${s.identity === 'pending' ? 'We are checking your ID first. ' : ''}Your payout goes out ${stop((s.payout_time || 'shortly').replace(s.status === 'inspected' ? / of you accepting the final offer/ : /$^/, ''))}` });
    case 'paid_out': case 'closed': return out(s.payout?.status === 'sent' ? `You have been paid ${exact(s.payout.amount_cents)}` : 'You have been paid', {
      you: [...(s.certificate ? [{ text: 'Keep your data-wipe certificate with your records.', link: { label: 'Download the certificate (PDF)', to: `${base}/certificate` } }] : []), { text: 'Tell other people how it went. It takes a minute.', link: { label: 'Leave a review', to: `${base}/review` } }],
      we: `${s.payout?.sent_at ? `${stop(`The money was sent on ${longWhen(s.payout.sent_at)}`)} Reference ending ${s.payout.reference}. ` : ''}${s.certificate ? '' : `We email your data-wipe certificate once ${bulk ? 'every device is' : 'the device is'} erased.`}`.trim() || null });
    case 'return_due': return out(`We are sending ${it} back`, { you: [{ text: 'Nothing. It costs you nothing.' }], we: whyBack(s.return_reason), by: s.return_due_by ? stop(`It ships by ${longDate(s.return_due_by)}`) : `It ships within ${s.return_days} days.` });
    case 'returned': return out(s.return_tracking ? `${bulk ? 'Your devices are' : 'Your device is'} on the way back` : `${bulk ? 'Your devices were' : 'Your device was'} handed back`, { you: s.return_tracking ? [{ text: 'Watch for the parcel.' }] : [{ text: 'Nothing. This sale is closed.' }], we: whyBack(s.return_reason),
      track: s.return_tracking ? { carrier: 'the carrier', number: s.return_tracking, url: null } : null });
    default: return out('We are preparing your offer', { you: [{ text: 'Nothing right now.' }] });
  }
}

// ---- get the device ready -------------------------------------------------------------------------------------------
type Fam = 'apple' | 'mac' | 'android';
const FAM: Record<string, Fam> = { iphone: 'apple', ipad: 'apple', macbook: 'mac', 'samsung-galaxy': 'android', 'google-pixel': 'android', 'other-android': 'android' };
const G = (slug: string, label: string): StepLink => ({ label, to: `/guides/${slug}` });
const LINES: Record<'back_up' | 'sign_out' | 'erase', Record<Fam, Todo>> = {
  back_up: { apple: { text: 'iPhone and iPad: Settings, your name, iCloud, iCloud Backup, Back Up Now.', link: G('back-up-iphone-before-selling', 'How to back up') }, mac: { text: 'Mac: copy your files, or use Time Machine with an outside drive.' }, android: { text: 'Android: Settings, then search for Backup, and back up to your Google account.' } },
  sign_out: { apple: { text: 'iPhone and iPad: Settings, your name, Sign Out. This also switches off Find My.', link: G('sign-out-of-icloud-and-turn-off-find-my', 'How to sign out and turn off Find My') }, mac: { text: 'Mac: System Settings, your name, Sign Out, and switch off Find My Mac.' }, android: { text: 'Android: Settings, Accounts, remove your Google account.', link: G('reset-android-phone-before-selling', 'How to remove the account and reset') } },
  erase: { apple: { text: 'iPhone and iPad: Settings, General, Transfer or Reset, Erase All Content and Settings.', link: G('factory-reset-iphone-or-ipad', 'How to erase it') }, mac: { text: 'Mac: System Settings, General, Transfer or Reset, Erase All Content and Settings.' }, android: { text: 'Android: Settings, System, Reset, Erase all data.', link: G('reset-android-phone-before-selling', 'How to reset it') } }
};
/** The steps before a device leaves the seller, worded for the kinds of device on the sale. Null once it is with us. */
export function readySteps(s: StepSale): ReadyStep[] | null {
  if (!onceSigned(s) || !['accepted', 'label_sent', 'dropoff_booked'].includes(s.status)) return null;
  const known = [...new Set(s.devices.filter((d) => !d.missing).map((d) => FAM[d.type ?? '']))];
  const fams = known.length && !known.includes(undefined) ? (known as Fam[]) : (['apple', 'mac', 'android'] as Fam[]);
  const on = new Set(s.ready_steps ?? []), step = (key: string, title: string, lines: Todo[]): ReadyStep => ({ key, title, lines, done: on.has(key) });
  return [
    step('back_up', 'Back up anything you want to keep', fams.map((f) => LINES.back_up[f])),
    step('sign_out', 'Sign out of your accounts', fams.map((f) => LINES.sign_out[f])),
    step('erase', s.kind === 'bulk' ? 'Erase each device' : 'Erase it', fams.map((f) => LINES.erase[f])),
    ...(fams.some((f) => f !== 'mac') ? [step('sim', 'Take out the SIM card and any memory card', [])] : []),
    s.status === 'dropoff_booked' || s.route === 'dropoff' ? step('pack', 'Have the packing slip and your photo ID with you', []) : step('pack', 'Pack it with padding, with the packing slip inside', [])
  ];
}

// ---- a sell request before there is an offer --------------------------------------------------------------------------
export function nextForRequest(r: { status: 'received' | 'replied' | 'accepted' | 'closed'; can_accept_now: boolean; quote: { valid_until: string; expired: boolean } | null; list?: { valid_until: string | null; expired?: boolean } | null }, reply: string | null): NextStep {
  const out = (title: string, x: Partial<NextStep> = {}): NextStep => ({ title, you: [], we: null, by: null, track: null, cta: null, ...x });
  const accept: Todo[] = r.can_accept_now ? [{ text: 'Accept your quote now, or wait for our reply.', link: { label: 'Go to my quote', to: '#accept' } }] : [];
  const held = r.quote ?? r.list, by = held?.valid_until && !held.expired ? stop(`Your quote is held until ${longDate(held.valid_until)}`) : null;
  if (r.status === 'received') return out('We have your request', { you: accept.length ? accept : [{ text: 'Nothing right now.' }], we: `A person reads it and replies ${stop(reply || 'soon')}`, by });
  if (r.status === 'replied') return out('We replied to you', { you: [{ text: 'Check your email or phone for our message, and answer it.' }, ...accept], we: 'We send your offer once we have what we need.', by });
  if (r.status === 'accepted') return out('Your offer is accepted', { you: [{ text: 'Nothing right now.' }], we: 'We will be in touch with the next step.' });
  return out('This request is closed', { you: [{ text: 'Start a new quote any time.' }], cta: { label: 'Get a new quote', to: '/#estimator' } });
}
