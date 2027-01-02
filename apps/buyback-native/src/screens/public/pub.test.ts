import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitEyebrow, anchorOf, blockAnchor, isPhoneLink, presetModel, presetSpec, presetCondition, formProblems, isRedirect, findModels, pickModels, doneLines, shortLink, keepRef, readRef, type Block } from './pub.ts';

test('eyebrow, anchors and links', () => {
  assert.deepEqual(splitEyebrow('Instant quote\nWhat is it worth?'), { eyebrow: 'Instant quote', heading: 'What is it worth?' });
  assert.equal(splitEyebrow('Plain').eyebrow, null);
  assert.equal(anchorOf('#estimator'), 'estimator');
  assert.equal(anchorOf('/faq'), null);
  assert.equal(blockAnchor({ t: 'form', id: 'bulk', fields: [], submit: '', done: '' }), 'form-bulk');
  assert.equal(blockAnchor({ t: 'form', id: 'buy:S1001', fields: [], submit: '', done: '' }), 'form-buy');
  assert.ok(isPhoneLink('tel:+15550100') && isPhoneLink('https://wa.me/15550100') && !isPhoneLink('/about') && !isPhoneLink('https://evil.test'));
  assert.ok(isRedirect({ redirect: '/x' }));
});
test('the link of a price alert fills in the storage and condition', () => {
  assert.deepEqual(presetSpec('/worth/iphone-13/128gb/like-new'), { storage: '128GB', condition: 'like-new' });
  assert.equal(presetSpec('/worth/iphone-13'), null); assert.equal(presetSpec('/sell/iphone-13/toronto'), null);
});
test('the page for a broken device starts with that condition', () => {
  assert.equal(presetCondition('/sell-broken'), 'broken'); assert.equal(presetCondition('/sell-broken#quote'), 'broken'); assert.equal(presetCondition('/worth/iphone-13'), ''); assert.equal(presetCondition('/'), '');
});
test('estimator preset', () => {
  assert.equal(presetModel('/worth/iphone-15/128gb/good'), 'iphone-15');
  assert.equal(presetModel('/sell/iphone-15/toronto'), 'iphone-15');
  assert.equal(presetModel('/about'), null);
});
test('form problems use the site words', () => {
  const f = [{ name: 'name', label: 'Your name', required: true }, { name: 'email', label: 'Email address' }, { name: 'phone', label: 'Phone number' }];
  assert.deepEqual(formProblems(f, {}), ['Your name is missing.', 'An email address or a phone number is missing.']);
  assert.deepEqual(formProblems(f, { name: 'Pat Example', phone: '555 0100' }), []);
});
test('typing a model keeps the headings that still have a match and hides the rest of the page', () => {
  const blocks: Block[] = [{ t: 'hero', title: 'Devices' }, { t: 'h2', text: 'iPhones' }, { t: 'links', items: [{ label: 'iPhone 15: up to $650', to: '/worth/iphone-15' }, { label: 'iPhone 13: up to $450', to: '/worth/iphone-13' }] }, { t: 'h2', text: 'Pixels' }, { t: 'links', items: [{ label: 'Pixel 8: ask us', to: '/worth/pixel-8' }] }, { t: 'p', text: 'x' }];
  assert.equal(findModels(blocks, ' '), blocks);
  assert.deepEqual(findModels(blocks, 'iphone15'), [{ t: 'h2', text: 'iPhones' }, { t: 'links', items: [{ label: 'iPhone 15: up to $650', to: '/worth/iphone-15' }] }]);
  assert.deepEqual(findModels(blocks, '650'), []);
});
test('a short link keeps the spelling of a product and an address', () => {
  assert.equal(shortLink('What is my iPhone 13 worth?'), 'iPhone 13'); assert.equal(shortLink('iPhone 13: sell or trade in'), 'iPhone 13: sell or trade in');
  assert.equal(shortLink('sales@example.test'), 'sales@example.test'); assert.equal(shortLink('get a quote'), 'Get a quote');
});

test('a visit to a staff page counts until its days are over', () => {
  const v = keepRef('jordan-lee', 30, 0);
  assert.equal(readRef(v, 1000), 'jordan-lee'); assert.equal(readRef(v, 31 * 86_400_000), undefined); assert.equal(readRef('x'), undefined); assert.equal(readRef(null), undefined);
});
test('the model typed in full is offered before its Pro and Max', () => {
  const m = [{ name: 'iPhone 13 Pro Max' }, { name: 'iPhone 13' }, { name: 'iPhone 14' }, { name: 'iPhone 13 Pro' }];
  assert.deepEqual(pickModels(m, ' iphone 13').map((x) => x.name), ['iPhone 13', 'iPhone 13 Pro', 'iPhone 13 Pro Max']); assert.equal(pickModels(m, ' '), m);
  const l = (label: string) => ({ label, to: '/x' });
  assert.deepEqual(findModels([{ t: 'h2', text: 'iPhones' }, { t: 'links', items: [l('iPhone 13 Pro Max: up to $600'), l('iPhone 13: up to $450')] }], 'iphone 13')[1], { t: 'links', items: [l('iPhone 13: up to $450'), l('iPhone 13 Pro Max: up to $600')] });
});
test('a confirmation by email is promised only to a person who gave one', () => {
  const done = 'Thank you. We have it.\nA confirmation is on its way to your email. A person replies soon.';
  assert.deepEqual(doneLines(done, true), done.split('\n')); assert.deepEqual(doneLines(done, false), ['Thank you. We have it.', 'A person replies soon.']);
});
