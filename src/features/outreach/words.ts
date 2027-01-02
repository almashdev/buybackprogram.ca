// Outreach (0178): the shapes the database answers with and the words of the page and of the app screen. Pure.
import { shortDay, shortWhen } from '../../lib/dates.ts';

export type Kind = 'partner' | 'bulk';
export type Block = 'off' | 'address' | 'limit' | null;
export type Status = 'ready' | 'asked' | 'writing' | 'done' | 'replied' | 'lead' | 'unsubscribed' | 'bounced' | 'stopped';
export interface State { block: Block; open_now: boolean; per_day: number; from_hour: number; until_hour: number; follow_days: number; batch_max: number; today: number }
export interface Message { step: number; subject: string; body: string; status: 'waiting' | 'planned' | 'queued' | 'sent' | 'stopped'; due_at: string | null; sent_at: string | null }
export interface Prospect { id: string; kind: Kind; company: string; place: string; website: string | null; email: string; basis: 'published' | 'consent'; found_url: string | null; found_on: string | null; consent_note: string | null; consent_on: string | null; fits: string;
  status: Status; sent: number; last_at: string | null; created_at: string; lead_id: string | null; added_by: string | null; queued: boolean; next_at: string | null }
export interface Batch { id: string; kind: Kind; status: 'waiting' | 'approved' | 'refused'; asked_at: string; asked_by: string | null; decided_at: string | null; decided_by: string | null; why: string | null; companies: number; people: Array<Prospect & { messages: Message[] }> | null }
export interface Wording { kind: Kind; step: number; subject: string; body: string; updated_at: string }
export interface ImportLine { line: number; company: string; place: string; email: string; kind: string; ok: boolean; why: string | null }
export interface Outreach { state: State; counts: Record<'ready' | 'asked' | 'writing' | 'answers' | 'ended' | 'all', number>; rows: Prospect[] | null; batches: Batch[] | null; words: Wording[] | null; import: ImportLine[] | null }
export type Company = Prospect & { state: State; messages: Message[]; history: Array<{ at: string; what: string; by: string | null }> };

export const VIEWS = [['list', 'Companies'], ['add', 'Add'], ['approve', 'To approve'], ['words', 'Wording']] as const;
export const viewOf = (v: string | null | undefined): string => (VIEWS.some(([x]) => x === v) ? v! : 'list');
export const PURPOSE = 'Write to shops that buy devices and to companies with many devices. An Admin approves every message first.';
export const KIND: Record<Kind, string> = { partner: 'Shop that buys devices', bulk: 'Company with many devices' };
export const STEP = ['', 'First message', 'Follow-up 1', 'Follow-up 2'];
const STATUS: Record<Status, string> = { ready: 'Ready', asked: 'Waits for an Admin', writing: 'Approved', done: 'No answer', replied: 'Answered', lead: 'Lead', unsubscribed: 'Unsubscribed', bounced: 'Not delivered', stopped: 'Stopped' };
export const statusWord = (p: Pick<Prospect, 'status' | 'queued' | 'sent'>): string => (p.status !== 'writing' ? STATUS[p.status] : p.queued ? 'Email queued' : p.sent ? `Written to, ${p.sent} of 3` : STATUS.writing);
export const statusTone = (s: Status): 'ok' | 'warm' | 'bad' | 'muted' => (s === 'lead' || s === 'replied' ? 'ok' : s === 'asked' || s === 'ready' ? 'warm' : s === 'bounced' || s === 'unsubscribed' ? 'bad' : 'muted');
export const messageWord = (m: Message): string => (m.status === 'sent' ? `Sent ${shortWhen(m.sent_at)}` : m.status === 'queued' ? 'Queued: it leaves within minutes' : m.status === 'planned' ? (m.due_at ? `Goes from ${shortWhen(m.due_at)}` : 'Goes next') : m.status === 'stopped' ? 'Not sent' : m.step === 1 ? 'Waits for an Admin' : 'Waits for the one before');

const hour = (h: number): string => (h % 24 === 0 ? 'midnight' : h === 12 ? 'noon' : `${h % 12} ${h % 24 < 12 ? 'am' : 'pm'}`);
/** Why nothing leaves, and what to do; null when messages may go. */
export const blockWords = (s: State): string | null => s.block === 'off' ? 'Nothing leaves: outreach is switched off. An Admin turns it on in Settings, Outreach.'
  : s.block === 'address' ? 'Nothing leaves: our mailing address is empty. An Admin adds it in Settings, Site facts.'
  : s.block === 'limit' ? 'Nothing leaves: marketing email is off, or its daily limit is 0 in Settings.' : null;
export const paceWords = (s: State): string => `${s.today} of ${s.per_day} emails today. They go Monday to Friday, ${hour(s.from_hour)} to ${hour(s.until_hour)}${s.open_now ? '' : ': not now'}. A company gets three at most, ${s.follow_days} ${s.follow_days === 1 ? 'day' : 'days'} or more apart.`;
export const sourceWords = (p: Pick<Prospect, 'basis' | 'found_on' | 'consent_on' | 'consent_note'>): string => (p.basis === 'published' ? `Published on their website, seen ${shortDay(p.found_on ?? '')}` : `They agreed ${shortDay(p.consent_on ?? '')}: ${p.consent_note}`);
export const batchTitle = (b: Pick<Batch, 'kind' | 'companies' | 'people'>): string => { const n = b.people?.length ?? b.companies; return b.kind === 'partner' ? `${n} ${n === 1 ? 'shop' : 'shops'} that ${n === 1 ? 'buys' : 'buy'} devices` : `${n} ${n === 1 ? 'company' : 'companies'} with many devices`; };
export const canChange = (p: Pick<Prospect, 'status' | 'sent'>): boolean => p.status === 'ready' && p.sent === 0;
export const canStop = (p: Pick<Prospect, 'status'>): boolean => ['ready', 'asked', 'writing', 'done'].includes(p.status);
export const canReturn = (p: Pick<Prospect, 'status' | 'sent'>): boolean => p.status === 'stopped' && p.sent === 0;
export const CHECKED = 'I read the page: it does not ask for no sales email';
export const COLUMNS = 'kind,company,place,website,email,page,date,why';
export const LIST_HELP = `The first row names the columns: ${COLUMNS.replaceAll(',', ', ')}. Kind is partner or bulk. Page is where the address stands on their own website, date the day you saw it (2027-01-31), why how our message fits their work. For a person who agreed, add the columns consent and consent date.`;
