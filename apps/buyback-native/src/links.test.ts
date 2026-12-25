import test from 'node:test';
import assert from 'node:assert/strict';
import { appPath, isSignInReturn } from './links.ts';

test('our links and alert paths open in the app, other addresses never do', () => {
  assert.equal(appPath('https://buybackprogram.ca/sale/abc?x=1'), '/sale/abc?x=1'); assert.equal(appPath('buyback://test/12'), '/test/12'); assert.equal(appPath('/staff/leads/9'), '/staff/leads/9');
  assert.equal(appPath('https://buybackprogram.ca.evil.test/sale/abc'), null); assert.equal(appPath('//evil.test/x'), null); assert.equal(appPath('https://evil.test/'), null);
  const back = `https://buybackprogram.ca/app/account-callback?code=${'c'.repeat(43)}`;
  assert.equal(appPath(back), null, 'the return of a sign-in is not a page'); assert.ok(isSignInReturn(back) && !isSignInReturn('https://buybackprogram.ca/account') && !isSignInReturn('https://evil.test/app/account-callback?code=x') && !isSignInReturn(null));
  assert.equal(appPath(`https://buybackprogram.ca/investor/in/${'a'.repeat(43)}`), `/investor/sign-in?link=${'a'.repeat(43)}`);
});
