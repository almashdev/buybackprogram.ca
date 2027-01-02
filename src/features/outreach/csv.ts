// A pasted or uploaded list of companies as rows for app.outreach_import_look. Pure. The database checks every row.
const NAMES: Record<string, string> = { kind: 'kind', type: 'kind', company: 'company', name: 'company', business: 'company', place: 'place', city: 'place', town: 'place', website: 'website', site: 'website', url: 'website', email: 'email', 'e-mail': 'email', address: 'email',
  page: 'found_url', 'found url': 'found_url', 'found on page': 'found_url', source: 'found_url', date: 'found_on', 'found on': 'found_on', why: 'fits', fits: 'fits', reason: 'fits', consent: 'consent_note', 'consent note': 'consent_note', 'consent date': 'consent_on', 'consent on': 'consent_on' };

/** Cells of a CSV text: commas, semicolons or tabs, quotes around a cell, a doubled quote inside one. */
export function cells(text: string): string[][] {
  const first = text.split(/\r?\n/, 1)[0] ?? '';
  const sep = [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0]!;
  const out: string[][] = []; let row: string[] = [], cell = '', quoted = false;
  const end = () => { row.push(cell.trim()); cell = ''; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && cell.trim() === '') { quoted = true; cell = ''; }
    else if (c === sep) end();
    else if (c === '\n') { end(); out.push(row); row = []; }
    else if (c !== '\r') cell += c;
  }
  end(); out.push(row);
  return out.filter((r) => r.some((x) => x !== ''));
}
export type Row = Record<string, string | boolean>;
export function companiesCsv(text: string, checked: boolean): { ok: true; rows: Row[] } | { ok: false; message: string } {
  const [head, ...lines] = cells(text.replace(/^\uFEFF/, ''));
  if (!head || !lines.length) return { ok: false, message: 'Paste the row of column names and at least one company.' };
  const keys = head.map((h) => NAMES[h.toLowerCase().replace(/[_\s]+/g, ' ')] ?? null);
  const lost = (['kind', 'company', 'place', 'email', 'fits'] as const).filter((k) => !keys.includes(k)).map((k) => (k === 'fits' ? 'why' : k));
  if (lost.length) return { ok: false, message: `The first row must name the columns. Missing: ${lost.join(', ')}.` };
  if (lines.length > 500) return { ok: false, message: 'That list is longer than 500 companies. Split it.' };
  return { ok: true, rows: lines.map((l) => { const r: Row = { no_refusal: checked }; keys.forEach((k, i) => { if (k && l[i]) r[k] = l[i]!.slice(0, 600); }); return r; }) };
}
