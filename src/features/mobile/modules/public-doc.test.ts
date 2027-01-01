import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify, cleanPath, vizBlocks, mdBlocks, htmlBlocks, leadForm, readFormId, leadBody, contactLinks, eyebrow } from './public-doc.ts';

test('classify picks the site page kinds', () => {
  assert.equal(classify('/').kind, 'home');
  assert.equal(classify('/about').kind, 'about');
  assert.equal(classify('/blog/a-post').kind, 'blog-post');
  assert.deepEqual(classify('/sell/iphone-15/toronto'), { kind: 'sell-place', a: ['iphone-15', 'toronto'] });
  assert.deepEqual(classify('/sell-iphone'), { kind: 'type-hub', a: ['iphone'] });
  assert.deepEqual(classify('/sell-iphone/toronto'), { kind: 'type', a: ['iphone', 'toronto'] });
  assert.deepEqual(classify('/worth/iphone-15/128gb/good'), { kind: 'worth', a: ['iphone-15', '128gb', 'good'] });
  assert.deepEqual(classify('/offer/iphone-15/in/toronto'), { kind: 'grid', a: ['offer', 'iphone-15', 'in', 'toronto'] });
  assert.deepEqual(classify('/business/sell-ipad/schools/toronto'), { kind: 'industry', a: ['ipad', 'schools', 'toronto'] });
  assert.equal(classify('/business/toronto').kind, 'business-place');
  assert.equal(classify('/fr/valeur/iphone-15').kind, 'fr-worth');
  assert.equal(classify('/compare/sell-vs-trade-in/iphone-15').kind, 'compare');
  assert.equal(classify('/buy/iphone-15/good').kind, 'buy');
  assert.equal(classify('/nothing/here').kind, 'catch-all');
  assert.equal(classify('/sign-in/local').kind, 'catch-all');
});
test('cleanPath refuses web addresses and odd characters', () => {
  assert.equal(cleanPath('/about?x=1'), '/about');
  assert.equal(cleanPath('//evil.test'), null);
  assert.equal(cleanPath('https://x.test'), null);
  assert.equal(cleanPath('/a b'), null);
});
test('vizBlocks keeps heading, figures, text, chart, table and links', () => {
  const b = vizBlocks({ id: 'x', heading: 'Prices', paras: ['One'], stats: [{ value: '5', unit: 'days', label: 'Held' }], chart: { caption: 'Top', bars: [{ label: '128GB', value: 1, text: '$100' }] }, table: { head: ['a'], rows: [['b']] }, links: [{ href: '/devices', label: 'Devices' }] });
  assert.deepEqual(b.map((x) => x.t), ['h2', 'stat', 'p', 'p', 'list', 'table', 'links']);
  assert.deepEqual((b[1] as { items: unknown }).items, [{ label: 'Held', value: '5 days' }]);
});
test('mdBlocks reads headings, steps, bullets, notes, tables and site links', () => {
  const md = '## Title\n\nSee [the guide](/guides/x) and **bold**.\n\n1. One\n2. Two\n\n- a\n- b\n\n> Tip: be quick\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n\n![Shot](/img/x.jpg "phone")';
  const b = mdBlocks(md, 'https://x.test');
  assert.deepEqual(b.map((x) => x.t), ['h2', 'p', 'links', 'steps', 'list', 'note', 'table', 'image']);
  assert.equal((b[1] as { text: string }).text, 'See the guide and bold.');
  assert.equal((b[7] as { url: string }).url, 'https://x.test/img/x.jpg');
});
test('htmlBlocks strips tags', () => {
  const b = htmlBlocks('<h2>Hi &amp; bye</h2><p>One <a href="https://x.test">link</a></p><ul><li>a</li></ul>', 'https://x.test');
  assert.deepEqual(b, [{ t: 'h2', text: 'Hi & bye' }, { t: 'p', text: 'One link' }, { t: 'list', items: ['a'] }]);
});
test('lead form fields follow the site', () => {
  const f = leadForm('bulk');
  assert.ok(f.fields.some((x) => x.name === 'company' && x.required));
  assert.equal(leadForm('buy', { item: 's1001'.toUpperCase() }).id, 'buy:S1001');
  assert.equal(leadForm('sell', { dropoff: false }).fields.find((x) => x.name === 'route')?.options?.length, 1);
  assert.equal(eyebrow('A', 'B'), 'A\nB');
});
test('form ids and bodies are checked', () => {
  assert.deepEqual(readFormId('buy:s1001'), { kind: 'buy', item: 'S1001' });
  assert.deepEqual(readFormId('buy:s1001:iphone'), { kind: 'buy', item: 'S1001', pick: 'iphone' });
  assert.deepEqual(readFormId('buy:S1001:<b>'), { kind: 'buy', item: 'S1001' });
  assert.deepEqual(classify('/shop/pick/iphone'), { kind: 'shop-pick', a: ['iphone'] });
  assert.equal(readFormId('sell:S1001'), null);
  assert.equal(readFormId('nope'), null);
  const r = leadBody({ form: 'contact', values: { name: 'Pat Example', email: 'pat@example.test', message: 'Hi', consent_marketing: 'on', website: '' } });
  assert.ok(r.ok && r.raw.kind === 'contact' && r.raw.consent_marketing === true);
  assert.equal(leadBody({ form: 'x' }).ok, false);
});
test('contact lines only show what settings hold', () => {
  const d = (e: string) => e;
  assert.deepEqual(contactLinks({ site_email: '', site_phone: '', site_whatsapp: '' }, d), []);
  assert.equal(contactLinks({ site_email: 'a@example.test', site_phone: '+15550100', site_whatsapp: '15550100' }, d).length, 3);
});

test('a staff page is its own kind, and a form carries the page this phone visited', () => {
  assert.deepEqual(classify('/p/jordan-lee'), { kind: 'person', a: ['jordan-lee'] });
  const r = leadBody({ form: 'contact', values: { name: 'Test' }, path: '/', via: 'jordan-lee' });
  assert.equal(r.ok && r.raw.via, 'jordan-lee');
});
