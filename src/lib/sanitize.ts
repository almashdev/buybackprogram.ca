// Allow-list HTML cleaner for blog posts that arrive as HTML from the content feed. Anything not listed is dropped:
// scripts, styles, frames, event handlers, inline styles, and links or images that are not http(s) or site paths.
const TAGS = new Set(['p', 'br', 'hr', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'u', 'blockquote', 'code', 'pre', 'a', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'figure', 'figcaption', 'span', 'div']);
const DROP_WITH_CONTENT = /<(script|style|iframe|object|embed|form|svg|math|noscript|template)\b[\s\S]*?<\/\1\s*>/gi;
const safeUrl = (u: string) => /^(https?:\/\/|\/(?!\/)|#|mailto:)/i.test(u.trim()) && !/[\u0000-\u001f]/.test(u);
const esc = (s: string) => s.replace(/&(?!(?:[a-z]+|#\d+|#x[0-9a-f]+);)/gi, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function sanitizeHtml(html: string): string {
  const src = html.replace(DROP_WITH_CONTENT, '').replace(/<!--[\s\S]*?-->/g, '');
  return src.replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g, (m, rawTag: string, rawAttrs: string) => {
    const tag = rawTag.toLowerCase();
    // h1 belongs to the page title: a post's own h1 becomes h2
    const out = tag === 'h1' ? 'h2' : tag;
    if (!TAGS.has(out)) return '';
    if (m.startsWith('</')) return `</${out}>`;
    const attrs: string[] = [];
    for (const a of rawAttrs.matchAll(/([a-zA-Z-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
      const name = a[1]!.toLowerCase(), value = a[2] ?? a[3] ?? a[4] ?? '';
      if (out === 'a' && name === 'href' && safeUrl(value)) attrs.push(`href="${esc(value)}"`, 'rel="noopener nofollow"');
      if (out === 'img' && name === 'src' && safeUrl(value)) attrs.push(`src="${esc(value)}"`, 'loading="lazy"');
      if (out === 'img' && name === 'alt') attrs.push(`alt="${esc(value)}"`);
      if ((out === 'td' || out === 'th') && (name === 'colspan' || name === 'rowspan') && /^\d{1,2}$/.test(value)) attrs.push(`${name}="${value}"`);
    }
    if (out === 'img' && !attrs.some((x) => x.startsWith('alt='))) attrs.push('alt=""');
    if (out === 'img' && !attrs.some((x) => x.startsWith('src='))) return '';
    return `<${out}${attrs.length ? ' ' + attrs.join(' ') : ''}>`;
  });
}
