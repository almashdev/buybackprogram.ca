import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Go-live rule: no public value (the bot-check site key, the site address) is fixed when the image is built. The image is
// built once in CI with no keys, so a value the compiler inlines would be empty on the server. A public value is read by
// name at run time (env.raw('NAME'), a meta tag the page carries) when the page is drawn.
const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(p) && !/\.test\./.test(p) ? [p] : []; });
const code = (f: string) => readFileSync(f, 'utf8').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');

test('no source file names process.env.NEXT_PUBLIC_ with a dot (the compiler would inline it at build)', () => {
  assert.deepEqual(files('src').filter((f) => /process\.env\.NEXT_PUBLIC_/.test(code(f))), []);
});
test('the bot-check key reaches the form from a meta tag the server drew, never from a build constant', () => {
  assert.match(readFileSync('src/lib/client-error/DomGuard.tsx', 'utf8'), /name="bb-turnstile"/);
  assert.match(readFileSync('src/features/forms/LeadForm.tsx', 'utf8'), /meta\[name="bb-turnstile"\]/);
  assert.deepEqual(files('src').filter((f) => /process\.env\.(NEXT_PUBLIC_)?TURNSTILE/.test(code(f))), []);
});
