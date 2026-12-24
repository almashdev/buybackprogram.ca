// Seller pages for the native app: the data of each site page, shaped into the words the site shows. Pure (unit tested).
import { lineDetail, priceRows, type QuoteList } from '../../../lib/quote-list.ts';
import { STATUS, cap, dollars, longDate, longWhen } from './seller-core.ts';

export interface Method { id: string; label: string; detail_label: string | null }
export interface Cta { label: string; to: string }

// ---------------------------------------------------------------- the account home (src/app/account/page.tsx)
interface HomeIn { data_checks?: Array<{ key: string; severity: string; message: string; fix: string }>; name: string | null; email: string; identity: string; paid_cents: number; payout_method: string | null;
  sales: Array<{ id: string; code: string; title: string; status: string; offer_cents: number; final_cents: number | null; created_at: string }>; requests: Array<{ token: string; created_at: string; device: string | null }> }
export interface HomeVM { title: string; terms_due: boolean; unread_note: string | null; waiting_note: string | null; id_note: string | null;
  sales: Array<{ id: string; title: string; amount: string; status: string; meta: string }>; requests: Array<{ token: string; text: string }>; codes: string[]; paid_line: string; watches: Array<{ id: string; device: string; text: string; to: string }>;
  /** REQ-029: what to fix on the account or a sale under way (the site's data check pop-up). */ checks: Array<{ key: string; blocking: boolean; text: string }> }
export function shapeHome(h: HomeIn, o: { first_name: string; terms_due: boolean; unread: number; codes: Array<{ code: string; cents: number; min_sale_cents: number; expires_at: string }>; watches: Array<{ id: string; device: string; model: string; storage: string; condition: string; ends_at: string; price_cents: number | null }> }): HomeVM {
  const waiting = h.sales.filter((s) => ['offered', 'final_offer_sent'].includes(s.status));
  return {
    title: `${o.first_name === 'there' ? 'Your' : `${o.first_name}, your`} account`,
    terms_due: o.terms_due,
    unread_note: o.unread ? (o.unread === 1 ? 'You have one new update' : `You have ${o.unread} new updates`) : null,
    waiting_note: waiting.length ? `${waiting.length === 1 ? 'One sale is' : `${waiting.length} sales are`} waiting for your answer.` : null,
    id_note: h.identity === 'none' && h.sales.some((s) => !['declined', 'expired', 'cancelled', 'returned', 'offered'].includes(s.status)) ? 'Your ID has not been checked yet. Open your sale to add a photo of it. Nothing is paid before that.' : null,
    sales: h.sales.map((s) => ({ id: s.id, title: s.title, amount: dollars(s.final_cents ?? s.offer_cents), status: STATUS[s.status] ?? s.status, meta: `${s.code}, ${longDate(s.created_at)}` })),
    requests: h.requests.map((r) => ({ token: r.token, text: `${r.device ?? 'Your request'}, sent ${longDate(r.created_at)}` })),
    codes: o.codes.map((c) => `${c.code}: ${dollars(c.cents)} extra on your next sale${c.min_sale_cents ? ` of ${dollars(c.min_sale_cents)} or more` : ''}, good until ${longDate(c.expires_at)}. It is added to your offer by itself.`),
    watches: o.watches.map((w) => ({ id: w.id, device: w.device, text: `${w.price_cents ? `We pay ${dollars(w.price_cents)} now. ` : ''}We tell you when it goes up, until ${longDate(w.ends_at)}.`, to: `/worth/${w.model}/${w.storage.toLowerCase()}/${w.condition}` })),
    checks: (h.data_checks ?? []).map((i) => ({ key: i.key, blocking: i.severity === 'blocking', text: `${i.severity === 'blocking' ? 'Must fix: ' : ''}${i.message} ${i.fix}`.trim() })),
    paid_line: `Paid to you so far: ${dollars(h.paid_cents)}. Signed in as ${h.email}.`
  };
}

