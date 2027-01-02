import { longDate } from '../../lib/dates.ts';

// The terms of a partner in words: the partner's page, the app and the list of partners for an Admin say the same. Pure, unit tested.
export interface TermsState { version: number | null; wait: boolean; again: boolean; asked_on: string | null; sign_by: string | null; late: boolean; copies: Array<{ version: number; name: string; at: string }>; title?: string; body?: string; sha256?: string }
export interface PartnerTerms { active: boolean; ends_on?: string | null; end_days?: number; held_cents?: number; terms?: TermsState | null }

const money = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
/** What one device earns. No amount agreed yet: never "$0". */
export const earns = (cents: number): string => (cents > 0 ? `You earn ${money(cents)} for each device we buy and pay for.` : 'We agree with you what each device we buy and pay for earns.');
/** What the partner reads on top of their page: nothing while all is well. */
export const partnerNotice = (p: PartnerTerms): string | null =>
  !p.active ? (p.ends_on ? `This partnership ended. The last day was ${p.ends_on}. What you earned until then is still paid.` : 'This partnership is paused. Your link still works, but new sales do not earn a commission.')
    : p.ends_on ? `This partnership ends. The last day is ${p.ends_on}. A sale counts when we pay the seller on or before that day.` : null;

export const TERMS_BOX = 'I have read the partner program terms and I agree to them for the business.';
export function termsView(p: PartnerTerms, origin: string, token: string) {
  const t = p.terms;
  if (!t) return null;
  const copies = t.copies.map((c) => ({ label: `Download version ${c.version} (PDF)`, line: `Version ${c.version}, signed by ${c.name} on ${longDate(c.at)}`, url: `${origin}/partner/${token}/terms?v=${c.version}` }));
  const sign = t.wait && (p.active || p.held_cents) && t.body && t.sha256 ? { body: t.body, sha256: t.sha256,
    why: [t.again ? 'The terms changed, so we ask you to sign them again.' : 'Read the terms and sign them here.', t.late || !t.sign_by ? 'What you earn is held until you sign, and is paid then.' : `Sign by ${t.sign_by}. What you earn after that day is held until you sign.`,
      p.held_cents ? `${money(p.held_cents)} waits for your signature.` : ''].filter(Boolean).join(' ') } : null;
  return { heading: t.title ?? 'Partner program terms', sign, copies };
}
/** How a partner ends it, in the words of the terms. null: it is already ending or over. */
export const endView = (p: PartnerTerms) => !p.active || p.ends_on ? null : { title: 'End the partnership', text: `The last day is ${p.end_days ?? 0} days from today. Sales we pay after it earn nothing. What you earned until then is still paid.`, button: 'End it', confirm: 'End the partnership?' };
export function signMissing(v: { name: string; title: string; agree: boolean }): string[] {
  return [v.name.trim().split(/\s+/).length < 2 && 'Your full legal name', v.title.trim().length < 2 && 'Your role at the business', !v.agree && 'Your tick that you agree'].filter((x): x is string => !!x).map((x) => `${x} is missing.`);
}

/** For an Admin: where a partner stands with the terms. */
export function termsLine(p: PartnerTerms): { text: string; tone: 'ok' | 'warm' | 'bad' } | null {
  const t = p.terms, last = t?.copies[0];
  if (!t) return null;
  if (!t.wait) return last ? { text: `signed version ${last.version}`, tone: 'ok' } : null;
  if (!p.active && !p.held_cents) return last ? { text: `signed version ${last.version}`, tone: 'ok' } : null; // over, and nothing waits for it
  return { text: `${last ? `version ${t.version}: ` : ''}to sign${t.sign_by && !t.late ? ` by ${t.sign_by.replace(/, \d{4}$/, '')}` : ''}`, tone: t.late ? 'bad' : 'warm' };
}
export const endsLine = (p: PartnerTerms): string | null => (p.ends_on ? `${p.active ? 'Last day' : 'Ended on'} ${p.ends_on}` : p.active ? null : 'Paused');

/** The draft in Settings, until an Admin approves one. */
export const TERMS_HELP = 'The partner program terms are signed by each partner on their own page. A draft waits for the lawyer: partners are asked to sign, and money is held without a signature, only once you approve a version. Each approved version is signed again. These fill in by themselves: {{partner_name}}, {{commission}}, {{change_days}}, {{end_days}}.';
