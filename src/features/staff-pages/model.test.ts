import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cnameTarget, foreignHost, pageCards, pageChoices, pageMetaOf } from './model.ts';

const cat = { types: [{ id: 'iphone', name: 'iPhone', plural: 'iPhones', models: [{ slug: 'iphone-13', name: 'iPhone 13', storages: ['128GB'], top_cents: 30500 }, { slug: 'iphone-6', name: 'iPhone 6', storages: [], top_cents: null }] }] };
test('a page shows the live price, or "ask us" when we have none', () => {
  assert.deepEqual(pageCards(cat, ['model:iphone-6', 'model:gone', 'type:iphone', 'model:iphone-13']).map((c) => [c.title, c.note, c.href]),
    [['iPhone 6', 'Ask us for a price', '/sell/iphone-6'], ['iPhones', 'Up to $305 today', '/sell-iphone'], ['iPhone 13', 'Up to $305 today', '/sell/iphone-13']]);
  assert.equal(pageChoices(cat, 'https://example.test', 'jo-lee')[1]!.href, 'https://example.test/sell/iphone-13?via=jo-lee');
});
test('only a public name that is not ours can be somebody\'s own domain', () => {
  const ours = ['buybackprogram.ca'];
  for (const h of ['buybackprogram.ca', 'www.buybackprogram.ca', 'localhost:3000', '10.0.0.2', 'buyback-web:3000', 'x.internal', '', null]) assert.equal(foreignHost(h, ours), null, String(h));
  assert.equal(foreignHost('WWW.Example.com:443', ours), 'www.example.com');
  assert.equal(cnameTarget('https://buybackprogram.ca'), 'sites.buybackprogram.ca');
});
test('every page has a title of 20 to 60 letters and a description of 70 to 160', () => {
  for (const name of ['Al', 'Jordan Lee', 'N'.repeat(60)]) for (const headline of [null, 'Hi', 'Phones and tablets bought in one visit', 'h'.repeat(100)]) for (const bio of [null, 'I buy phones.', 'word '.repeat(150)]) {
    const m = pageMetaOf({ name, headline, bio });
    assert.ok(m.title.length >= 20 && m.title.length <= 60, m.title); assert.ok(m.description.length >= 70 && m.description.length <= 160, `${m.description.length} ${m.description}`);
  }
});
