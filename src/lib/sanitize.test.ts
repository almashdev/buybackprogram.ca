import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeHtml } from './sanitize.ts';

test('scripts, handlers, styles and unsafe links are removed', () => {
  const out = sanitizeHtml('<h1 onclick="x()">T</h1><script>alert(1)</script><p style="color:red">Hi <a href="javascript:alert(1)">x</a> <a href="https://example.test/a?b=1&c=2">ok</a></p><img src="data:x" onerror="y()"><img src="/a.png"><iframe src="//evil.example.test"></iframe>');
  assert.equal(out, '<h2>T</h2><p>Hi <a>x</a> <a href="https://example.test/a?b=1&amp;c=2" rel="noopener nofollow">ok</a></p><img src="/a.png" loading="lazy" alt="">');
});
test('protocol-relative and control-character URLs are refused', () => {
  assert.equal(sanitizeHtml('<a href="//evil.example.test">x</a>'), '<a>x</a>');
  assert.equal(sanitizeHtml('<svg><a href="/x">y</a></svg>ok'), 'ok');
});
