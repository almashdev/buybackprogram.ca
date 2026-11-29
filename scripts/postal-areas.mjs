#!/usr/bin/env node
// Loads the postal area table (first three characters of a postal code to its main town) from a CSV with the header
// fsa,city,province, for example the Statistics Canada forward sortation area list joined to place names.
//   DATABASE_URL=... node scripts/postal-areas.mjs path/to/fsa.csv
// All rows or none; a row with a malformed code, an empty town or a province that does not match the code's first
// letter is reported and the load stops.
import { readFileSync } from 'node:fs';
import postgres from 'postgres';

const file = process.argv[2];
if (!file || !process.env.DATABASE_URL) { console.error('usage: DATABASE_URL=... node scripts/postal-areas.mjs file.csv'); process.exit(2); }
const FIRST = { A: ['NL'], B: ['NS'], C: ['PE'], E: ['NB'], G: ['QC'], H: ['QC'], J: ['QC'], K: ['ON'], L: ['ON'], M: ['ON'], N: ['ON'], P: ['ON'], R: ['MB'], S: ['SK'], T: ['AB'], V: ['BC'], X: ['NT', 'NU'], Y: ['YT'] };
const lines = readFileSync(file, 'utf8').split(/\r?\n/).filter((l) => l.trim());
const head = lines.shift()?.toLowerCase().split(',').map((h) => h.trim());
if (head?.join(',') !== 'fsa,city,province') { console.error('the first row must be: fsa,city,province'); process.exit(1); }
const rows = [], bad = [];
for (const [i, l] of lines.entries()) {
  const m = /^\s*"?([A-Za-z]\d[A-Za-z])"?\s*,\s*"?([^",]{2,80})"?\s*,\s*"?([A-Za-z]{2})"?\s*$/.exec(l);
  const fsa = m?.[1]?.toUpperCase(), prov = m?.[3]?.toUpperCase();
  if (!m || !FIRST[fsa[0]]?.includes(prov)) { bad.push(i + 2); continue; }
  rows.push({ fsa, city: m[2].trim(), province: prov });
}
if (bad.length) { console.error(`rows not loaded (line numbers): ${bad.slice(0, 20).join(', ')}${bad.length > 20 ? ' and more' : ''}`); process.exit(1); }
const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => undefined });
await sql.begin(async (t) => { for (let i = 0; i < rows.length; i += 500) await t`insert into app.postal_area ${t(rows.slice(i, i + 500))} on conflict (fsa) do update set city = excluded.city, province = excluded.province`; });
console.log(`postal areas: ${rows.length} loaded`);
await sql.end();
