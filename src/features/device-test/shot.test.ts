import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanValue, luhnOk, shotResult } from './shot.ts';

test('an IMEI passes only with 15 digits and the right check digit', () => {
  assert.equal(luhnOk('356938035643809'), true);
  assert.equal(luhnOk('356938035643808'), false);
  assert.equal(luhnOk('35693803564380'), false);
});
test('the IMEI screenshot gives the number, and a second IMEI when it is a real one', () => {
  assert.deepEqual(shotResult('imei_shot', { imei: '35 693803 564380 9', imei2: '490154203237518' }).value, { text: '356938035643809', imei2: '490154203237518' });
  assert.deepEqual(shotResult('imei_shot', { imei: '356938035643809', imei2: '111' }).value, { text: '356938035643809' });
});
test('an unreadable or wrong IMEI is left for staff, never trusted', () => {
  assert.equal(shotResult('imei_shot', { imei: '356938035643800' }).outcome, 'review');
  assert.equal(shotResult('imei_shot', null).outcome, 'review');
  assert.equal(shotResult('imei_shot', {}).outcome, 'review');
});
test('the battery screenshot gives health and cycles', () => {
  assert.deepEqual(shotResult('battery_shot', { health: '87%', cycles: '412' }), { outcome: 'pass', value: { number: '87', cycles: '412' }, shown: 'Battery health 87% read.' });
  assert.equal(shotResult('battery_shot', { health: '870' }).outcome, 'review');
  assert.equal(shotResult('battery_shot', { health: 'Normal' }).outcome, 'review');
});
test('answer facts are flat and short, and never a place', () => {
  assert.deepEqual(cleanValue({ accuracy: 12.3456, lat: 43.6, longitude: -79.3, ok: true, note: 'x'.repeat(300), nested: { a: 1 }, 'Bad-Key': 1 }), { accuracy: 12.35, ok: true, note: 'x'.repeat(120) });
  assert.deepEqual(cleanValue('x'), {});
  assert.deepEqual(cleanValue([1, 2]), {});
});
