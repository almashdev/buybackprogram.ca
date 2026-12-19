import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escalationFor } from '@almash/kit/chat';
import { HOLD } from './topics.ts';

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
