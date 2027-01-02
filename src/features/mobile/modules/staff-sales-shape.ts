// REQ-094: the Sales desk of the native app. Pure code (no server or database import) so it runs under node --test.
// It holds the one table of staff actions the app may run, the checks on what the phone sends, and small shaping helpers.
// The database still decides who may do each action (staff_do checks the role), exactly as on the site.

import { amountText } from '@almash/kit/native-app/typing';
import { staffCalendarUrl, subscribeUrl } from '../../calendar/dropoff.ts';
import { lineDetail, type QuoteLine } from '../../../lib/quote-list.ts';

export type Kind = 'text' | 'long' | 'cents' | 'int' | 'bool' | 'pick' | 'date' | 'datetime';
export interface Opt { value: string; label: string }
/** One input of an action form. `k` is the parameter name the database function reads. */
export interface Field { k: string; label: string; kind: Kind; max?: number; required?: boolean; options?: Opt[]; init?: string | boolean; hint?: string }
/** What a hidden value is: an id, a short code, a whole number or a plain string. */
type Hid = 'uuid' | 'code' | 'int' | 'str';
export interface ActionSpec { label: string; hidden: Record<string, Hid>; fields: Field[]; done: string; confirm?: string; variant?: 'primary' | 'ghost' | 'danger'; /** Runs as admin_do (the database checks the Admin role). */ admin?: true; /** Also takes a price and a "leave out" for each line of a device list (price_1, skip_1, price_2 and so on). */ list?: true; /** The database name when it differs from the key (one action with two ways to type its value). */ as?: string }
/** An action as the app draws it: the spec plus the hidden values already filled in and the name. */
export interface ActionDef extends ActionSpec { name: string; values: Record<string, string> }

const COND: Opt[] = [{ value: 'like-new', label: 'Like new' }, { value: 'good', label: 'Good' }, { value: 'fair', label: 'Fair' }, { value: 'broken', label: 'Broken or cracked' }];
const f = (k: string, label: string, kind: Kind, extra: Partial<Field> = {}): Field => ({ k, label, kind, ...extra });
const A = (label: string, hidden: ActionSpec['hidden'], fields: Field[], done: string, extra: Partial<ActionSpec> = {}): ActionSpec => ({ label, hidden, fields, done, ...extra });

