// A small PDF writer for the certified copy of a signed bill of sale: text pages in Helvetica, nothing else. It is here
// because the copy must be byte-for-byte reproducible from the signed text, with no browser and no heavy library.
const W = 612, H = 792, M = 64, SIZE = 10.5, LEAD = 15, MAX = 92;
const esc = (s: string) => s.replace(/[^\x20-\x7e]/g, (c) => ({ '’': "'", '‘': "'", '“': '"', '”': '"', 'é': 'e', 'è': 'e', 'à': 'a', 'ç': 'c' })[c] ?? c.normalize('NFD').match(/^[\x20-\x7e]/)?.[0] ?? '?').replace(/([\\()])/g, '\\$1');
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
/** Pages (drawing commands, fonts /F1 Helvetica and /F2 bold) as one PDF file. */
function assemble(pages: string[]): Uint8Array {
  const objs: string[] = [];
  const add = (s: string) => { objs.push(s); return objs.length; };
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const bold = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const pagesId = objs.length + 1 + pages.length * 2;
  const kids = pages.map((c) => {
    const content = add(`<< /Length ${Buffer.byteLength(c, 'latin1')} >>\nstream\n${c}endstream`);
    return add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${font} 0 R /F2 ${bold} 0 R >> >> /Contents ${content} 0 R >>`);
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
export function textPdf(title: string, body: string, footer: string[]): Uint8Array {
  const lines = wrap(body), perPage = Math.floor((H - 2 * M - 70) / LEAD);
  const pages: string[][] = [];
  for (let i = 0; i < lines.length; i += perPage) pages.push(lines.slice(i, i + perPage));
  return assemble(pages.map((pl, n) => {
    let c = `BT /F2 15 Tf ${M} ${H - M} Td (${esc(title)}) Tj ET\nBT /F1 ${SIZE} Tf ${LEAD} TL ${M} ${H - M - 34} Td\n`;
    for (const l of pl) c += `(${esc(l)}) Tj T*\n`;
    c += 'ET\n';
    footer.forEach((f, i) => { c += `BT /F1 7.5 Tf ${M} ${M - 8 - i * 10} Td (${esc(f)}) Tj ET\n`; });
    return c + `BT /F1 7.5 Tf ${W - M - 50} ${M - 8} Td (Page ${n + 1} of ${pages.length}) Tj ET\n`;
  }));
}

/** A branded page: navy band with the wordmark, facts, a table and notes. A certificate also gets the QR code of the page that checks it. */
export interface BrandedPdf { title: string; intro: string; facts: Array<[string, string]>; head: string[]; widths: number[]; rows: string[][]; notes: string[]; check?: { url: string; text: string; qr: boolean[][] } }
export function brandedPdf(d: BrandedPdf): Uint8Array {
  const NAVY = '0.059 0.106 0.176', AMBER = '0.961 0.62 0.043', GREY = '0.294 0.333 0.388', L = 48, R = W - 48;
  const text = (x: number, y: number, s: string, size = 9.5, bold = false, rgb = NAVY) => `${rgb} rg BT /F${bold ? 2 : 1} ${size} Tf ${x} ${y} Td (${esc(s)}) Tj ET\n`;
  const rect = (x: number, y: number, w: number, h: number, rgb: string) => `${rgb} rg ${x} ${y} ${w} ${h} re f\n`;
  // Helvetica averages half its size per letter: a cell that is too long for its column goes on to a second line
  const cell = (s: string, w: number) => { const max = Math.max(4, Math.floor((w - 8) / 4.9)), out: string[] = []; let line = '';
    for (const word of s.split(' ').flatMap((x) => x.match(new RegExp(`.{1,${max}}`, 'g')) ?? [''])) { if (line && `${line} ${word}`.length > max) { out.push(line); line = word; } else line = line ? `${line} ${word}` : word; }
    return [...out, line]; };
  const at = d.widths.map((_, i) => L + d.widths.slice(0, i).reduce((a, b) => a + b, 0));
  const check = d.check, BOTTOM = check ? 150 : 84, pages: string[] = [];
  let c = '', y = 0;
  const open = () => {
    c = rect(0, H - 84, W, 84, NAVY) + rect(0, H - 88, W, 4, AMBER) + rect(L, H - 58, 30, 30, AMBER) + text(L + 9, H - 50, 'B', 18, true) + text(L + 42, H - 49, 'BuyBack', 17, true, '1 1 1') + text(L + 116, H - 49, 'Program', 17, true, AMBER);
    y = H - 124;
  };
  const header = () => { c += rect(L, y - 6, R - L, 20, '0.953 0.957 0.965'); d.head.forEach((h, i) => { c += text(at[i]! + 4, y, h, 8.5, true); }); y -= 24; };
  open();
  c += text(L, y, d.title, 22, true); y -= 24;
  for (const l of wrap(d.intro)) { c += text(L, y, l, 10, false, GREY); y -= 14; }
  y -= 10;
  for (const [k, v] of d.facts) { c += text(L, y, k, 9.5, false, GREY); for (const l of cell(v, R - L - 150)) { c += text(L + 130, y, l, 10.5, true); y -= 17; } }
  y -= 14; header();
  for (const r of d.rows) {
    const cells = r.map((s, i) => cell(s, d.widths[i]!)), h = Math.max(...cells.map((x) => x.length)) * 12 + 8;
    if (y - h < BOTTOM) { pages.push(c); open(); header(); }
    cells.forEach((ls, i) => ls.forEach((l, j) => { c += text(at[i]! + 4, y - j * 12, l, 9); }));
    y -= h; c += `0.9 0.91 0.92 RG 0.6 w ${L} ${y + 8} m ${R} ${y + 8} l S\n`;
  }
  for (const n of d.notes) for (const l of wrap(n)) { if (y < BOTTOM) { pages.push(c); open(); } c += text(L, y - 4, l, 9, false, GREY); y -= 13; }
  pages.push(c);
  const px = check ? 82 / check.qr.length : 0;
  const qr = !check ? '' : rect(L - 4, 40, 90, 90, '1 1 1') + `0 0 0 rg\n${check.qr.flatMap((row, r) => row.map((on, k) => (on ? `${(L + k * px).toFixed(2)} ${(126 - (r + 1) * px).toFixed(2)} ${(px + 0.05).toFixed(2)} ${(px + 0.05).toFixed(2)} re\n` : ''))).join('')}f\n` + text(L + 100, 108, check.text, 9.5, true) + text(L + 100, 92, check.url, 9.5);
  return assemble(pages.map((p, n) => p + qr + text(check ? L + 100 : L, 60, 'BuyBack Program, buybackprogram.ca', 8.5, false, GREY) + text(R - 52, 60, `Page ${n + 1} of ${pages.length}`, 8.5, false, GREY)));
}
