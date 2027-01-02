// Who wrote this email? Mail that nobody selling a device writes makes no lead and gets no answer (almash REQ-135): it is set aside with
// its reason, and Sales can still turn it into a lead. Deliberately narrow, because a customer must never be lost: null means "a person,
// or not sure", and that stays a lead. The database looks first whether we know the sender; pure, no import.

export type Aside = 'automatic' | 'code' | 'receipt' | 'bank' | 'job' | 'pitch';
export interface Mail { from: string; subject: string; text: string; headers?: Record<string, string> }

/** The headers the email worker passes on (infra/cloudflare/email-forwarder/worker.js). */
export const HEADERS = ['auto-submitted', 'precedence', 'list-id', 'list-unsubscribe', 'x-autoreply', 'x-autorespond', 'in-reply-to', 'references'] as const;

// a person who writes to us from a company's group address: the mail carries a list's headers and is no newsletter
const OFFERS = /\b(i|we)\b[^.!?\n]{0,60}\b(sell|selling|get rid of|trade in)\b|\bhow much (do|would|can|will) you (pay|give|offer)\b/i;
/** A machine or a list sent it: an automatic reply, a newsletter, a bounce, a no-reply address. */
export function fromMachine(from: string, h: Record<string, string> = {}, words = ''): boolean {
  const auto = (h['auto-submitted'] ?? '').trim().toLowerCase();
  if (auto && auto !== 'no') return true;
  if (h['x-autoreply'] || h['x-autorespond'] || /^auto_reply$/i.test((h.precedence ?? '').trim())) return true;
  if ((/^(bulk|list|junk)$/i.test((h.precedence ?? '').trim()) || h['list-id'] || h['list-unsubscribe']) && !OFFERS.test(words)) return true;
  return /(^|[\s<._+-])((no[-_.]?reply|do[-_.]?not[-_.]?reply)([._-][a-z0-9._-]*)?|mailer-daemon|postmaster|bounces?|notifications?|newsletter|auto-?mailer)(\+[^@\s]*)?@/i.test(from);
}

// said by the sender of a code: "482913 is your verification code", "Your login code is: 482 913"
const GIVEN = /(?<!\d)(?:\d{4,8}|\d{3}[- ]\d{3})\s+is your [\w' ]{0,25}code\b|\byour (?!postal|zip|promo|bonus|discount)[\w' ]{0,25}code(?: is)?\s*:?\s*(?:\d{4,8}|\d{3}[- ]\d{3})(?!\d)/i;
const CODE = /\b(verification|verify|security|login|log-?in|sign-?in|one[- ]time|otp|2fa|passcode|auth(?:entication)?)\s+(?:code|pin|passcode)\b|\b(use|enter)\s+(code\s+)?\d{4,8}\s+to\s+(verify|log ?in|sign ?in)\b|\bcode de (v[ée]rification|s[ée]curit[ée])/i;
const DIGITS = /(?<!\d)(?:\d{4,8}|\d{3}[- ]\d{3})(?!\d)/;
const RECEIPT = /^\s*(your\s+)?([\w.&' -]{0,40}\s)?(receipt|invoice|order confirmation|payment confirmation|statement)\s+(from|for|#|no\.?\s|number\b|is (ready|available)\b)|^\s*(thank you for|thanks for) your (order|purchase|payment|subscription)\b|\byour (subscription|plan|trial) (renews|has renewed|will renew|ends|expires)\b/i;
const BANK = /@([a-z0-9-]+\.)*interac\.ca>?\s*$/i;
const BANK_SUBJECT = /\binterac e-?transfer\b.{0,60}\b(received|deposited|sent you|accepted|automatically)\b|\byour (e-?statement|account statement) is (ready|available)\b|\blow balance alert\b/i;
const JOB = /\bjob application\b|\b(application|applying)\b.{0,40}\b(position|role|job|associate|representative|coordinator|technician|assistant|manager)\b|\b(my|attached) (resume|cv|r[ée]sum[ée])\b|\bresume\b.{0,20}\b(attached|for)\b/i;
const PITCH = /\bpartnerships team\b|\baffiliate (program|programme|partner)|\b(guest post|sponsored post|backlinks?|link[- ]building|seo (services|audit|agency)|web ?design services|lead generation services)\b|\bbook a (quick |short |free )?demo\b|\b(rank|ranking) (higher|on the first page|#?1) (on|in|of) google\b|\bgrow your (business|instagram|traffic|sales)\b|\bemail list of\b|\bdonation (collection|request)\b/i;
// anyone who may sell a device to us, or already did: kept, whatever else they say
const SELLS = /\b(sell|selling|sold|buy ?back|trade[- ]?in|get rid of)\b|\b(my|our|an?|old|used|broken|cracked|\d+)\s+([\w-]+\s+){0,3}(iphones?|ipads?|macbooks?|phones?|laptops?|tablets?|devices?|computers?|desktops?|chromebooks?|thinkpads?|surfaces?|galaxy|pixels?|samsungs?|androids?)\b|\bhow much (do|would|can|will) you (pay|give|offer)\b|\b(my|the|your) (offer|quote|payout|label|sale)\b|\bBB-?[0-9A-Z]{4,}\b/i;

export function sortMail(m: Mail): Aside | null {
  const words = `${m.subject}\n${m.text.slice(0, 3000)}`;
  const machine = fromMachine(m.from, m.headers, words);
  // its words are not kept, so only when a machine sent it or it gives the code in so many words
  if (m.text.length < 3000 && !SELLS.test(words) && (GIVEN.test(words) || (machine && CODE.test(words) && DIGITS.test(words)))) return 'code';
  if (BANK.test(m.from) || (BANK_SUBJECT.test(m.subject) && !SELLS.test(words))) return 'bank';
  if (machine) return RECEIPT.test(m.subject) ? 'receipt' : 'automatic';
  // a reply is part of a talk with us: a person reads it
  if (/^\s*(re|aw)\s*:/i.test(m.subject) || SELLS.test(words)) return null;
  if (RECEIPT.test(m.subject)) return 'receipt';
  if (JOB.test(words)) return 'job';
  return PITCH.test(words) ? 'pitch' : null;
}

export const WHY: Record<string, string> = { automatic: 'Automatic email or newsletter', code: 'Sign-in code', receipt: 'Receipt or invoice', bank: 'Bank notice', job: 'Job application', pitch: 'Sales pitch', spam: 'Marked as spam before', stop: 'Asked for no more email' };
