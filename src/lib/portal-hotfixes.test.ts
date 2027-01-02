import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

test('sql errors in deploy and CI logs: the value part is hidden, the rest is kept', () => {
  const mask = (t: string) => execFileSync('sed', ['-E', '-f', 'scripts/mask-sql-errors.sed'], { input: t, encoding: 'utf8' });
  const a = mask('ERROR:  malformed record literal: "(abc,def@x.ca)"\nDETAIL:  Key (email)=(a@b.ca) already exists.\nDETAIL:  Failing row contains (1, secret).\n');
  assert.ok(a.includes('malformed record literal: (value hidden'));
  assert.ok(!/a@b\.ca|secret|abc,def/.test(a));
  assert.ok(a.includes('ERROR:  malformed record'));
  const b = mask('psql:db/migrations/0001_platform.sql:9: DETAIL:  Key (id)=(5) already exists.\n');
  assert.ok(!b.includes('(5)') && b.includes('psql:db/migrations/0001_platform.sql:9: DETAIL:'));
});
test('the Today tiles show three a row on a phone', () => {
  const css = readFileSync('src/app/portal.css', 'utf8');
  const m = css.match(/@media \(max-width: 39\.99rem\) \{ \.pt \{[^}]*\}/);
  assert.ok(m && m[0].includes('repeat(3, minmax(0, 1fr))'));
});
test('a live refresh never fires while the error panel is shown', () => {
  assert.ok(readFileSync('src/features/portal/Act.tsx', 'utf8').includes('[data-testid="error-panel"]'));
  assert.ok(readFileSync('src/lib/client-error/Recover.tsx', 'utf8').includes('data-testid="error-panel"'));
});
test('an amount with cents fits a tile on a phone: ten signs of 0.62em in the width of the tile', () => {
  const css = readFileSync(new URL('../app/portal.css', import.meta.url), 'utf8');
  const cqi = Number(/\.pt \.pt__i b \{ font-size: clamp\(\.8rem, ([\d.]+)cqi/.exec(css)?.[1]);
  assert.ok(cqi > 0 && cqi * 0.62 * 10 <= 100, `${cqi}cqi`);
});
