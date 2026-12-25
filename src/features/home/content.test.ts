import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { checkMeta } from '@almash/kit/src/seo/meta.ts';
import { an, payoutShort, businessBenefits, faqAnswer, faqPage, faqs, howItWorks, whyUs } from './content.ts';

const facts = { site_name: 'BuyBack Program', site_email: 'sales@example.test', site_phone: '+15550100100', site_whatsapp: '', site_area: 'Toronto and the GTA', company_address: '', reply_time_text: 'within 2 hours',
  payout_time_text: 'within one business day of you accepting the final offer', payout_methods_text: 'Interac e-Transfer', stats_devices_bought: 0, stats_sellers_paid: 0, dropoff_enabled: true, dropoff_area_text: 'Ontario',
  quote_valid_days: 7, bulk_threshold: 10, careers_apply_url: '', bulk_min_devices: 10, bulk_pickup_min_devices: 25, phone_box_on: true, lang_fr_on: true, events_on: true, site_call_on: true };

test('copy names only the payout methods in settings, and no unverified promise', () => {
  const all = [...howItWorks(facts), ...whyUs(facts)].map((x) => `${x.title} ${x.text}`).concat(faqs(facts).map((f) => `${f.question} ${f.answer}`), businessBenefits(facts)).join(' ');
  assert.doesNotMatch(all, /crypto|cheque|\bcash\b|same day|same-day|10,000|500\+/i);
  assert.match(all, /Interac e-Transfer/);
  assert.doesNotMatch(all, /[\u2014\u2013]/);
});
test('the FAQ keeps the eight questions of the existing site', () => assert.equal(faqs(facts).length, 8));
test('the FAQ page answers blacklisted phones, parcel insurance and what goes in the box, and promises no cover (REQ-012)', () => {
  const qa = faqPage(facts); assert.equal(new Set(qa.map((f) => f.question)).size, qa.length);
  assert.match(faqAnswer(facts, 'blacklist'), /^No\. .*lost or stolen.*payment plan.*IMEI/); assert.match(faqAnswer(facts, 'insured'), /^Our terms do not include parcel insurance/); assert.match(faqAnswer(facts, 'box'), /packing slip/);
  assert.doesNotMatch(qa.map((f) => f.answer).join(' '), /[\u2014\u2013]|we (insure|cover)|fully insured/i);
});

// Every fixed page's metadata: a title of 20 to 60 characters and a description of 70 to 160, none repeated.
test('fixed page titles and descriptions are the right length and unique', () => {
  const root = new URL('../../', import.meta.url).pathname;
  const files: string[] = [];
  const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(f)) files.push(p); } };
  walk(join(root, 'app')); walk(join(root, 'features', 'seo'));
  const seen = new Map<string, string>();
  let n = 0;
  for (const f of files) {
    for (const m of readFileSync(f, 'utf8').matchAll(/pageMeta\(SITE, \{ title: '([^'$]+)'[^}]*?description: '([^'$]+)'/g)) {
      n++;
      const problems = checkMeta({ title: m[1], description: m[2] });
      assert.deepEqual(problems, [], `${f}: ${JSON.stringify(problems)}`);
      assert.ok(!seen.has(m[1]!), `title used twice: ${m[1]}`); seen.set(m[1]!, f);
    }
  }
  assert.ok(n >= 4, `only ${n} static page metas found`);
});
test('the payout tile holds a short value, and none when it cannot be short', () => {
  assert.equal(payoutShort('within one business day of you accepting the final offer'), 'Within one business day');
  assert.equal(payoutShort('the same day'), 'The same day');
  assert.equal(payoutShort('as soon as our finance person has looked at your account'), null);
  assert.equal(payoutShort(''), null);
});
test('a or an before a model name', () => { assert.deepEqual(['iPhone 13', 'Samsung Galaxy S24', 'OnePlus 13', 'MacBook Neo'].map(an), ['an', 'a', 'an', 'a']); });
