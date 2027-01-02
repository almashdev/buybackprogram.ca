import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { investorEmail } from '@almash/kit/investor';
import { appChoices, plainForm, readForm, readPicked, switches, withLink, type Choice, type Choices } from './model.ts';

const row = (o: Partial<Choice>): Choice => ({ code: 'reminders', label: 'Reminders', help: 'An offer about to end.', always: false, email: true, text: false, stop: null, ...o });
const d: Choices = { to: 's•••@example.test', groups: [{ audience: 'seller', rows: [row({}), row({ code: 'money', label: 'Payouts', always: true, text: true }), row({ code: 'offers', label: 'Offers & news', email: false, text: null, stop: 'You answered STOP.' })] }] };

test('the form names every switch it showed: an empty box is off, a kind that was not shown is untouched', () => {
  const f = new FormData();
  for (const k of ['reminders.email=0', 'reminders.text=1', 'nonsense', 'x.fax=1']) f.append('shown', k);
  f.set('reminders.email', 'on'); f.set('money.email', 'on');
  assert.deepEqual(readForm(f), { reminders: { email: true, text: false } });
});
test('a page opened before an unsubscribe does not switch the rest on again: only what changed is an answer', () => {
  const f = new FormData();
  for (const k of ['offers.email=1', 'reminders.email=1']) f.append('shown', k);
  f.set('offers.email', 'on'); // still ticked on the old page
  assert.deepEqual(readForm(f), { reminders: { email: false } });
});
test('the app sends the same answers, and only switches', () => {
  assert.deepEqual(readPicked({ reminders: { text: false } }), { reminders: { text: false } });
  for (const bad of [null, [], { reminders: null }, { reminders: { fax: true } }, { reminders: { email: 'yes' } }]) assert.equal(readPicked(bad), null);
});
test('what always comes, and what another rule holds off, has no switch', () => {
  assert.deepEqual(switches(d.groups[0]!.rows[0]!).map((s) => [s.key, s.on]), [['reminders.email', true], ['reminders.text', false]]);
  assert.equal(switches(d.groups[0]!.rows[1]!).length + switches(d.groups[0]!.rows[2]!).length, 0);
  const app = appChoices(d);
  assert.deepEqual([app.choose.map((r) => r.code), app.always.map((r) => r.label)], [['reminders', 'offers'], ['Payouts']]);
});
test('the page of the email works with no script, escapes words and links to no side of the business', () => {
  const h = plainForm(d, 'color:red', 'Saved.');
  assert.match(h, /name="reminders\.email" aria-label="Reminders, email" checked/);
  assert.match(h, /Offers &amp; news/); assert.match(h, /You answered STOP/);
  assert.doesNotMatch(h, /name="money|name="offers|<script|href=/);
});
test('every email carries the link: the templates, and what the kit draws for investors', () => {
  const t = JSON.parse(readFileSync('src/emails/templates.generated.json', 'utf8')) as Record<string, { html: string; text: string }>;
  for (const [code, x] of Object.entries(t)) assert.ok(x.html.includes('href="{{choices_url}}"') && x.text.includes('{{choices_url}}'), code);
  const brand = { name: 'BuyBack Program', origin: 'https://example.test', accent: '#0F1B2D', footer: 'F' };
  for (const m of [investorEmail(brand, { kind: 'sign_in', link: 'https://example.test/x' }), investorEmail(brand, { kind: 'document_updated', name: 'Sam', title: 'Plan', section: 'Plans', version: 2, date: '2027-01-02', link: 'https://example.test/d' })]) {
    const w = withLink(m, 'https://example.test/email-choices/t');
    assert.ok(w.html.includes('/email-choices/t"') && w.text.includes('/email-choices/t') && w.html.endsWith('</html>'));
  }
});
