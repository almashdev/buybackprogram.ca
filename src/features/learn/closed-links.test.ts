import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plainClosedLinks } from './closed-links.ts';

test('a guide link this role may not open becomes plain words', () => {
  const html = '<p><a href="/staff/payouts">Payouts</a> and <a href="/staff/intake">Intake</a></p>';
  assert.equal(plainClosedLinks('intake', html), '<p>Payouts (Finance handles this) and <a href="/staff/intake">Intake</a></p>');
  assert.equal(plainClosedLinks('admin', html), html);
});
