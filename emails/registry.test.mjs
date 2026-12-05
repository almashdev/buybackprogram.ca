// REQ-030: the notification registry doc, the email catalogue and the code agree.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { buildAll } from './build.mjs';

const { catalogue } = await buildAll();
const codes = catalogue.map((c) => c.code);
const registry = readFileSync(new URL('../docs/notifications/registry.md', import.meta.url), 'utf8');
const rows = [...registry.matchAll(/^\| `([a-z_0-9]+)` \|/gm)].map((m) => m[1]);
const KIT = new Set(['investor_sign_in', 'investor_invite', 'investor_document_updated']);
const walk = (d) => readdirSync(d).flatMap((f) => { const p = `${d}/${f}`; return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx|sql)$/.test(f) ? [p] : []; });
const root = new URL('..', import.meta.url).pathname;
const source = [...walk(`${root}src`), ...walk(`${root}db/migrations`)].map((f) => readFileSync(f, 'utf8')).join('\n');

test('every catalogue email has a registry row', () => assert.deepEqual(codes.filter((c) => !rows.includes(c)), []));
test('every registry row has a template', () => assert.deepEqual(rows.filter((c) => !KIT.has(c) && !codes.includes(c)), []));
test('every email is queued from code or a migration', () => assert.deepEqual(codes.filter((c) => !source.includes(c)), []));
