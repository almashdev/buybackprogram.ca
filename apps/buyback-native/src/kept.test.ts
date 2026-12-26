import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KEEP, STRIP } from './kept.ts';

const kept = (p: string) => KEEP.some((k) => k.test(p));
test('the public pages and my own sales stay on the phone', () => { for (const p of ['/catalogue', '/public/site', '/page?path=%2Fsell%2Fiphone-13', '/seller/home', '/seller/sales/1f']) assert.ok(kept(p), p); });
test('payouts, codes, private links, chat, investors and staff do not', () => {
  for (const p of ['/seller/profile', '/seller/rewards', '/seller/updates', '/seller/sales/1f/files', '/seller/by-link/ab', '/seller/by-link/ab/slip', '/seller/request/ab', '/seller/link/ab?p=reset', '/seller/partner/ab', '/self-test/ab', '/chat/ab', '/page?path=%2Fcertificate%2FAB12',
    '/staff/me', '/staff/today', '/staff/intake', '/staff/devices/1f/test', '/admin/overview', '/investor/home', '/search?q=x']) assert.ok(!kept(p), p);
});
test('a kept sale has no private link and nothing to sign', () => { for (const k of ['link', 'open', 'accept', 'final', 'id_card', 'messages']) assert.ok(STRIP.test(k), k); for (const k of ['links', 'title', 'now', 'rows']) assert.ok(!STRIP.test(k), k); });
