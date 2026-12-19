// Live chat instant reply (REQ-103; kit chat topics). A payment or legal question reads a fixed answer at once, then a person
// takes over (chat_handoff asks for an email address). The kit's "problem" topic is left out on purpose: this site buys
// broken and damaged phones, so a question about a cracked screen is a price question, not a problem for a person.
// No line gives a price, a promise or a date.
import type { Escalation } from '@almash/kit/chat';

export const HOLD: Partial<Record<Escalation, string>> = {
  payment: 'We will check your payout on our side.',
  legal: 'We cannot give legal advice.'
};
