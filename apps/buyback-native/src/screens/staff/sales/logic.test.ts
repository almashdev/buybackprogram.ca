import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cad, exact, lateLead, matches, modelPriceForm, sortUnanswered, waitWords, when, dayWords, pageProblem, typedHandle } from './logic.ts';

test('cad and waitWords match the site', () => { assert.equal(cad(125000), '$1,250'); assert.equal(cad(null), ''); assert.equal(exact(2001), '$20.01'); assert.equal(exact(2000), '$20'); assert.equal(waitWords(5), '5 min'); assert.equal(waitWords(125), '2 h 5 min'); assert.equal(waitWords(1500), '1 d 1 h'); });
test('when is Toronto time', () => { assert.match(when('2026-12-07T19:30:00Z'), /Dec/); assert.equal(when(null), ''); assert.equal(when('nope'), ''); });
test('chats sort before leads, longest wait first', () => {
  const r = sortUnanswered([{ kind: 'lead', waiting_since: '2026-01-01T00:00:00Z' }, { kind: 'chat', waiting_since: '2026-01-02T00:00:00Z' }, { kind: 'chat', waiting_since: '2026-01-01T00:00:00Z' }]);
  assert.deepEqual(r.map((x) => x.kind + x.waiting_since.slice(8, 10)), ['chat01', 'chat02', 'lead01']);
});
test('search and late', () => { assert.ok(matches(['iPhone 13'], 'phone')); assert.ok(!matches(['a'], 'b')); assert.ok(lateLead({ status: 'new', first_reply_at: null, first_reply_due_at: '2020-01-01' })); assert.ok(!lateLead({ status: 'won', first_reply_at: null, first_reply_due_at: '2020-01-01' })); });
test('the price form of a model shows only what has no price yet', () => {
  const a = { fields: ['c_256gb_like_new', 'c_256gb_good', 'c_1tb_good'].map((k) => ({ k })) };
  assert.deepEqual(modelPriceForm(a, { left: [{ storage: '256GB', conditions: ['like-new'] }, { storage: '1TB', conditions: ['good'] }] }).fields.map((f) => f.k), ['c_256gb_like_new', 'c_1tb_good']);
});
test('dates inside a sentence are in words', () => { assert.equal(dayWords('For 2026-11-01 to 2026-11-28.'), 'For Nov 1, 2026 to Nov 28, 2026.'); });
test('my page: the address is cleaned as it is typed, and a save says what is wrong', () => {
  assert.equal(typedHandle('Zoé  Lee!'), 'zoe-lee-'); assert.equal(typedHandle('--a'), 'a');
  const f = { name: 'Zoe', handle: 'zoe-lee', items: ['a', 'b'] };
  assert.equal(pageProblem(f, 10), null); assert.equal(pageProblem(f, null), null);
  assert.match(pageProblem({ ...f, name: ' ' }, 10) ?? '', /name/); assert.match(pageProblem({ ...f, handle: 'ab' }, 10) ?? '', /3 to 30/); assert.equal(pageProblem(f, 1), 'Your plan shows up to 1. Take off 1.');
});
