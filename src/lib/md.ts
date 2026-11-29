// A small Markdown reader for the hand-written guides: headings (## and ###), paragraphs, numbered and bulleted lists,
// and **bold**. No HTML passes through: the page renders the blocks as React elements.
export type Inline = { text: string; bold: boolean };
export type Block = { kind: 'h2' | 'h3' | 'p'; parts: Inline[] } | { kind: 'ol' | 'ul'; items: Inline[][] };
export const inline = (s: string): Inline[] => s.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((t) => (t.startsWith('**') && t.endsWith('**') ? { text: t.slice(2, -2), bold: true } : { text: t, bold: false }));
export function mdBlocks(md: string): Block[] {
  const out: Block[] = [];
  for (const chunk of md.replace(/\r/g, '').split(/\n{2,}/)) {
    const lines = chunk.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    const first = lines[0]!;
    if (first.startsWith('### ')) { out.push({ kind: 'h3', parts: inline(first.slice(4)) }); if (lines.length > 1) out.push({ kind: 'p', parts: inline(lines.slice(1).join(' ')) }); continue; }
    if (first.startsWith('## ')) { out.push({ kind: 'h2', parts: inline(first.slice(3)) }); if (lines.length > 1) out.push({ kind: 'p', parts: inline(lines.slice(1).join(' ')) }); continue; }
    if (lines.every((l) => /^\d+\.\s/.test(l))) { out.push({ kind: 'ol', items: lines.map((l) => inline(l.replace(/^\d+\.\s+/, ''))) }); continue; }
    if (lines.every((l) => /^[-*]\s/.test(l))) { out.push({ kind: 'ul', items: lines.map((l) => inline(l.replace(/^[-*]\s+/, ''))) }); continue; }
    out.push({ kind: 'p', parts: inline(lines.join(' ')) });
  }
  return out;
}
