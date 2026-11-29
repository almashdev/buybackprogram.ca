// Email preview test (owner rule): every template renders in this brand's theme and no other brand appears.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildAll } from './build.mjs';

const { templates, samples, catalogue } = await buildAll();
const OTHER_BRANDS = /carmacars|almash|zillions|cleanguys|adrunners|tokenrocket|boook|piggybank|ejar/i;
const OTHER_COLOURS = /#D0111B|#A30C14|#FF4D52/i;

test('the generated templates file is current', () => {
  assert.equal(readFileSync(new URL('../src/emails/templates.generated.json', import.meta.url), 'utf8'), JSON.stringify(templates, null, 1) + '\n');
});
test('every email renders with the BuyBack theme', () => {
  assert.ok(catalogue.length >= 12);
  for (const [code, s] of Object.entries(samples)) {
    assert.match(s.html, /BuyBack<span style="color:#F59E0B;">Program<\/span>/, `${code}: wordmark`);
    assert.match(s.html, /#0F1B2D/, `${code}: navy`);
    assert.doesNotMatch(s.html + s.text + s.subject, OTHER_BRANDS, `${code}: another brand's name`);
    assert.doesNotMatch(s.html, OTHER_COLOURS, `${code}: another brand's colours`);
    assert.doesNotMatch(s.html + s.text + s.subject, /[\u2014\u2013]/, `${code}: long dash`);
    assert.doesNotMatch(s.html + s.text, /\{\{/, `${code}: unfilled tag`);
    assert.ok(s.subject.length <= 70, `${code}: subject length`);
    assert.match(templates[code].from, /^BuyBack Program <[a-z]+@buybackprogram\.ca>$/, `${code}: sender`);
  }
});
test('marketing emails carry the unsubscribe link, staff emails say they are internal', () => {
  for (const [code, t] of Object.entries(templates)) {
    if (t.category === 'marketing') assert.match(t.html, /\{\{unsubscribe_url\}\}/, code);
    if (t.category === 'staff') assert.match(t.html, /Internal BuyBack Program notice/, code);
  }
});
