import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const run = (platform: string) => spawnSync(process.execPath, ['scripts/check-submit.mjs', platform], { encoding: 'utf8' });
test('a submit to the App Store stops with a clear message while eas.json holds the placeholder', () => {
  const id = JSON.parse(readFileSync('eas.json', 'utf8')).submit.production.ios.ascAppId as string;
  const r = run('all');
  if (/^[0-9]{6,15}$/.test(id)) { assert.equal(r.status, 0); return; }
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Apple ID \(App Information, a number\)/);
  assert.equal(run('android').status, 0, 'Google Play does not need the number');
});
test('the workflow asks before it builds', () => {
  const y = readFileSync('../../.github/workflows/apps-native.yml', 'utf8');
  assert.ok(y.indexOf('scripts/check-submit.mjs') > 0 && y.indexOf('scripts/check-submit.mjs') < y.indexOf('eas-cli build'));
});
