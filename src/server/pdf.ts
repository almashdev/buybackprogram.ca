import 'server-only';

// A small PDF writer for the certified copy of a signed bill of sale: text pages in Helvetica, nothing else. It is here
// because the copy must be byte-for-byte reproducible from the signed text, with no browser and no heavy library.
const W = 612, H = 792, M = 64, SIZE = 10.5, LEAD = 15, MAX = 92;
const esc = (s: string) => s.replace(/[^\x20-\x7e]/g, (c) => ({ '’': "'", '‘': "'", '“': '"', '”': '"', 'é': 'e', 'è': 'e', 'à': 'a', 'ç': 'c' })[c] ?? '?').replace(/([\\()])/g, '\\$1');
function wrap(text: string): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/)) {
      if (line && (line + ' ' + word).length > MAX) { out.push(line); line = word; } else line = line ? `${line} ${word}` : word;
    }
    out.push(line);
  }
  return out;
}
export function textPdf(title: string, body: string, footer: string[]): Uint8Array {
  const lines = wrap(body), perPage = Math.floor((H - 2 * M - 70) / LEAD);
  const pages: string[][] = [];
  for (let i = 0; i < lines.length; i += perPage) pages.push(lines.slice(i, i + perPage));
  const objs: string[] = [];
  const add = (s: string) => { objs.push(s); return objs.length; };
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const bold = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const pagesId = objs.length + 1 + pages.length * 2;
  const kids: number[] = [];
  pages.forEach((pl, n) => {
    let c = `BT /F2 15 Tf ${M} ${H - M} Td (${esc(title)}) Tj ET\nBT /F1 ${SIZE} Tf ${LEAD} TL ${M} ${H - M - 34} Td\n`;
    for (const l of pl) c += `(${esc(l)}) Tj T*\n`;
    c += 'ET\n';
    footer.forEach((f, i) => { c += `BT /F1 7.5 Tf ${M} ${M - 8 - i * 10} Td (${esc(f)}) Tj ET\n`; });
    c += `BT /F1 7.5 Tf ${W - M - 50} ${M - 8} Td (Page ${n + 1} of ${pages.length}) Tj ET\n`;
    const content = add(`<< /Length ${Buffer.byteLength(c, 'latin1')} >>\nstream\n${c}endstream`);
    kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${font} 0 R /F2 ${bold} 0 R >> >> /Contents ${content} 0 R >>`));
  });
  add(`<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`);
  const catalog = add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => { offsets.push(Buffer.byteLength(out, 'latin1')); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(out, 'latin1'));
}
