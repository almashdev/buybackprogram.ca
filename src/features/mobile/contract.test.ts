import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MOBILE_ROUTES, answerJson, bearerKey, matchRoute, readAnswer, readCode, readQuote } from './contract.ts';

test('every route matches itself, and write routes are staff routes', () => {
  for (const r of MOBILE_ROUTES) {
    const path = r.path.replace(':id', 'ab12-cd34');
    const m = matchRoute(r.method, path);
    assert.equal(m?.route.path, r.path, r.path);
    if (r.write) assert.equal(r.auth, 'staff', `${r.path} writes, so it needs a staff key`);
    assert.ok(r.perMinute > 0);
  }
});
test('unknown paths, wrong methods and odd ids do not match', () => {
  assert.equal(matchRoute('GET', '/nope'), null);
  assert.equal(matchRoute('GET', '/quote'), null);
  assert.equal(matchRoute('POST', '/meta'), null);
  assert.equal(matchRoute('GET', '/self-test/../etc'), null);
  assert.equal(matchRoute('GET', `/self-test/${'a'.repeat(65)}`), null);
  assert.equal(matchRoute('GET', '/a/b/c/d/e/f'), null);
});
test('only the public routes need no key, and the staff ones never serve a seller', () => {
  const pub = MOBILE_ROUTES.filter((r) => r.auth === 'public').map((r) => r.path);
  assert.ok(pub.every((p) => ['/meta', '/catalogue', '/quote'].includes(p) || p.startsWith('/self-test/')));
  assert.ok(MOBILE_ROUTES.filter((r) => r.path.startsWith('/staff')).every((r) => r.auth === 'staff'));
});
test('the phone key is read strictly from the Authorization header', () => {
  const k = `bbk_${'0a'.repeat(32)}`;
  assert.equal(bearerKey(`Bearer ${k}`), k);
  assert.equal(bearerKey(k), null);
  assert.equal(bearerKey(`Bearer ${k}x`), null);
  assert.equal(bearerKey('Bearer bbk_short'), null);
  assert.equal(bearerKey(null), null);
});
test('a quote needs a model, storage and a known condition', () => {
  assert.equal(readQuote({ model: 'iphone-13', storage: '128GB', condition: 'good' }).ok, true);
  assert.equal(readQuote({ model: 'iphone-13', storage: '128', condition: 'good' }).ok, false);
  assert.equal(readQuote({ model: 'iphone-13', storage: '128GB', condition: 'mint' }).ok, false);
  const q = readQuote({ model: 'iphone-13', storage: '128GB', condition: 'good', quantity: 99999 });
  assert.equal(q.ok && q.v.quantity, 9999);
  assert.equal(readQuote(null).ok, false);
});
test('an answer needs an item and how it went; only the manual flag survives from the value', () => {
  assert.equal(readAnswer({ item: 'speaker', outcome: 'pass' }).ok, true);
  assert.equal(readAnswer({ item: 'speaker' }).ok, false);
  assert.equal(readAnswer({ item: 'Speaker!', outcome: 'pass' }).ok, false);
  assert.equal(readAnswer({ item: 'speaker', outcome: 'great' }).ok, false);
  const a = readAnswer({ item: 'speaker', outcome: 'pass', value: { manual: true, evil: 'x' } });
  assert.deepEqual(a.ok && a.v.value, { manual: true });
});
test('a sale code is BB- and letters or digits', () => {
  assert.equal(readCode({ code: 'bb-7k3m9q' }), 'BB-7K3M9Q');
  assert.equal(readCode({ code: 'x; drop' }), null);
  assert.equal(readCode({}), null);
});
test('a sentence that ends with a time gets one full stop', () => {
  assert.equal(answerJson({ a: 'Held until Dec 29, 3:18 p.m.. Then it ends.', b: ['9 a.m..'] }), '{"a":"Held until Dec 29, 3:18 p.m. Then it ends.","b":["9 a.m."]}');
  assert.equal(answerJson({ a: 'At 9 a.m. today.' }), '{"a":"At 9 a.m. today."}');
});
