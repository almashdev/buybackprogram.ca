import { test } from 'node:test';
import assert from 'node:assert/strict';
import { notAgain, turnsBefore } from './again.ts';

const PAID = 'We pay by Interac e-Transfer on the day we have checked your device.';
const talk = (last: string) => turnsBefore([{ sender: 'visitor', body: 'How do I get paid?' }, { sender: 'bot', body: last }, { sender: 'visitor', body: 'But how do I get paid?' }]);

test('the message in hand is not part of the conversation before it', () => { assert.deepEqual(talk(PAID).map((t) => t.sender), ['visitor', 'ai']); });
test('the same answer twice is no answer, whatever its opening words', () => {
  assert.equal(notAgain(talk(PAID), PAID), 'NO_ANSWER');
  assert.equal(notAgain(talk(`Good question. ${PAID}`), PAID), 'NO_ANSWER');
});
test('another answer, and the first one, are said', () => {
  assert.equal(notAgain(talk('We buy phones, tablets and laptops.'), PAID), PAID);
  assert.equal(notAgain([], PAID), PAID);
});
