// Email preview test (owner rule): every template renders in this brand's theme and no other brand appears.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { joinDue, markTogether, TOGETHER } from '@almash/kit/email';
import { buildAll } from './build.mjs';
import { GO_ALONE } from './src/together.mjs';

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
test('emails that are due together arrive as one, with one header and footer; sign-in, money and papers go alone', () => {
  const mail = (code, to = 'dana@example.test') => ({ id: code, to, category: templates[code].category, attempts: 0, subject: samples[code].subject, text: samples[code].text, html: markTogether(samples[code].html, code, templates[code].category, GO_ALONE) });
  const alone = Object.keys(templates).filter((c) => !mail(c).html.includes(TOGETHER));
  for (const c of [...GO_ALONE, 'payout_sent', 'document_to_sign', 'account_sign_in_link']) assert.ok(alone.includes(c), `${c} goes alone`);
  for (const c of GO_ALONE) assert.ok(templates[c], `${c} is a template`);
  for (const [code, t] of Object.entries(templates)) if (t.category === 'marketing') assert.ok(alone.includes(code), `${code} goes alone`);
  const [one, ...more] = joinDue([mail('sell_request_received'), mail('offer_ready'), mail('chat_reply')]);
  assert.equal(more.length, 0);
  assert.equal(one.of.length, 3);
  assert.match(one.row.subject, /, and 2 more updates$/);
  assert.equal(one.row.html.match(/class="px foot"/g).length, 1);
  assert.equal(one.row.html.match(/<h1 /g).length, 3);
  assert.equal(joinDue([mail('offer_ready'), mail('chat_reply', 'sam@example.test')]).length, 2);
});
