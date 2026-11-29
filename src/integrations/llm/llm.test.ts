import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeAnswer } from './fake.ts';

const FAQ = [{ q: 'How do I get paid?', a: 'By Interac e-Transfer.', keywords: ['payment', 'paid', 'etransfer'] }, { q: 'Do you buy smartwatches?', a: 'Not at the moment.', keywords: ['watch', 'smartwatch'] }];
test('the fake answers from the closest FAQ entry', () => { assert.equal(fakeAnswer('how will I get paid for my payment?', FAQ), 'By Interac e-Transfer.'); });
test('the fake hands off when nothing matches', () => { assert.equal(fakeAnswer('can you fix my fridge', FAQ), 'NO_ANSWER'); });
