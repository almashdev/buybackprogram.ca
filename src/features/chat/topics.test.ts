import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escalationFor } from '@almash/kit/chat';
import { chatFaqs, HOLD, siteAnswer } from './topics.ts';
import type { SiteFacts } from '@/server/site';

const holdFor = (text: string) => { const why = escalationFor(text); return why ? HOLD[why] : undefined; };

test('REQ-103: a payment or legal question gets a fixed answer at once', () => {
  assert.match(holdFor('I was charged twice for the label')!, /check your payout/);
  assert.match(holdFor('I need a lawyer')!, /legal advice/);
  for (const l of Object.values(HOLD)) assert.ok(!/\$\d|@|\d{3}[- ]\d{4}/.test(l!));
});
test('REQ-103: this site buys broken phones, so a damage question is not sent to a person', () => {
  assert.equal(holdFor('my phone has a cracked screen and is broken, what is it worth'), undefined);
  assert.equal(holdFor('what do you pay for an iPhone 14'), undefined);
});

const s = { payout_methods_text: 'Interac e-Transfer', payout_time_text: 'within one business day of you accepting the final offer', quote_valid_days: 7, bulk_threshold: 10, reply_time_text: 'within 2 hours', site_area: 'Toronto' } as SiteFacts;
test('the chat answers the common questions of the /faq page by code (REQ-012)', () => {
  for (const q of ['When do I get paid?', 'when will I be paid', 'how long until I get paid', 'How do I get paid?', 'how fast is the payment']) assert.match(siteAnswer(q, s) ?? '', /^We pay by Interac e-Transfer, within one business day/, q);
  for (const q of ['do you buy blacklisted phones', 'Can I sell a stolen phone?']) assert.match(siteAnswer(q, s) ?? '', /^No\. /, q);
  for (const q of ['is my parcel insured?', 'what if it gets lost in the mail']) assert.match(siteAnswer(q, s) ?? '', /do not include parcel insurance/, q);
  for (const q of ['What should I put in the box?', 'do I need to send the charger']) assert.match(siteAnswer(q, s) ?? '', /packing slip/, q);
});
test('a person still takes the visitor\'s own case, a complaint and anything else', () => {
  for (const q of ['Where is my money?', 'I still have not received my payment', 'I was charged twice', 'I want to speak to a manager, when do I get paid', 'My phone was stolen last night', 'how much do you pay for an iPhone 13', 'can you fix my fridge']) assert.equal(siteAnswer(q, s), null, q);
});
test('the same topics answer a form or an email by code, before the AI (REQ-142)', () => {
  const hit = chatFaqs(s).filter((f) => f.test.test('How do I get paid?'));
  assert.equal(hit.length, 1);
  assert.match(hit[0]!.reply(), /^We pay by Interac e-Transfer/);
});
