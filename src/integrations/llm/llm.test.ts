import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeAnswer } from './fake.ts';

const FAQ = [{ q: 'How do I get paid?', a: 'By Interac e-Transfer.', keywords: ['payment', 'paid', 'etransfer'] }, { q: 'Do you buy smartwatches?', a: 'Not at the moment.', keywords: ['watch', 'smartwatch'] }];
test('the fake answers from the closest FAQ entry', () => { assert.equal(fakeAnswer('how will I get paid for my payment?', FAQ), 'By Interac e-Transfer.'); });
test('the fake hands off when nothing matches', () => { assert.equal(fakeAnswer('can you fix my fridge', FAQ), 'NO_ANSWER'); });

// Owner rule (REQ-086): every AI call goes through the kit's AI adapter (src/integrations/llm/local.ts). No direct Anthropic or Gemini call.
import { readdirSync, readFileSync, statSync } from 'node:fs';
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = `${d}/${f}`; return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(f) ? [p] : []; });
test('no source file calls an outside AI service', () => {
  const root = new URL('../../', import.meta.url).pathname;
  const bad = walk(root).filter((f) => !f.endsWith('llm.test.ts') && /api\.anthropic\.com|generativelanguage\.googleapis|GEMINI_API_KEY|ANTHROPIC_API_KEY|LLM_PROVIDER/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(bad, []);
});
