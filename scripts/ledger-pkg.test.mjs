import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { BEGIN, END, LEDGER_PARAMS, ledgerSql } from './ledger-params.mjs';

const dir = new URL('../db/migrations/', import.meta.url);
const newest = () => readdirSync(dir).sort().reverse().find((f) => readFileSync(new URL(f, dir), 'utf8').includes(BEGIN));

// BuyBack's books run the package's SQL, not a copy that drifted: the newest migration that carries the package block
// must equal what the package renders today. A package change therefore needs a new migration here.
test('the installed ledger equals the @almash/ledger package', async () => {
  const file = newest();
  assert.ok(file, 'a migration carries the package block');
  const text = readFileSync(new URL(file, dir), 'utf8');
  const block = text.slice(text.indexOf(BEGIN) + BEGIN.length, text.indexOf(END)).trim();
  const { sql } = await ledgerSql();
  assert.equal(block, sql.trim(), `${file} differs from the package: write a new migration with the rendered SQL`);
});

// Dates are the business's own, never the server's: it runs in UTC, so an evening event would land on the next day.
test('the ledger dates entries in the business time zone, never UTC or current_date', async () => {
  assert.equal(LEDGER_PARAMS.TZ, 'America/Toronto');
  const { sql } = await ledgerSql();
  assert.match(sql, /now\(\) at time zone 'America\/Toronto'/);
  const own = readFileSync(new URL('0052_ledger.sql', dir), 'utf8') + readFileSync(new URL(newest(), dir), 'utf8');
  assert.doesNotMatch(sql + own, /current_date|current_timestamp::date|now\(\)::date|at time zone 'UTC'/i);
});
