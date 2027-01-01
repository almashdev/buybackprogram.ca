import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sesReports } from './ses-events.ts';

test('a report carries the message id and the sender, so another sender on the topic can be told apart', () => {
  const m = JSON.stringify({ eventType: 'Complaint', mail: { messageId: 'm-9', source: 'Shop <hello@other.example>' }, complaint: { complainedRecipients: [{ emailAddress: 'Lee@people.example' }] } });
  assert.deepEqual(sesReports(m), [{ p_address: 'lee@people.example', p_reason: 'complaint', p_message_id: 'm-9', p_source: 'Shop <hello@other.example>' }]);
  assert.deepEqual(sesReports('not json'), []);
});
