import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from './worker.js';

async function pass(raw, from = 'bounce-77@mail.service.example') {
  const real = globalThis.fetch; let sent;
  globalThis.fetch = async (url, o) => { sent = { url: String(url), ...JSON.parse(o.body) }; return new Response('ok'); };
  try { await worker.email({ raw: new Response(raw).body, from, to: 'hello@buybackprogram.ca', forward: async () => undefined }, { INBOUND_EMAIL_SECRET: 'local-secret' }); }
  finally { globalThis.fetch = real; }
  return sent;
}
test('the sender is the From line, not the bounce address, and the machine headers go along', async () => {
  const m = await pass('From: "Example Shop" <hello@shop.example>\r\nSubject: Weekend\r\nList-Unsubscribe: <https://shop.example/u>\r\nMessage-ID: <1@shop.example>\r\n\r\nDeals');
  assert.equal(m.from, 'hello@shop.example'); assert.equal(m.bounce, 'bounce-77@mail.service.example'); assert.equal(m.name, 'Example Shop');
  assert.deepEqual(m.headers, { 'list-unsubscribe': '<https://shop.example/u>' });
});
test('a bare address works, and with no From line the bounce address stands in', async () => {
  assert.equal((await pass('From: ana@people.example\r\nSubject: Hi\r\n\r\nHello')).from, 'ana@people.example');
  assert.equal((await pass('Subject: Hi\r\n\r\nHello', 'ana@people.example')).from, 'ana@people.example');
});
test('accents arrive whole in the subject, the name and the text', async () => {
  const m = await pass('From: =?UTF-8?Q?Zo=C3=A9_Tremblay?= <zoe@people.example>\r\nSubject: =?UTF-8?B?VMOpbMOpcGhvbmU=?=\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\nMon t=C3=A9l=C3=A9phone est cass=\r\n=C3=A9.');
  assert.equal(m.name, 'Zoé Tremblay'); assert.equal(m.subject, 'Téléphone'); assert.equal(m.text, 'Mon téléphone est cassé.');
});
test('mail in an older alphabet arrives whole too, coded or as it is', async () => {
  const head = (enc) => `From: ana@people.example\r\nSubject: =?iso-8859-1?Q?T=E9l=E9phone?=\r\nContent-Type: text/plain; charset="iso-8859-1"\r\nContent-Transfer-Encoding: ${enc}\r\n\r\n`;
  const coded = await pass(head('quoted-printable') + 'Mon t=E9l=E9phone'); assert.equal(coded.subject, 'T\u00e9l\u00e9phone'); assert.equal(coded.text, 'Mon t\u00e9l\u00e9phone');
  assert.equal((await pass(Uint8Array.from(head('8bit') + 'Mon t\u00e9l\u00e9phone', (c) => c.charCodeAt(0)))).text, 'Mon t\u00e9l\u00e9phone');
  assert.equal((await pass('From: ana@people.example\r\nSubject: Hi\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: 8bit\r\n\r\nMon t\u00e9l\u00e9phone')).text, 'Mon t\u00e9l\u00e9phone');
});
