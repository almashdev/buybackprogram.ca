import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

const run = (mode: string, password = '') => spawnSync(process.execPath, ['scripts/break-glass.mjs', mode], { encoding: 'utf8', env: { NODE_ENV: 'test', PATH: process.env.PATH ?? '', BREAK_GLASS_PASSWORD: password } });
test('the break-glass script prints the lines for the database, never the password', () => {
  const r = run('sql', 'a made up pass phrase');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^\\set HISTFILE \/dev\/null\nset default_transaction_read_only = off;\nselect app\.local_admin_set\('scrypt\$[\w-]+\$[\w-]+', '[A-Z2-7]+', true\);/);
  assert.match(r.stdout, /otpauth:\/\/totp\//);
  assert.ok(!r.stdout.includes('a made up pass phrase'));
});
test('a short password, or a database step with no database, stops', () => {
  assert.equal(run('sql', 'short').status, 2);
  assert.equal(run('on', 'a made up pass phrase').status, 2);
});
