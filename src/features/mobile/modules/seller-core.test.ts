import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACT_DONE, ACTIONS, appToken, bearerRaw, linkPurpose, newRaw, readAct, readBank, readBirthday, readDeleteWord, readLinkUse, readName, readReview, readSignIn, sha } from './seller-core.ts';

test('a session token is the raw value the database holds the SHA-256 of', () => {
  const raw = newRaw();
  assert.match(raw, /^[A-Za-z0-9_-]{40,60}$/);
  assert.equal(bearerRaw(`Bearer ${appToken(raw)}`), raw);
  assert.equal(sha(raw).length, 64);
  assert.notEqual(newRaw(), raw);
});
test('bearerRaw refuses a phone key, a short token and other shapes', () => {
  assert.equal(bearerRaw('Bearer bbk_' + 'a'.repeat(64)), null);
  assert.equal(bearerRaw('Bearer bbs_short'), null);
  assert.equal(bearerRaw('Basic bbs_' + 'a'.repeat(43)), null);
  assert.equal(bearerRaw(null), null);
  assert.equal(bearerRaw('Bearer bbs_' + 'a'.repeat(43) + ' extra'), null);
});
test('sign-in reads the address in the one form the database compares', () => {
  assert.deepEqual(readSignIn({ email: '  Test.Person@Example.COM ', password: 'x' }), { email: 'test.person@example.com', password: 'x' });
  assert.equal(readSignIn({ email: 'nope', password: 1 }).email, '');
  assert.equal(readSignIn({ email: 'a@b.co', password: 1 }).password, '');
});
test('link use needs a hex token and a known purpose', () => {
  const t = 'a'.repeat(40);
  assert.deepEqual(readLinkUse({ token: t, purpose: 'reset', password: 'pw' }), { token: t, purpose: 'reset', password: 'pw' });
  assert.equal(readLinkUse({ token: 'xyz', purpose: 'reset' }), null);
  assert.equal(readLinkUse({ token: t, purpose: 'admin' }), null);
  assert.equal(linkPurpose('set'), 'set_password');
  assert.equal(linkPurpose('reset'), 'reset');
  assert.equal(linkPurpose(null), 'sign_in');
  assert.equal(linkPurpose('zzz'), 'sign_in');
});
test('seller actions: only the seven the site allows', () => {
  const who = { key: 'k', ua: 'u' };
  for (const a of ACTIONS) { assert.equal(readAct({ action: a }, who).ok, true); assert.ok(ACT_DONE[a]); }
  assert.equal(readAct({ action: 'refund' }, who).ok, false);
  assert.equal(readAct({ action: 'mark_paid' }, who).ok, false);
});
test('accept builds the same parameters as the site, with the four declarations', () => {
  const r = readAct({ action: 'accept', name: ' Sam Tester ', email: 'sam@example.com', route: 'mail', payout_method: 'etransfer', payout_detail: 'sam@example.com',
    address: { line1: '1 Test St', city: 'Testville', province: 'ON', postal: 'A1A 1A1' }, declares: { owner: true, not_stolen: true, signed_out: true, truthful: false } }, { key: 'k', ua: 'u' });
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.p.name, 'Sam Tester');
  assert.deepEqual(r.p.declares, { owner: true, not_stolen: true, signed_out: true, truthful: false });
  assert.deepEqual(r.p.address, { line1: '1 Test St', line2: null, city: 'Testville', province: 'ON', postal: 'A1A 1A1' });
  assert.equal(r.p.ip_key, 'k');
});
test('declarations are true only when the app sends true', () => {
  const r = readAct({ action: 'accept', declares: { owner: 'on', not_stolen: 1 } }, { key: null, ua: null });
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.p.declares, { owner: false, not_stolen: false, signed_out: false, truthful: false });
});
test('tip: dollars become cents, a chosen option is kept', () => {
  const who = { key: null, ua: null };
  const a = readAct({ action: 'tip', dollars: '$12.50' }, who); assert.ok(a.ok); if (a.ok) assert.equal(a.p.cents, 1250);
  const b = readAct({ action: 'tip', cents: 500 }, who); assert.ok(b.ok); if (b.ok) assert.equal(b.p.cents, 500);
});
test('message is trimmed and capped', () => {
  const r = readAct({ action: 'message', body: `  hi ${'x'.repeat(5000)}` }, { key: null, ua: null });
  assert.ok(r.ok); if (r.ok) assert.equal((r.p.body as string).length, 4000);
});
test('bank account: 7 to 12 digits, spaces allowed', () => {
  assert.equal(readBank({ account_no: '12 345' }).ok, false);
  const ok = readBank({ account_no: '1234 5678', holder: 'Test Person', institution_no: '004', transit_no: '12345' });
  assert.ok(ok.ok); if (ok.ok) assert.equal(ok.digits, '12345678');
  assert.equal(readBank({ account_no: '1'.repeat(13) }).ok, false);
});
test('delete needs the word delete; birthday needs a real month and day; review needs 1 to 5 stars', () => {
  assert.equal(readDeleteWord({ confirm: ' Delete ' }), true);
  assert.equal(readDeleteWord({ confirm: 'yes' }), false);
  assert.deepEqual(readBirthday({ month: '03', day: '7' }), { ok: true, md: '03-07' });
  assert.equal(readBirthday({ month: '13', day: '7' }).ok, false);
  assert.equal(readBirthday({ month: '03', day: '' }).ok, false);
  for (const [month, day] of [['02', '30'], ['04', '31']]) assert.equal(readBirthday({ month, day }).ok, false);
  assert.deepEqual(readBirthday({ month: '02', day: '29' }), { ok: true, md: '02-29' });
  assert.equal(readBirthday({ month: '12', day: '31' }).ok, true);
  assert.equal(readReview({ rating: 5, body: 'good' }).ok, true);
  assert.equal(readReview({ rating: 6 }).ok, false);
  assert.equal(readReview({}).ok, false);
});
test('signing again sends what accept sends, and a name is trimmed', () => {
  const who = { key: 'k', ua: 'u' }, b = { name: 'Sam Tester', payout_method: 'etransfer', payout_detail: 'sam@example.com', declares: { owner: true, not_stolen: true, signed_out: true, truthful: true } };
  const x = readAct({ action: 'sign_again', ...b }, who), y = readAct({ action: 'accept', ...b }, who);
  assert.ok(x.ok && y.ok); if (x.ok && y.ok) assert.deepEqual(x.p, y.p);
  assert.equal(readName({ name: '  Sam Tester ' }), 'Sam Tester');
  assert.equal(readName({ name: 7 }), '');
});