/** Every staff action the Sales desk can run. The names are the database's staff_do names the website's forms use. */
/** The box of one size and condition in a "prices of one model" form (staff_do:prices_model_set reads these keys). */
export const priceKey = (storage: string, condition: string): string => `c_${storage.toLowerCase()}_${condition.replace(/-/g, '_')}`;
const SIZES = ['16GB', '32GB', '64GB', '128GB', '256GB', '512GB', '1TB', '2TB', '4TB', '8TB', '16TB'];
const GRADES = ['like-new', 'good', 'fair', 'broken'];
const WIPE_OPTS = [{ value: '', label: 'Not erased yet' }, { value: 'factory_reset', label: 'Factory reset, and I checked it starts as new' }, { value: 'drive_erased', label: 'Drive erased with an erase tool' }, { value: 'destroyed', label: 'Destroyed (cannot be sold after this)' }];
export const ACTIONS: Record<string, ActionSpec> = {
  greeting_set: A('Save', {}, [f('greeting_name', 'Name to greet you by', 'text', { max: 40 })], 'Saved.'),
  todo_close: A('Done', { id: 'uuid' }, [], 'Saved.'),
  data_check_later: A('Remind me later', { key: 'str', subject_id: 'uuid', answer: 'str' }, [], 'Put off for now.', { as: 'data_check_answer', variant: 'ghost' }),
  data_check_correct: A('It is correct', { key: 'str', subject_id: 'uuid', answer: 'str' }, [f('reason', 'Why it is correct', 'text', { max: 300, required: true })], 'Marked correct.', { as: 'data_check_answer', variant: 'ghost' }),
  data_check_remind: A('Email the seller what to fix', { id: 'uuid', subject: 'str' }, [], 'Reminder sent.', { variant: 'ghost' }),
  todo_snooze: A('Tomorrow', { id: 'uuid', days: 'int' }, [], 'Saved.'),
  todo_add: A('Add', {}, [f('title', 'Title', 'text', { max: 200, required: true }), f('due', 'Due', 'date')], 'Added.'),
  lead_claim: A('Claim this lead', { id: 'uuid' }, [], 'It is yours.', { variant: 'primary' }),
  lead_release: A('Release to the pool', { id: 'uuid' }, [], 'Saved.'),
  lead_hold: A('Hold: I am on a call', { id: 'uuid' }, [], 'Held for you.'),
  lead_phone_ask: A('Ask an Admin to show the number', { id: 'uuid' }, [], 'An Admin has a to-do to show it to you.'),
  bulk_deal_create: A('Start the bulk deal', { lead_id: 'uuid' }, [], 'Started. Open it from the Offer card above.', { variant: 'primary' }),
  offer_create: A('Make the offer', { lead_id: 'uuid' }, [f('model', 'Model', 'pick', { required: true }), f('storage', 'Storage', 'pick', { options: SIZES.map((x) => ({ value: x, label: x })), init: '128GB' }), f('condition', 'Condition', 'pick', { options: COND, init: 'good' }),
    f('carrier_locked', 'Carrier locked', 'bool'),
    f('unit_cents', 'Price for each device in dollars (leave empty to use the quote or the table)', 'cents'), f('box', 'Original box included', 'bool'), f('charger', 'Original charger included', 'bool')], 'Saved as a draft. Send it from the sale page.', { variant: 'primary', list: true }),
  lead_outcome: A('What came of the call', { id: 'uuid', result: 'str', again: 'str', lost_why: 'str' }, [], 'Saved. The next step is set.'),
  // booked calls (0176): an available time from the list, or any other time the two agreed
  call_book: A('Book the call', { id: 'uuid' }, [f('slot', 'An available time', 'pick'), f('at', 'Or another time (Toronto)', 'datetime'), f('note', 'Note (optional)', 'text', { max: 500 })], 'Booked.', { variant: 'primary' }),
  call_link_send: A('Send them the link', { id: 'uuid' }, [], 'Sent.'),
  call_move: A('Move the call', { id: 'uuid' }, [f('slot', 'An available time', 'pick'), f('at', 'Or another time (Toronto)', 'datetime')], 'Moved.'),
  call_cancel: A('Cancel the call', { id: 'uuid' }, [f('reason', 'Reason (optional, for the team)', 'text', { max: 300 })], 'Cancelled.', { variant: 'danger', confirm: 'Cancel this call? The lead gets an email when they gave an address.' }),
  call_outcome: A('Save the result', { id: 'uuid' }, [f('result', 'How did the call go?', 'pick', { required: true, options: [{ value: 'reached', label: 'We talked' }, { value: 'no_answer', label: 'No answer' }] }), f('note', 'Note (optional)', 'text', { max: 1500 })], 'Saved.', { variant: 'primary' }),
  call_hours_add: A('Add hours', {}, [f('staff_id', 'For', 'pick'), f('days', 'Day', 'pick', { init: 'work', options: [['work', 'Monday to Friday'], ['1', 'Monday'], ['2', 'Tuesday'], ['3', 'Wednesday'], ['4', 'Thursday'], ['5', 'Friday'], ['6', 'Saturday'], ['7', 'Sunday']].map(([value, label]) => ({ value: value!, label: label! })) }),
    f('from', 'From (like 10:00)', 'text', { max: 5, required: true, init: '10:00' }), f('to', 'To (like 16:00)', 'text', { max: 5, required: true, init: '16:00' })], 'Added.', { variant: 'primary' }),
  call_hours_remove: A('Remove', { id: 'uuid' }, [], 'Removed.'),
  call_off_add: A('Add days off', {}, [f('staff_id', 'For', 'pick'), f('from_day', 'First day', 'date', { required: true }), f('to_day', 'Last day (empty for one day)', 'date'), f('reason', 'Reason (optional, for the team)', 'text', { max: 120 })], 'Saved.'),
  call_off_remove: A('Remove', { id: 'uuid' }, [], 'Removed.'),
  lead_merge: A('Merge them into one lead', { keep: 'uuid', drop: 'uuid' }, [], 'Merged.', { confirm: 'Merge these two leads? Notes and any sale move to the older one.' }),
  lead_note_add: A('Save', { id: 'uuid' }, [f('kind', 'What was it?', 'pick', { options: [{ value: 'call', label: 'Call' }, { value: 'email', label: 'Email' }, { value: 'text', label: 'Text' }, { value: 'note', label: 'Note only' }], init: 'note' }), f('body', 'Note', 'long', { max: 2000 })], 'Logged.'),
  lead_ask_details: A('Send the question', { id: 'uuid' }, [f('question', 'What do you need to know?', 'long', { max: 1000, required: true })], 'Sent. Their answer lands on this lead.'),
  lead_decline: A('Tell them and close the lead', { id: 'uuid' }, [f('why', 'Why? The seller reads this.', 'long', { max: 500, required: true })], 'Sent. The lead is closed.', { confirm: 'Email the seller that we cannot buy it, and close the lead?' }),
  lead_set_status: A('Update status', { id: 'uuid' }, [f('status', 'Status', 'pick', { options: ['new', 'contacted', 'qualified', 'quoted', 'won', 'lost', 'spam'].map((v) => ({ value: v, label: v })) }), f('reason', 'Reason (needed for lost)', 'text', { max: 300 })], 'Saved.'),
  price_set: A('Set', { model: 'code', storage: 'code', condition: 'code' }, [f('price_cents', 'New price in dollars', 'cents', { required: true }), f('active', 'Buying', 'bool')], 'Set.'),
  prices_model_set: A('Save prices', { model: 'code' }, SIZES.flatMap((s) => GRADES.map((g) => f(priceKey(s, g), `${s}, ${g.replace('-', ' ')}, in dollars`, 'cents'))), 'Saved. They are on the site now.', { variant: 'primary' }),
  prices_reviewed: A('These prices are current', { type: 'code' }, [], 'Confirmed.', { variant: 'primary', confirm: 'Confirm every active price of this device type as current today?' }),
  prices_shift: { ...A('Change the prices', { type: 'code' }, [f('model', 'Which model', 'pick'), f('percent', 'Percent, for example -5 or 3 (30 at most)', 'text', { max: 5, required: true })], 'Changed. Check a few in the list.', { confirm: 'Change every price you chose by this percent? They go live at once, and people who watch a price that goes up get an email.' }), admin: true },
  sale_walk_in: A('Start the sale', {}, [f('name', "Seller's full name", 'text', { max: 120 }), f('email', 'Email address', 'text', { max: 200 }), f('phone', 'Mobile number (optional, with +1)', 'text', { max: 30 }), f('model', 'Model', 'pick', { required: true }),
    f('storage', 'Storage', 'pick', { options: SIZES.map((x) => ({ value: x, label: x })), init: '128GB' }), f('condition', 'Condition', 'pick', { options: COND, init: 'like-new' }), f('carrier_locked', 'Carrier locked', 'bool')], 'Started. Open it from Offers out.'),
  offer_send: A('Send the offer', { id: 'uuid' }, [], 'Sent.', { variant: 'primary' }),
  offer_resend: A('Send the offer link again', { id: 'uuid' }, [], 'Sent. The seller accepts and signs from the email.'),
  offer_withdraw: A('Cancel this sale', { id: 'uuid' }, [f('reason', 'Reason (the seller reads this)', 'text', { max: 300 })], 'Saved.', { variant: 'danger', confirm: 'Cancel this sale? The seller is told.' }),
  sale_message_send: A('Email the seller', { id: 'uuid' }, [f('body', 'Message (sent in the BuyBack email design, saved here)', 'long', { max: 4000, required: true })], 'Sent.'),
  sale_text_send: A('Text the seller', { id: 'uuid' }, [f('body', 'Text (signed with your first name; do not name the business)', 'text', { max: 400, required: true })], 'Queued.'),
  sale_contact_set: A('Save contact details', { id: 'uuid' }, [f('email', 'Email address', 'text', { max: 254 }), f('phone', 'Mobile number', 'text', { max: 30 })], 'Saved.'),
  seller_person_only: A('Only a person writes to this seller', { id: 'uuid', on: 'str' }, [], 'Saved.'),
  email_to_lead: A('This is a customer', { id: 'uuid' }, [], 'It is a lead now. They got our usual reply.'),
  sale_sign_again: A('Ask for a new signature', { id: 'uuid' }, [f('reason', 'What is wrong with the signed copy? The seller reads this.', 'text', { max: 300, required: true })], 'Sent. The sale waits for the new signature.', { confirm: 'Ask the seller to sign the bill of sale again? The payout waits until they do.' }),
  // a wrong step (0185): the last one is undone, or a step gets its right time
  sale_step_undo: A('Undo the step', { id: 'uuid', step: 'str' }, [f('reason', 'What was wrong with it?', 'text', { max: 300, required: true })], 'Undone. Nobody was told.', { variant: 'danger', confirm: 'Undo this step? The sale goes back one step. Nobody is told.' }),
  sale_step_move: A('Correct the time', { id: 'uuid' }, [f('step', 'Step', 'pick', { required: true }), f('at', 'When it really happened (Toronto)', 'datetime', { required: true }), f('reason', 'Why does it change?', 'text', { max: 300, required: true })], 'Corrected. Nobody was told.'),
  sale_note_add: A('Add note', { id: 'uuid' }, [f('body', 'Note', 'long', { max: 2000, required: true })], 'Saved.'),
  intake_receive: A('Receive it now (the device is here)', { id: 'uuid' }, [], 'Received.', { variant: 'primary' }),
  label_set: A('Save and email the label details', { id: 'uuid' }, [f('carrier', 'Carrier', 'text', { max: 60, init: 'Canada Post' }), f('tracking', 'Tracking number of the prepaid label', 'text', { max: 40 })], 'Sent to the seller.'),
  dropoff_set: A('Book the drop-off and email the seller', { id: 'uuid' }, [f('at', 'Drop-off time (Toronto)', 'datetime')], 'Booked.'),
  dropoff_calendar_new: A('Make my address', {}, [], 'Done.'),
  return_ship: A('Record the return and email the seller', { id: 'uuid' }, [f('tracking', 'Return tracking number', 'text', { max: 40 }), f('handed_back', 'Handed back in person (no tracking number)', 'bool')], 'Recorded.'),
  intake_missing: A('Not in the shipment', { device_id: 'uuid', missing: 'str' }, [], 'Saved.'),
  intake_grade: A('Save the grade', { device_id: 'uuid' }, [f('condition', 'Grade against the checklist', 'pick'), f('imei', 'IMEI (dial *#06#), 15 digits', 'text', { max: 20 }), f('serial', 'Serial number (when there is no IMEI)', 'text', { max: 24 }),
    f('lock_state', 'Is it locked?', 'pick', { init: 'none', options: [{ value: 'none', label: 'No lock' }, { value: 'activation_lock', label: 'Activation lock is on (cannot be bought)' }, { value: 'managed', label: 'Managed by a company or school (cannot be bought)' }, { value: 'passcode', label: 'Passcode set, cannot open (cannot be bought)' }] }),
    f('wipe_method', 'How it was erased (goes on the certificate)', 'pick', { options: WIPE_OPTS.slice(0, 3), init: '' }), f('note', 'What you found (the seller reads this)', 'text', { max: 500 })], 'Graded.'),
  intake_wipe: A('Record how it was erased', { device_id: 'uuid' }, [f('wipe_method', 'How it was erased (goes on the certificate)', 'pick', { options: WIPE_OPTS, init: '' })], 'Saved.'),
  imei_check_set: A('Record the IMEI check', { device_id: 'uuid' }, [f('result', 'Result', 'pick', { options: [{ value: 'clear', label: 'Clear: not blacklisted, not financed, no lock' }, { value: 'flagged', label: 'Flagged: hold the payout' }], init: 'clear' }), f('note', 'Where you checked it', 'text', { max: 300 }), f('reason', 'Why the hold can be lifted (kept in the audit log)', 'text', { max: 300 })], 'Recorded.'),
  intake_finish: A('Finish the inspection', { id: 'uuid' }, [f('reason', 'Reason, when the price is lower or the device cannot be bought (the seller reads this)', 'text', { max: 500 }), f('evidence_override', 'Admin only: go ahead without the missing evidence, and why (kept in the audit log)', 'text', { max: 500 }),
    f('final_cents', 'Final offer in dollars (only when a grade has no table price, or to pay more as an Admin)', 'cents')], 'Done. The seller has been told.', { variant: 'primary', confirm: 'Finish the inspection? The seller is emailed the result.' }),
  // The bulk desk on a bulk sale (the website's BulkCard): paste the company's list, fix or remove one line.
  bulk_lines_import: A('Read the list', { id: 'uuid' }, [f('text', 'Model, storage, condition, quantity, IMEI (optional): one line each', 'long', { max: 100000, required: true, hint: 'iPhone 13, 128GB, Good, 30' })], 'Read. Check the flagged lines below.'),
  bulk_line_set: A('Save the line', { id: 'uuid' }, [f('model', 'Model (name or price table code)', 'text', { max: 80 }), f('storage', 'Storage', 'text', { max: 8 }), f('condition', 'Condition', 'pick', { options: COND }), f('quantity', 'Quantity', 'int'),
    f('unit_cents', 'Price each in dollars (only to price by hand; far above the table needs an Admin)', 'cents')], 'Saved.'),
  bulk_line_remove: A('Remove this line', { id: 'uuid', remove: 'str' }, [], 'Removed.', { as: 'bulk_line_set', variant: 'danger', confirm: 'Remove this line from the list?' }),
  // Photo touch-ups of intake and seller photos: asked for by Intake, approved by a person, the original always kept.
  photo_edit_request: A('Touch up', { doc_id: 'uuid' }, [f('kind', 'Touch-up', 'pick', { options: [{ value: 'clean', label: 'Plain background' }, { value: 'light', label: 'Fix the light' }, { value: 'straighten', label: 'Straighten' }], init: 'clean' })], 'Queued. The result shows here for you to approve.'),
  photo_edit_approve: A('Approve', { id: 'uuid', approve: 'str' }, [], 'Approved.', { as: 'photo_edit_decide' }),
  photo_edit_reject: A('Reject', { id: 'uuid', approve: 'str' }, [], 'Rejected.', { as: 'photo_edit_decide' }),
  work_chat_confirm: A('Confirm', { grp: 'code' }, [f('joined', 'I joined the group', 'bool'), f('tag_set', 'I set my member tag', 'bool')], 'Saved.'),
  release_seen_mark: A('Got it', { release: 'code' }, [], 'Saved.'),
  chat_reply: A('Reply', { id: 'uuid' }, [f('body', 'Reply', 'long', { max: 2000, required: true })], 'It is in the chat. A visitor who left also gets it by email, if we have their address.', { variant: 'primary' }),
  chat_close: A('Close the chat', { id: 'uuid' }, [], 'Closed. The visitor gets the transcript when they gave an email.'),
  staff_mode_set: A('Save', {}, [f('mode', 'Working today', 'pick', { options: [{ value: 'office', label: 'At the office' }, { value: 'remote', label: 'Remote' }, { value: 'off', label: 'Off today' }], init: 'office' })], 'Saved.'),
  bug_report_add: A('Send report', { path: 'str' }, [f('body', 'What went wrong, and on which page?', 'long', { max: 4000, required: true })], 'Thanks. An admin will see it under Site health.'),
  bug_report_update: { ...A('Save', { id: 'uuid' }, [f('status', 'Status', 'pick', { options: [{ value: 'new', label: 'new' }, { value: 'triaged', label: 'triaged' }, { value: 'fixed', label: 'fixed' }, { value: 'wont_fix', label: "won't fix" }], init: 'new' }), f('fixed_in', 'Fixed in', 'text', { max: 40 }), f('note', 'Note', 'long', { max: 8000 })], 'Saved.'), admin: true },
  // Admin and second-person actions the website's Finance, Sales and Admin pages offer (REQ-094). The database checks the role on each. They move no money out.
  payout_correct: { ...A('Record a correction', { sale_id: 'uuid' }, [f('amount_cents', 'Amount in dollars (minus for money to recover)', 'cents'), f('note', 'Reason', 'text', { max: 300 })], 'Recorded. A second person approves it.'), admin: true },
  finance_assumption_set: { ...A('Save', { key: 'code' }, [f('value', 'Value', 'text', { max: 40 })], 'Saved.'), admin: true },
  finance_assumption_set_cents: { ...A('Save', { key: 'code' }, [f('value', 'Value in dollars', 'cents')], 'Saved.'), admin: true, as: 'finance_assumption_set' },
  model_save: { ...A('Save model', { type: 'code' }, [f('name', 'Model name', 'text', { max: 80 }), f('brand', 'Brand', 'text', { max: 40 }), f('storages', 'Storage sizes (for example 128GB, 256GB)', 'text', { max: 80 })], 'Saved. Add its prices under Models with no price.'), admin: true },
  lead_phone_unlock: { ...A('Show the phone', { id: 'uuid' }, [f('to', 'Show it to', 'pick', { required: true }), f('reason', 'Reason (optional)', 'text', { max: 300 })], 'Shown.'), admin: true },
  lead_phone_hide: { ...A('Hide it again', { id: 'uuid', to: 'uuid' }, [], 'Hidden.'), admin: true }
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CODE = /^[A-Za-z0-9._-]{1,60}$/;
const obj = (b: unknown): Record<string, unknown> => (b && typeof b === 'object' && !Array.isArray(b) ? (b as Record<string, unknown>) : {});
const str = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

/** An action with its hidden values filled in, for the app to draw. Fields may be replaced (a pick with its own options). */
export function def(name: string, values: Record<string, string> = {}, over: { label?: string; fields?: Field[] } = {}): ActionDef {
  const s = ACTIONS[name]; if (!s) throw new Error(`Unknown action ${name}`);
  return { ...s, ...(over.label ? { label: over.label } : {}), ...(over.fields ? { fields: over.fields } : {}), name, values };
}
/** The private calendar address of the drop-offs (0175), as Today in the app shows it. */
export function calendarVM(d: { token: string | null; last_read_at?: string | null }, origin: string): { url: string | null; add: string | null; read_at: string | null; act: ActionDef } {
  const url = d.token ? staffCalendarUrl(origin, d.token) : null, a = def('dropoff_calendar_new');
  return { url, add: url ? subscribeUrl(url) : null, read_at: d.last_read_at ?? null, act: url ? { ...a, label: 'Make a new address', confirm: 'Make a new address? The old one stops at once.' } : a };
}
export const withOptions = (name: string, k: string, options: Opt[], init?: string): Field[] => ACTIONS[name]!.fields.map((x) => (x.k === k ? { ...x, options, ...(init ? { init } : {}) } : x));

/** Dollars typed by a person to whole cents; null when empty; NaN when it is not a number. */
export function dollarsToCents(v: string): number | null { const t = amountText(v); if (t === '') return null; if (!/^-?\d+(\.\d{1,2})?$/.test(t)) return NaN; return Math.round(Number(t) * 100); }

export type ActResult = { ok: true; name: string; p: Record<string, unknown>; done: string; admin: boolean } | { ok: false; message: string };
/** Check what the phone sent for one action and build the database parameters the same way the website's forms do: text is sent as typed,
 *  dollars become cents, a ticked box is true and an unticked box is left out. */
export function readAct(b: unknown): ActResult {
  const o = obj(b); const name = str(o.name, 40); const spec = ACTIONS[name];
  if (!spec) return { ok: false, message: 'That action is not available.' };
  const hid = obj(o.hidden), vals = obj(o.values); const p: Record<string, unknown> = {};
  for (const [k, kind] of Object.entries(spec.hidden)) {
    const v = str(hid[k], 300);
    if (kind === 'uuid') { if (!UUID.test(v)) return { ok: false, message: 'That item was not found.' }; p[k] = v; }
    else if (kind === 'code') { if (!CODE.test(v)) return { ok: false, message: 'That item was not found.' }; p[k] = v; }
    else if (kind === 'int') { const n = Number(v); if (!Number.isInteger(n) || n < 0 || n > 3650) return { ok: false, message: 'That value is not valid.' }; p[k] = n; }
    else p[k] = v;
  }
  const lines = spec.list ? Object.keys(vals).filter((k) => /^(price|skip)_[1-9][0-9]{0,2}$/.test(k)).map((k) => f(k, `Line ${k.split('_')[1]}`, k.startsWith('price') ? 'cents' : 'bool')) : [];
  for (const fl of [...spec.fields, ...lines]) {
    if (spec.list && !(fl.k in vals)) continue; // the form of a request with a quote or a list asks no model: the database takes it from the request
    const raw = vals[fl.k];
    if (fl.kind === 'bool') { if (raw === true || raw === 'true' || raw === 'on') p[fl.k] = true; continue; }
    const v = str(raw, fl.max ?? 300);
    if (fl.kind === 'cents') {
      const c = dollarsToCents(v);
      if (c === null) { if (fl.required) return { ok: false, message: 'Enter the price in dollars.' }; continue; }
      if (Number.isNaN(c)) return { ok: false, message: 'Enter the price in dollars.' };
      p[fl.k] = c; continue;
    }
    if (fl.kind === 'int') { if (v === '') continue; const n = Number(v); if (!Number.isInteger(n)) return { ok: false, message: `${fl.label} must be a whole number.` }; p[fl.k] = n; continue; }
    if (fl.kind === 'date' && v !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return { ok: false, message: 'Enter the date like 2026-12-31.' };
    if (fl.kind === 'datetime' && v !== '' && !/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}$/.test(v)) return { ok: false, message: 'Enter the time like 2026-12-31 14:30.' };
    if (fl.kind === 'pick' && v !== '' && !/^[\w :+-]{1,40}$/.test(v)) return { ok: false, message: 'Choose one of the choices.' };
    if (fl.required && v === '') return { ok: false, message: `Fill in: ${fl.label}.` };
    p[fl.k] = v;
  }
  return { ok: true, name: spec.as ?? name, p, done: spec.done, admin: spec.admin === true };
}

/** The offer form for a device list: a price and a "leave out" for each line, then the accessories. */
export function offerListFields(lines: QuoteLine[], fields: Field[]): Field[] {
  return [...lines.flatMap((x) => [f(`price_${x.n}`, `${x.n}. ${x.model_name}, ${lineDetail(x)}${x.quantity > 1 ? ` x ${x.quantity}` : ''}: price for each in dollars`, 'cents', { hint: x.unit_price_cents && !x.expired ? `${x.unit_price_cents / 100} (their quote)` : x.unit_price_cents ? 'Empty uses the price table' : 'Needed: no table price' }),
    ...(lines.length > 1 ? [f(`skip_${x.n}`, `Leave line ${x.n} out`, 'bool')] : [])]), ...fields.filter((x) => x.k === 'box' || x.k === 'charger')];
}

/** The portal role list for GET /staff/me. A staff member has one role, which is also their one function. Admin may open every portal. */
export function portalRoles(role: unknown): string[] { return typeof role === 'string' && ['admin', 'sales', 'intake', 'finance'].includes(role) ? [role] : []; }

/** A scope, view or day count the site accepts, else its default. */
export const pickOf = <T extends string>(v: string | null | undefined, allowed: readonly T[], dflt: T): T => (allowed as readonly string[]).includes(v ?? '') ? (v as T) : dflt;
export const LEAD_SCOPES = ['open', 'pool', 'mine', 'closed'] as const;
export const SALE_VIEWS = ['offers', 'coming', 'here', 'done', 'ended'] as const;
export const DAYS = ['7', '30', '90'] as const;
export const BUG_STATUSES = ['open', 'new', 'triaged', 'fixed', 'wont_fix'] as const;
export const BUSINESS_VIEWS = ['open', 'all'] as const;

/** The price-import CSV the website takes (header row model, storage, condition, price); the rows or a plain message. */
export function parsePriceCsv(csv: string): { ok: true; rows: Array<{ model: string; storage: string; condition: string; price: string }> } | { ok: false; message: string } {
  const lines = csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return { ok: false, message: 'Paste the header row and at least one price row.' };
  const head = lines[0]!.toLowerCase().split(',').map((h) => h.trim());
  const ix = ['model', 'storage', 'condition', 'price'].map((h) => head.indexOf(h));
  if (ix.some((i) => i < 0)) return { ok: false, message: 'The first row must name the columns: model, storage, condition, price.' };
  if (lines.length > 2001) return { ok: false, message: 'Import at most 2000 rows at a time.' };
  return { ok: true, rows: lines.slice(1).map((l) => { const c = l.split(',').map((x) => x.trim().replace(/^"|"$/g, '')); return { model: c[ix[0]!] ?? '', storage: c[ix[1]!] ?? '', condition: c[ix[2]!] ?? '', price: (c[ix[3]!] ?? '').replace(/[$\s]/g, '') }; }) };
}

/** Guide HTML (made by the kit's Markdown, which escapes author text) as plain blocks the app draws natively. */
export type GuideBlock = { t: 'h'; text: string } | { t: 'p'; text: string } | { t: 'li'; text: string; n?: number };
const ENT: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
const plain = (h: string) => h.replace(/<(\w+)[^>]*aria-hidden="true"[^>]*>[^<]*<\/\1>/g, '').replace(/<[^>]+>/g, '').replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, (e) => ENT[e] ?? e).replace(/\s+/g, ' ').trim();
export function htmlBlocks(html: string): GuideBlock[] {
  const out: GuideBlock[] = [];
  const re = /<(h[1-6]|p|li|ol|ul|pre|blockquote)\b[^>]*>([\s\S]*?)<\/\1>|<(ol|ul)\b[^>]*>/gi;
  let ordered = false, n = 0;
  for (const m of html.matchAll(re)) {
    const tag = (m[1] ?? m[3] ?? '').toLowerCase();
    if (tag === 'ol' || tag === 'ul') { ordered = tag === 'ol'; n = 0; if (m[1]) { for (const li of (m[2] ?? '').matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)) { const t = plain(li[1] ?? ''); if (t) out.push({ t: 'li', text: t, ...(ordered ? { n: ++n } : {}) }); } } continue; }
    const text = plain(m[2] ?? ''); if (!text) continue;
    if (tag.startsWith('h')) out.push({ t: 'h', text });
    else if (tag === 'li') out.push({ t: 'li', text, ...(ordered ? { n: ++n } : {}) });
    else out.push({ t: 'p', text });
  }
  if (!out.length) { const t = plain(html); if (t) out.push({ t: 'p', text: t }); }
  return out;
}

/** Visitors now grouped by city, busiest first, for app builds made before the street map. */
export function byCity(vs: Array<{ city: string | null; region: string | null; level: 'cold' | 'warm' | 'hot' }>): Array<{ place: string; total: number; hot: number; warm: number }> {
  const m = new Map<string, { place: string; total: number; hot: number; warm: number }>();
  for (const v of vs) {
    const place = [v.city, v.region].filter(Boolean).join(', ') || 'Not known';
    const r = m.get(place) ?? { place, total: 0, hot: 0, warm: 0 };
    r.total++; if (v.level === 'hot') r.hot++; else if (v.level === 'warm') r.warm++; m.set(place, r);
  }
  return [...m.values()].sort((a, b) => b.hot - a.hot || b.total - a.total || a.place.localeCompare(b.place));
}
