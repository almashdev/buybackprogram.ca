import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { kijijiSample, parseKijijiPage, robotsAllows } from './kijiji-parse.ts';

// The fixture is a hand made search page with made-up listings (no real ad), in the shape Kijiji embeds.
const html = readFileSync(new URL('./fixtures/kijiji-search.html', import.meta.url), 'utf8');
const MODELS = [{ slug: 'iphone-16', name: 'iPhone 16' }, { slug: 'iphone-16-pro', name: 'iPhone 16 Pro' }, { slug: 'iphone-16-pro-max', name: 'iPhone 16 Pro Max' }];

test('the page gives each fixed price listing once, in cents', () => {
  const l = parseKijijiPage(html);
  assert.deepEqual(l.map((x) => x.id), ['1001', '1002', '1003', '1004', '1006', '1007', '1008']);
  assert.equal(l[0]!.cents, 64000);
});
test('a page with no embedded data or broken data gives nothing', () => {
  assert.deepEqual(parseKijijiPage('<html><body>nothing</body></html>'), []);
  assert.deepEqual(parseKijijiPage('<script id="__NEXT_DATA__" type="application/json">{bad</script>'), []);
});
test('clean listings become samples, the rest are dropped', () => {
  const s = parseKijijiPage(html).map((l) => kijijiSample(l, MODELS));
  assert.deepEqual(s[0], { model: 'iphone-16', storage: '128GB', condition: 'good', priceCents: 64000, ref: 'kijiji-1001' });
  assert.deepEqual(s[1], { model: 'iphone-16-pro-max', storage: '256GB', condition: 'like-new', priceCents: 98000, ref: 'kijiji-1002' });
  assert.equal(s[2]?.model, 'iphone-16-pro');
  assert.equal(s[2]?.condition, 'fair');
  assert.equal(s[3], null, 'a sealed new phone is not a used price');
  assert.equal(s[4], null, 'a case bundle');
  assert.equal(s[5], null, 'a model we do not list here');
  assert.equal(s[6], null, 'for parts');
});
test('robots.txt: the longest rule wins and the named agent group beats *', () => {
  const txt = 'User-agent: *\nDisallow: /b-cell-phone/\nAllow: /b-cell-phone/canada/\n\nUser-agent: pricesamplebot\nDisallow: /private/\n';
  assert.equal(robotsAllows(txt, 'PriceSampleBot/1.0 (+https://example.test)', '/b-cell-phone/canada/iphone-16/k0c760l0'), true);
  assert.equal(robotsAllows(txt, 'PriceSampleBot/1.0', '/private/x'), false);
  assert.equal(robotsAllows(txt, 'OtherBot/1.0', '/b-cell-phone/ontario/x'), false);
  assert.equal(robotsAllows(txt, 'OtherBot/1.0', '/b-cell-phone/canada/x'), true);
  assert.equal(robotsAllows('User-agent: *\nDisallow: /\n', 'PriceSampleBot/1.0', '/anything'), false);
  assert.equal(robotsAllows('', 'PriceSampleBot/1.0', '/anything'), true);
});

const L = (title: string, description: string, cents = 64000) => ({ id: '9001', title, description, cents });
test('a price outside $10 to $5,000 is dropped', () => {
  assert.equal(kijijiSample(L('iPhone 16 128GB', '', 999), MODELS), null);
  assert.equal(kijijiSample(L('iPhone 16 128GB', '', 500001), MODELS), null);
  assert.equal(kijijiSample(L('iPhone 16 128GB', '', 1000), MODELS)?.priceCents, 1000);
});
test('skip words in the description drop the listing, unless negated', () => {
  assert.equal(kijijiSample(L('iPhone 16 128GB', 'Sold for parts, cracked screen'), MODELS), null);
  assert.equal(kijijiSample(L('iPhone 16 128GB', 'icloud locked'), MODELS), null);
  assert.equal(kijijiSample(L('iPhone 16 128GB', 'Broken speaker'), MODELS), null);
  assert.equal(kijijiSample(L('iPhone 16 128GB', 'Unlocked, not locked to any carrier, no cracks, not broken. Please read the photos.'), MODELS)?.condition, 'good');
});
test('fair needs the phone to be fair: no scratches and a fair price are not fair condition', () => {
  assert.equal(kijijiSample(L('iPhone 16 128GB', 'No scratches at all'), MODELS)?.condition, 'good');
  assert.equal(kijijiSample(L('iPhone 16 128GB', 'Fair price, firm'), MODELS)?.condition, 'good');
  assert.equal(kijijiSample(L('iPhone 16 128GB', 'Asking a fair price'), MODELS)?.condition, 'good');
  assert.equal(kijijiSample(L('iPhone 16 128GB', 'Fair condition, some wear'), MODELS)?.condition, 'fair');
  assert.equal(kijijiSample(L('iPhone 16 128GB', 'Light scratches on the back'), MODELS)?.condition, 'fair');
});
test('storage reads 1TB and 2TB', () => {
  assert.equal(kijijiSample(L('iPhone 16 Pro 1TB', ''), MODELS)?.storage, '1TB');
  assert.equal(kijijiSample(L('iPhone 16 Pro Max 2 TB', ''), MODELS)?.storage, '2TB');
});