// ---------------------------------------------------------------- updates, rewards
interface NoticesIn { unread: number; rows: Array<{ id: string; title: string; body: string; link: string | null; urgent: boolean; at: string; read: boolean }> }
export function shapeUpdates(n: NoticesIn) {
  return { intro: 'Everything we have sent you about your sales, newest first. We email every update, and text you as well when something needs your answer soon.', empty: 'No updates yet. When we send you an offer or news about a sale, it shows here too.',
    rows: n.rows.map((r) => ({ id: r.id, title: r.title, body: r.body, when: longDate(r.at), fresh: !r.read, urgent: r.urgent && !r.read,
      link: r.link && r.link.startsWith('/') ? { label: r.link === '/account' ? 'Open your account' : r.link === '/account/profile' ? 'Open payout details' : r.link.startsWith('/worth/') ? 'See the price' : 'Open the sale', to: r.link } : null })) };
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MONTH_LIST = MONTHS.map((m, i) => ({ value: String(i + 1).padStart(2, '0'), label: m }));
interface RewardsIn { tier: string; label: string; devices: number; birth_md: string | null; perk: string; next: { label: string; devices: number } | null; tiers: Array<{ label: string; min_devices: number; perk: string }>; codes: Array<{ code: string; cents: number; expires_at: string; used: boolean; kind: string }> }
export function shapeRewards(r: RewardsIn) {
  return { lead: 'The more devices you sell us in two years, the higher your tier. Platinum and Diamond sellers get a bonus on their birthday and in the holiday season.',
    tier: r.label, summary: `${r.devices} ${r.devices === 1 ? 'device' : 'devices'} sold to us in the last two years. ${r.perk}`,
    next: r.next ? `${Math.max(r.next.devices - r.devices, 0)} more to reach ${r.next.label}.` : null,
    tiers: r.tiers.map((t) => ({ label: t.label, text: `from ${t.min_devices} devices. ${t.perk}` })),
    codes: r.codes.map((c) => `${c.code}: ${dollars(c.cents)} ${c.kind} bonus, ${c.used ? 'used' : `good until ${longDate(c.expires_at)}`}`),
    no_codes: 'None yet. A code is added to your next sale by itself when you use the same email address.',
    birthday: r.birth_md ? `Birthday saved: ${MONTHS[Number(r.birth_md.slice(0, 2)) - 1]} ${Number(r.birth_md.slice(3))}.` : null, months: MONTH_LIST };
}

// ---------------------------------------------------------------- profile
interface ProfileIn { email: string; phone: string | null; payout_method: string | null; payout_detail: string | null; methods: Method[]; bank: { last4: string; verified: boolean } | null }
export function shapeProfile(h: ProfileIn, o: { has_password: boolean }) {
  return {
    email: h.email, phone: h.phone ?? '', payout_method: h.payout_method ?? h.methods[0]?.id ?? '', payout_detail: h.payout_method === 'cheque' ? '' : h.payout_detail ?? '',
    methods: h.methods.map((m) => ({ id: m.id, label: cap(m.label), detail_label: m.detail_label })),
    show_bank: h.methods.some((m) => m.id === 'bank') || !!h.bank,
    bank_line: h.bank ? `On file: account ending ${h.bank.last4}. ${h.bank.verified ? 'Confirmed.' : 'We will call you to confirm it before we pay to it.'}` : null, has_bank: !!h.bank,
    has_password: o.has_password
  };
}

// ---------------------------------------------------------------- the sale page (src/features/seller/SaleView.tsx)
export interface DeviceRow { n: number; model_name: string; storage: string | null; quoted: string; graded: string | null; unit_cents: number; final_unit_cents: number | null; note: string | null; lock_state: string; missing?: boolean; wiped?: boolean }
interface TestRow { key: string; section: string; label: string; outcome: string; grade: string | null; reason: string | null; doc_ids: string[]; found: string | null }
interface TestGrade { overall: string | null; counts: { pass: number; fail: number; skipped: number; not_possible: number }; differences?: Array<{ key: string; label: string; here: string }> }
export interface DeviceTests { n: number; model_name: string; can_start: boolean; accessory_cut_cents: number; self: { status: string; token: string | null; finished_at: string | null; grade: TestGrade; results: TestRow[] } | null; staff: { finished_at: string | null; grade: TestGrade; results: TestRow[] } | null }
export interface SaleIn {
  id: string; code: string; token: string; status: string; kind: string; title: string; quantity: number; offer_cents: number; bonus_cents: number; final_cents: number | null; route: string | null;
  offered_at: string | null; expires_at: string | null; expired: boolean; accepted_at: string | null; carrier: string | null; tracking: string | null; dropoff_at: string | null; dropoff_address: string | null;
  received_at: string | null; final_offer_reason: string | null; return_reason: string | null; return_tracking: string | null;
  first_name: string; email: string | null; signed: { at: string; name: string; sha256: string } | null; identity: 'none' | 'pending' | 'approved' | 'rejected'; identity_reason: string | null; id_required: boolean;
  payout: { status: string; amount_cents: number; method: string | null; sent_at: string | null; reference: string | null } | null; methods: Method[]; payout_time: string; return_days: number; bill_text: string | null;
  devices: DeviceRow[]; company?: string | null; signer_title?: string | null; tests?: DeviceTests[]; price_change_text?: string | null; price_change_signed?: { at: string; name: string; sha256: string } | null;
  photos: Array<{ id: string; kind: string }>; messages: Array<{ id: string; sender: 'staff' | 'seller'; body: string; at: string; staff: string }>;
}
export interface TipIn { allowed: boolean; payout_cents: number | null; tipped_cents: number | null; max_cents: number; options: Array<{ pct: number; cents: number }> }
const STEPS = [['offered', 'Offer'], ['accepted', 'Accepted'], ['shipping', 'On its way'], ['received', 'Received'], ['inspected', 'Inspected'], ['paid_out', 'Paid']] as const;
const AT: Record<string, number> = { requested: 0, offered: 0, accepted: 1, label_sent: 2, dropoff_booked: 2, received: 3, inspected: 4, final_offer_sent: 4, final_offer_accepted: 4, paid_out: 5, closed: 5 };
const GRADE: Record<string, string> = { A: 'Like new', B: 'Good', C: 'Fair', D: 'Broken', P: 'For parts' };
const WORD: Record<string, [string, 'ok' | 'bad' | 'quiet' | 'ink']> = { pass: ['Passed', 'ok'], na: ['Not on this phone', 'quiet'], fail: ['Failed', 'bad'], skipped: ['Skipped', 'ink'], unsupported: ['Could not run in the browser', 'quiet'], review: ['To be read by our team', 'quiet'] };
const TITLE: Record<string, string> = { offered: 'your offer is ready', accepted: 'thank you, your offer is accepted', final_offer_sent: 'your final offer is ready', paid_out: 'you have been paid', closed: 'you have been paid' };
/** "30 x iPhone 13 128GB (Good); 10 x ..." */
export const grouped = (ds: DeviceRow[]) => Object.entries(ds.reduce<Record<string, number>>((a, d) => { const k = `${d.model_name}${d.storage ? ` ${d.storage}` : ''} (${d.quoted})`; a[k] = (a[k] ?? 0) + 1; return a; }, {}))
  .sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} x ${k}`).join('; ');

export interface ResultVM { label: string; word: string; tone: 'ok' | 'bad' | 'quiet' | 'ink'; reason: string | null; photos: string[] }
const resultRow = (r: TestRow): ResultVM => { const [word, tone] = WORD[r.outcome] ?? [r.outcome, 'ink' as const]; return { label: r.label, word: r.found && r.outcome !== 'skipped' ? r.found : word, tone, reason: r.reason, photos: r.doc_ids }; };
const resultSet = (rows: TestRow[]) => ({ loud: rows.filter((r) => r.outcome === 'fail' || r.outcome === 'skipped').map(resultRow), sections: [...new Set(rows.map((r) => r.section))].map((s) => ({ section: s, rows: rows.filter((r) => r.section === s).map(resultRow) })), count: rows.length });
export interface TestVM { n: number; heading: string; intro: string | null; differs: string | null; accessory: string | null; results: ReturnType<typeof resultSet> | null;
  open: null | { token: string; to: string; qr: string[]; text: string; progress: string | null }; start: null | { n: number; label: string; quiet: boolean; text: string | null } }

/** The self-test link as a QR matrix (rows of "1" and "0") is made by the handler with the site's own QR code. */
export function shapeTests(tests: DeviceTests[], o: { readOnly: boolean; qr: (url: string) => string[]; origin: string }): TestVM[] {
  const out: TestVM[] = [];
  for (const t of tests) {
    if (!t.self && !t.staff && (!t.can_start || o.readOnly)) continue;
    const multi = tests.length > 1 ? `: ${t.n}. ${t.model_name}` : '';
    const vm: TestVM = { n: t.n, heading: `${t.staff ? 'What our tests found' : 'Test your phone'}${multi}`, intro: null, differs: null, accessory: null, results: null, open: null, start: null };
    if (t.staff) {
      vm.intro = `We tested your ${t.model_name} on ${longWhen(t.staff.finished_at)}. Grade found: ${GRADE[t.staff.grade.overall ?? 'A']}. Each result is below, with the photo where one was taken.`;
      if (t.staff.grade.differences?.length) vm.differs = `Different from your own test: ${t.staff.grade.differences.map((d) => `${d.label} (we found it ${d.here === 'pass' ? 'works' : 'does not work'}, tested twice)`).join('; ')}.`;
      if (t.accessory_cut_cents) vm.accessory = 'Accessories promised in the offer were not in the box.';
      vm.results = resultSet(t.staff.results);
    } else if (t.self?.status === 'done') {
      vm.intro = `Your own test, ${longWhen(t.self.finished_at)}: ${t.self.grade.counts.pass} passed, ${t.self.grade.counts.fail} failed, ${t.self.grade.counts.skipped} skipped. We run the same tests when the phone arrives; a test that fails there can change the offer.`;
      vm.results = resultSet(t.self.results);
    } else if (t.self?.status === 'open' && t.self.token) {
      vm.open = { token: t.self.token, to: `/test/${t.self.token}`, qr: o.qr(`${o.origin}/test/${t.self.token}`),
        text: 'Scan this code with the phone you are selling. The test opens on that phone and takes about eight minutes. Reading this on that phone? Open the test here.',
        progress: t.self.results.length ? `${t.self.results.length} tests answered so far. The results show on this page when you send them.` : 'The results show on this page when you send them.' };
    }
    if (!t.staff && t.can_start && !o.readOnly && t.self?.status !== 'open') {
      vm.start = { n: t.n, label: t.self ? 'Test the phone again' : 'Get the test code', quiet: !!t.self, text: t.self ? null : `Test the screen, sound, cameras, sensors, charging and battery of your ${t.model_name} in about eight minutes. A phone that passes here rarely gets a lower offer at inspection.` };
    }
    out.push(vm);
  }
  return out;
}

/** One device (or several equal ones) with its price in words: "$305 each", "$260 each (was $305)". */
export type PriceLine = { name: string; detail: string; amount: string };
const listOf = (s: SaleIn, final: boolean): PriceLine[] => (s.kind === 'bulk' || (s.devices ?? []).length < 2 ? [] : priceRows(s.devices, final).map((r) => ({ name: r.name, detail: r.detail, amount: `${dollars(r.cents)}${r.each ? ' each' : ''}${r.was_cents !== null ? ` (was ${dollars(r.was_cents)})` : ''}` })));
export interface SaleVM {
  id: string; code: string; token: string; status: string; heading: string; intro: string; steps: Array<{ label: string; on: boolean; now: boolean }> | null;
  banners: Array<{ title: string; text: string; cta?: Cta }>;
  accept: null | { amount: string; detail: string; rows: PriceLine[]; note: string; heading: string; bulk: boolean; company: string | null; methods: Method[]; route: string | null; dropoff: boolean; email: string | null; bill_title: string; bill_text: string; declares: string[]; can_decline: boolean; button: string };
  final: null | { heading: string; intro: string; found: string; lines: string[]; rows: PriceLine[]; price: string; price_change_title: string; price_change_text: string | null; declare: string; return_note: string; can_act: boolean; inspection_photos: string[]; tests_note: string | null; sign_button: string };
  next: null | { heading: string; lines: Array<{ text: string; bad?: boolean; link?: Cta }>; tip: null | { thanks: string } | { intro: string; options: Array<{ label: string; cents: number }>; max: string; max_cents: number } };
  price_signed: string | null; tests: TestVM[];
  id_card: null | { heading: string; reason: string | null; text: string }; id_wait: string | null;
  prep: null | { heading: string; items: string[]; note: string; photo_text: string; photos_saved: number };
  returning: null | { heading: string; text: string };
  messages: null | { empty: string | null; list: Array<{ id: string; mine: boolean; who: string; body: string }>; can_send: boolean };
  can_upload: boolean;
}
const BILL = (bulk: boolean) => (bulk ? 'Read the bulk sale agreement' : 'Read the bill of sale');

/** One sale as its seller sees it, from the same data and with the same words as the site's SaleView. */
export function shapeSale(s: SaleIn, o: { dropoff: boolean; tip: TipIn | null; account: boolean; qr: (url: string) => string[]; origin: string; readOnly?: boolean }): SaleVM {
  const ro = !!o.readOnly, base = `/sale/${s.token}`;
  const ended = ['declined', 'expired', 'returned', 'cancelled', 'return_due'].includes(s.status);
  const step = AT[s.status] ?? 0, bulk = s.kind === 'bulk';
  const canSign = !ro && !s.signed && !s.expired && ['offered', 'accepted'].includes(s.status);
  const needId = s.id_required && !!s.signed && (s.identity === 'none' || s.identity === 'rejected') && !ended && s.status !== 'paid_out' && s.status !== 'closed';
  const banners: SaleVM['banners'] = [];
  if ((s.status === 'offered' && s.expired) || s.status === 'expired') banners.push({ title: 'This offer has passed its last day', text: 'Prices move, so an offer is held for a set number of days. Get a fresh quote in a few seconds, or reply to our email and we will reopen this one.', cta: { label: 'Get a new quote', to: '/#estimator' } });
  if (s.status === 'declined') banners.push({ title: 'You declined this offer', text: 'Changed your mind? Reply to our email and we will reopen it.' });
  if (s.status === 'cancelled') banners.push({ title: 'This sale was cancelled', text: 'Start a new quote any time.' });
  const devices = s.devices ?? [];
  const accept: SaleVM['accept'] = canSign ? {
    amount: dollars(s.offer_cents),
    detail: `${bulk ? `${devices.length} devices: ${grouped(devices)}` : devices.length > 1 ? `For your ${devices.length} devices, each at its own price` : devices.map((d) => [d.model_name, d.storage, d.quoted].filter(Boolean).join(', ')).join('; ')}.${s.bonus_cents ? ` Includes ${dollars(s.bonus_cents)} for the accessories.` : ''}${s.expires_at && s.status === 'offered' ? ` Held until ${longDate(s.expires_at)}.` : ''}`,
    rows: listOf(s, false),
    note: `The offer is based on the condition you described. We confirm it when we inspect ${devices.length > 1 ? 'each device' : 'the device'}. If the condition differs you get a revised offer, which you can accept, or decline and have ${devices.length > 1 ? 'the devices' : 'the device'} sent back free.`,
    heading: s.status === 'accepted' ? 'Sign the bill of sale' : 'Accept and sign', bulk, company: s.company ?? null, methods: s.methods.map((m) => ({ ...m, label: cap(m.label) })), route: s.route, dropoff: o.dropoff, email: s.email,
    bill_title: BILL(bulk), bill_text: s.bill_text ?? '', can_decline: s.status === 'offered', button: `Accept ${dollars(s.offer_cents)} and sign`,
    declares: [
      bulk ? 'The company owns these devices, or has the right to sell them, and none is under a loan, lease or financing plan. I have the authority to sell them for the company.' : 'I own this device, or have the right to sell it, and nobody else has a claim on it (no loan, lease or payment plan).',
      bulk ? 'None is reported lost or stolen.' : 'It is not reported lost or stolen.',
      bulk ? 'Each device will be removed from every account and from company device management, with activation lock off and erased, before it is collected.' : 'I have signed out of my accounts, switched off any activation lock and erased it, or I will before I send it.',
      bulk ? 'The device list is true, and I accept the bulk sale agreement above for the company.' : 'What I told you about the device is true, and I accept the bill of sale above.']
  } : null;
  const finalLines = s.status === 'final_offer_sent' && devices.some((d) => d.graded || d.missing)
    ? devices.filter((d) => !bulk || d.missing || (d.final_unit_cents ?? d.unit_cents) < d.unit_cents).map((d) => `${bulk ? `${d.n}. ` : ''}${d.model_name}: ${d.missing ? 'not in the shipment' : `described as ${d.quoted}, graded ${d.graded ?? d.quoted}${d.note ? ` (${d.note})` : ''}`}`) : [];
  const final: SaleVM['final'] = s.status === 'final_offer_sent' ? {
    heading: `Your final offer: ${dollars(s.final_cents)}`, intro: `${devices.length > 1 ? 'We inspected each device, and the condition differs' : 'We inspected your device and its condition differs'} from what was described. The first offer was ${dollars(s.offer_cents)}.`,
    found: `What we found: ${s.final_offer_reason ?? ''}`, lines: finalLines, rows: listOf(s, true), price: dollars(s.final_cents), price_change_title: 'What you are signing', price_change_text: s.price_change_text ?? null,
    declare: 'I have seen the test results and photos, and I accept the price changes listed above.', return_note: `If you decline, we send the device back to you within ${s.return_days} days at no cost.`, can_act: !ro,
    inspection_photos: s.photos.filter((p) => p.kind === 'intake_photo').map((p) => p.id), tests_note: s.tests?.some((t) => t.staff) ? 'Every test result and photo behind this price is under "What our tests found" below.' : null,
    sign_button: `Sign and accept ${dollars(s.final_cents)}`
  } : null;
  let next: SaleVM['next'] = null;
  if (s.signed && !ended) {
    const lines: NonNullable<SaleVM['next']>['lines'] = [];
    const L = (text: string, extra: { bad?: boolean; link?: Cta } = {}) => lines.push({ text, ...extra });
    if (s.status === 'accepted') L(s.route === 'dropoff' ? 'We will email you a drop-off time and the address.' : s.route === 'pickup' ? 'We will email you to book the courier pickup from your office. Keep the devices together, each with its charger if you have it.' : 'We are preparing your prepaid label. It arrives by email, usually the same business day.');
    if (s.status === 'label_sent') L(`Your prepaid label is ready. Carrier: ${s.carrier}. Tracking number: ${s.tracking}. Print the packing slip, put it in the box and hand the parcel to the carrier.`, { link: { label: 'Open the packing slip', to: `${base}/slip` } });
    if (s.status === 'dropoff_booked') L(`Drop-off booked for ${longWhen(s.dropoff_at)}. ${s.dropoff_address ? `Address: ${s.dropoff_address}. ` : ''}Bring the device and a piece of government photo ID. Show the packing slip on your phone.`, { link: { label: 'Open the packing slip', to: `${base}/slip` } });
    if (step >= 3 && s.received_at) L(`Received on ${longWhen(s.received_at)}.`);
    if (s.status === 'received') L('Inspection is next, usually within one business day. You get an email either way.');
    if (s.status === 'inspected' || s.status === 'final_offer_accepted') L(`The price is settled: ${dollars(s.final_cents)}. Your payout goes out ${s.payout_time || 'shortly'}.`);
    if (s.payout?.status === 'sent') L(`${dollars(s.payout.amount_cents)} was sent on ${longWhen(s.payout.sent_at)}. Reference ending ${s.payout.reference}.`);
    if (s.payout?.status === 'sent' && !ro) L('How did it go? It takes a minute.', { link: { label: 'Leave a review', to: `${base}/review` } });
    if (s.payout?.status === 'failed') L(`The payout could not be sent. Check your payout details ${o.account ? 'in your profile' : 'by signing in to your account'}, then we send it again.`, { bad: true, ...(o.account ? { link: { label: 'Open your profile', to: '/account/profile' } } : {}) });
    L(`Signed by ${s.signed.name}${s.signer_title ? `, ${s.signer_title}` : ''} on ${longWhen(s.signed.at)}. Record ${s.signed.sha256.slice(0, 12)}.`);
    let tip: NonNullable<SaleVM['next']>['tip'] = null;
    const t = o.tip;
    if (!ro && s.payout && ['due', 'ready'].includes(s.payout.status) && t) {
      if (t.tipped_cents) tip = { thanks: `You left a ${dollars(t.tipped_cents)} tip for the team. Thank you.` };
      else if (t.allowed && t.payout_cents) tip = { intro: `It comes out of your ${dollars(t.payout_cents)} payout and goes to the people who handled your sale. No tip is expected.`, options: t.options.filter((x) => x.cents >= 100 && x.cents <= t.max_cents).map((x) => ({ label: `${x.pct}% (${dollars(x.cents)})`, cents: x.cents })), max: `Or an amount in dollars, up to ${dollars(t.max_cents)}`, max_cents: t.max_cents };
    }
    next = { heading: step >= 5 ? 'Paid' : step >= 3 ? (devices.length > 1 ? 'We have your devices' : 'We have your device') : 'What happens next', lines, tip };
  }
  const photosSaved = s.photos.filter((p) => p.kind === 'device_photo').length;
  return {
    id: s.id, code: s.code, token: s.token, status: s.status, heading: `${s.first_name === 'there' ? 'Hello' : s.first_name}, ${TITLE[s.status] ?? 'here is your sale'}`, intro: `Sale ${s.code}. ${s.title}.`,
    steps: ended ? null : STEPS.map(([, label], i) => ({ label, on: i <= step, now: i === step })),
    banners, accept, final, next,
    price_signed: s.price_change_signed ? `You signed for the final offer of ${dollars(s.final_cents)} as ${s.price_change_signed.name} on ${longWhen(s.price_change_signed.at)}. Record ${s.price_change_signed.sha256.slice(0, 12)}.` : null,
    tests: s.tests?.length && !ended ? shapeTests(s.tests, { readOnly: ro, qr: o.qr, origin: o.origin }) : [],
    id_card: needId && !ro ? { heading: s.identity === 'rejected' ? 'We need a clearer photo of your ID' : 'Add a photo of your ID', reason: s.identity === 'rejected' ? s.identity_reason : null,
      text: "The law on second-hand goods asks us to confirm who we buy from. Take a photo of the front of your driver's licence, passport or provincial photo card. The name must match the name you signed with. The photo is deleted after it is reviewed. Nothing is paid before this step." } : null,
    id_wait: s.signed && s.identity === 'pending' && !ended ? 'Your ID is with us for review. This usually takes less than one business day.' : null,
    prep: s.signed && step < 3 && !ended ? { heading: 'Before you send it', items: [
      'Back up anything you want to keep.', 'Sign out. iPhone, iPad and Mac: Settings, your name, Sign Out, and switch off Find My. Android: Settings, Accounts, remove your Google account.',
      'Erase it. iPhone and iPad: Settings, General, Transfer or Reset, Erase All Content and Settings. Android: Settings, System, Reset, Erase all data.', 'Take out the SIM card and any memory card.', 'Pack it well with padding, with the packing slip inside.'],
      note: 'A device with an activation lock still on cannot be bought, and would be sent back.', photo_text: 'Optional: photos of the device as you send it. They help if a parcel is damaged on the way.', photos_saved: photosSaved } : null,
    returning: s.status === 'return_due' || s.status === 'returned' ? { heading: s.status === 'returned' ? 'Your device is on its way back' : 'We are sending your device back',
      text: `${s.return_reason}.${s.status === 'returned' ? (s.return_tracking ? ` Tracking number: ${s.return_tracking}.` : ' It was handed back in person.') : ` It ships within ${s.return_days} days at no cost to you.`}` } : null,
    messages: s.offered_at ? { empty: s.messages.length ? null : 'Questions about this sale? Write to us here.', list: s.messages.map((m) => ({ id: m.id, mine: m.sender === 'seller', who: `${m.sender === 'seller' ? 'You' : m.staff}, ${longWhen(m.at)}`, body: m.body })), can_send: !ro } : null,
    can_upload: !ro
  };
}

// ---------------------------------------------------------------- the packing slip: Code 39 bars as the site draws them
const C39: Record<string, string> = { '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn', '4': 'nnnwwnnnw', '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw', '8': 'wnnwnnwnn', '9': 'nnwwnnwnn',
  A: 'wnnnnwnnw', B: 'nnwnnwnnw', C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn', F: 'nnwnwwnnn', G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn', K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn', N: 'nnnnwnnww',
  O: 'wnnnwnnwn', P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn', S: 'nnwnnnwwn', T: 'nnnnwnwwn', U: 'wwnnnnnnw', V: 'nwwnnnnnw', W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn', Z: 'nwwnwnnnn', '-': 'nwnnnnwnw', '*': 'nwnnwnwnn' };
/** Dark bars of "*CODE*" as [start, width] pairs and the total width. */
export function code39(code: string): { width: number; bars: Array<[number, number]> } {
  let x = 0; const bars: Array<[number, number]> = [];
  for (const ch of `*${code}*`) { const p = C39[ch] ?? C39['-']!; [...p].forEach((c, i) => { const w = c === 'w' ? 3 : 1; if (i % 2 === 0) bars.push([x, w]); x += w; }); x += 1; }
  return { width: x, bars };
}
export function shapeSlip(s: Pick<SaleIn, 'code' | 'quantity' | 'devices'> & { signed: { name: string } }) {
  return { heading: 'Packing slip', lead: 'Put this page in the box with your device, or show it at drop-off.', code: s.code, ...code39(s.code),
    rows: [['From', s.signed.name], ['In the box', s.devices.map((d) => [d.model_name, d.storage].filter(Boolean).join(', ')).join('; ')], ['Devices', String(s.quantity)]] as Array<[string, string]>,
    checklist: 'Checklist: signed out of your accounts, activation lock off, erased, SIM card out, padded well.' };
}

// ---------------------------------------------------------------- the request page, the partner page, the review page
interface QuoteIn { unit_price_cents: number; quantity: number; valid_until: string; expired: boolean; model_name: string; storage: string; condition_label: string }
interface ReqIn { kind: string; created_at: string; device: Record<string, string | undefined>; company: string | null; first_name: string; status: 'received' | 'replied' | 'accepted' | 'closed'; quote: QuoteIn | null; list?: QuoteList | null; sale_token: string | null; can_accept_now: boolean }
const RSTATUS = { received: ['Received', 'We have your request. A person replies soon.'], replied: ['We replied', 'Check your email or phone for our message.'], accepted: ['Accepted', 'Your offer is accepted. We will be in touch with the next step.'], closed: ['Closed', 'This request is closed. Start a new quote any time.'] } as const;
export function shapeSavedQuote(q: QuoteIn) {
  return { title: 'Your saved quote', headline: `${dollars(q.unit_price_cents)} for your ${q.model_name}, ${q.storage}, ${q.condition_label}`, text: q.expired ? 'This quote has passed its last day. Get a fresh one in a few seconds.' : `Held until ${longDate(q.valid_until)}.`, cta: { label: q.expired ? 'Get a new quote' : 'Finish my sell request', to: '/#estimator' } };
}
export function shapeRequest(r: ReqIn, site: { email: string | null; reply: string | null }) {
  const [label, text] = RSTATUS[r.status];
  const rows: Array<[string, string]> = [['Sent on', longDate(r.created_at)]];
  if (r.company) rows.push(['Company', r.company]);
  if (r.device.model_name && !r.list) rows.push(['Device', [r.device.model_name, r.device.storage, r.device.condition_label].filter(Boolean).join(', ')]);
  if (r.device.device_count && !r.list) rows.push(['Devices', String(r.device.device_count)]);
  if (r.quote) rows.push(['Your quote', `${dollars(r.quote.unit_price_cents)}${r.quote.quantity > 1 ? ' each' : ''}, held until ${longDate(r.quote.valid_until)}`]);
  const l = r.list;
  const list = l ? { heading: `Your ${l.devices} ${l.devices === 1 ? 'device' : 'devices'}`, rows: l.lines.map((x): PriceLine => ({ name: `${x.model_name}${x.quantity > 1 ? ` x ${x.quantity}` : ''}`, detail: lineDetail(x), amount: x.unit_price_cents ? `${dollars(x.unit_price_cents)}${x.quantity > 1 ? ' each' : ''}` : 'Ask us' })), total: l.total_cents ? dollars(l.total_cents) : null,
    note: `${l.ask_us_devices ? '"Ask us" means a person prices that device for you; it is not in the total. ' : ''}${l.valid_until ? (l.expired ? 'These prices have passed their last day. Our reply has the prices of today.' : `Prices held until ${longDate(l.valid_until)}. We inspect each device on its own.`) : ''}`.trim() } : null;
  return { sale_token: r.sale_token, list, title: r.first_name ? `${r.first_name}, here is your request` : 'Your request', status: `${label}. ${text}`, rows,
    accept: r.can_accept_now && (r.quote || l) ? { heading: 'Ready to sell? Accept your quote now', text: `Take ${dollars(l ? l.total_cents : r.quote!.unit_price_cents * r.quote!.quantity)} today without waiting for our reply. You sign the bill of sale on the next page, then we send your prepaid label. We confirm the price when we inspect ${l && l.devices > 1 ? 'the devices' : 'the device'}.`, button: 'Accept this quote' } : null,
    help: `Questions? Reply to our email${site.email ? ` or write to ${site.email}` : ''}. We reply ${site.reply ?? 'soon'}.`, email: site.email };
}
interface PortalIn { name: string; slug: string; commission_cents: number; active: boolean; leads_30d: number; leads: number; owed_cents: number; paid_cents: number; earnings: Array<{ at: string; cents: number; paid_at: string | null; device: string | null }> }
export function shapePartner(p: PortalIn, appUrl: string) {
  const link = `${appUrl}/?ref=${p.slug}`;
  return { title: `${p.name}: your partner page`, paused: p.active ? null : 'This partnership is paused. Your link still works, but new sales do not earn a commission.', link,
    link_text: `Share it with people who have a phone, tablet or laptop to sell. A request made within 30 days of opening your link is yours. You earn ${dollars(p.commission_cents)} for each device we buy and pay for.`,
    stats: [['Requests, 30 days', String(p.leads_30d)], ['Requests in all', String(p.leads)], ['Owed to you', dollars(p.owed_cents)], ['Paid to you', dollars(p.paid_cents)]] as Array<[string, string]>,
    earnings: p.earnings.map((e) => ({ left: `${longDate(e.at)}${e.device ? `, ${e.device}` : ''}`, right: `${dollars(e.cents)} ${e.paid_at ? `(paid ${longDate(e.paid_at)})` : '(owed)'}` })), empty: 'Nothing yet. Earnings show here once a sale from your link is paid.' };
}
export function shapeReview(s: Pick<SaleIn, 'first_name' | 'title'>) {
  return { title: `${s.first_name === 'there' ? 'Hello' : s.first_name}, how did we do?`, lead: `You sold us your ${s.title}. Your review helps other people decide where to sell. We publish every honest review, high or low.`,
    done: 'Your review is with us. We publish it as written, with your first name and initial.', placeholder: 'The quote, the label, the inspection, the payout: what stood out?' };
}

/** QR modules as rows of "1" (dark) and "0" (light), for the app to draw with plain views. */
export const matrixRows = (m: boolean[][]): string[] => m.map((r) => r.map((b) => (b ? '1' : '0')).join(''));
