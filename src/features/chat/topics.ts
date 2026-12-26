// Live chat instant reply (REQ-103; kit chat topics). A payment or legal question reads a fixed answer at once, then a person
// takes over (chat_handoff asks for an email address). The kit's "problem" topic is left out on purpose: this site buys
// broken and damaged phones, so a question about a cracked screen is a price question, not a problem for a person.
// No line gives a price, a promise or a date.
import { escalationFor, isOwnCase, type Escalation } from '@almash/kit/chat';
import type { SiteFacts } from '@/server/site';
import { faqAnswer } from '../home/content.ts';

export const HOLD: Partial<Record<Escalation, string>> = {
  payment: 'We will check your payout on our side.',
  legal: 'We cannot give legal advice.'
};

// A common question the /faq page answers is answered by code, in the page's own words, with no person needed (REQ-012). The
// database's short FAQ stays the second step. A question about the visitor's own case ("where is my money") still goes to a person.
const TOPICS: Array<[Parameters<typeof faqAnswer>[1], RegExp]> = [
  ['paid', /\b(when|how (soon|fast|quick|quickly|long))\b[^.?!]*\b(paid|pay me|pay out|payout|payment|money)\b|\bhow (do|will|would|can) (i|we|you) (get paid|be paid|pay)\b|\bhow am i paid\b/i],
  ['blacklist', /\bblack ?-?list(ed)?\b|\bbad imei\b|\b(buy|take|accept|sell)\b[^.?!]*\b(stolen|lost)\b/i],
  ['insured', /\binsur(e|ed|ance)\b|\b(lost|damaged) (in|by) (the )?(mail|post|transit|shipping|courier)\b/i],
  ['box', /\b(what|should i|do i|need to)\b[^.?!]*\b(include|put in|in the (box|parcel|package)|send (with|the (box|charger))|charger|original box|accessories|pack)\b/i]
];
/** The same topics for the kit's code step, which answers a form, an email or a message before an agent starts (REQ-142). */
export const chatFaqs = (s: SiteFacts) => TOPICS.map(([topic, test]) => ({ topic: String(topic), test, reply: () => faqAnswer(s, topic) ?? '' }));
/** The site's own answer to a short question about one topic, or null (the database's FAQ, then a person). */
export function siteAnswer(text: string, s: SiteFacts): string | null {
  const why = escalationFor(text);
  if (text.length > 160 || (why && why !== 'problem') || isOwnCase(text)) return null;
  const hits = TOPICS.filter(([, re]) => re.test(text));
  return hits.length === 1 ? faqAnswer(s, hits[0]![0]) : null;
}
