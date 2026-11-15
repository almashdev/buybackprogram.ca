import { test } from 'node:test';
import assert from 'node:assert/strict';
import { intentRules } from './intent-rules.ts';
import { parseMeta } from './meta-parse.ts';

test('the rules read readiness, a deadline and the number of devices', () => {
  const a = intentRules('We need to sell 40 laptops before the end of the month.');
  assert.equal(a.readiness, 'ready'); assert.equal(a.deadline, true); assert.equal(a.devices, 40);
  assert.equal(intentRules('What is my iPhone 13 worth compared to a trade in').readiness, 'comparing');
  assert.equal(intentRules('Do you buy Pixel tablets?').readiness, 'question');
  assert.equal(intentRules('hello there').devices, 1);
});
test('messages from the three apps are read and echoes skipped', () => {
  const m = parseMeta({ object: 'page', entry: [{ messaging: [{ sender: { id: '1001' }, message: { mid: 'm1', text: 'Hi' } }, { sender: { id: '9' }, message: { mid: 'm2', text: 'ours', is_echo: true } }] }] });
  assert.deepEqual(m, [{ channel: 'messenger', from: '1001', name: null, text: 'Hi', mid: 'm1' }]);
  const w = parseMeta({ object: 'whatsapp_business_account', entry: [{ changes: [{ value: { contacts: [{ wa_id: '15550100', profile: { name: 'Sam' } }], messages: [{ id: 'w1', from: '15550100', type: 'text', text: { body: 'Price?' } }] } }] }] });
  assert.equal(w[0]?.name, 'Sam'); assert.equal(w[0]?.channel, 'whatsapp');
  assert.equal(parseMeta({ object: 'instagram', entry: [{ messaging: [{ sender: { id: 'ig1' }, message: { text: 'yo' } }] }] })[0]?.channel, 'instagram');
});
