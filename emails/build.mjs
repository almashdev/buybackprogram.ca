#!/usr/bin/env node
// Builds every email (ported from the CarmaCars build). Node 22, no dependencies.
//
//   node emails/build.mjs          writes src/emails/templates.generated.json (what the application sends),
//                                  emails/catalogue.json and emails/out/<code>.html (filled samples for review)
//   node emails/build.mjs --check  fails when the generated file is not current
import { readdirSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { render, renderText, usedNames } from './src/engine.mjs';
import { htmlTemplate, textTemplate } from './src/layout.mjs';
import { SAMPLES } from './src/variables.mjs';
import { GLOBALS, FROM, replyToFor } from './src/brand.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC = join(ROOT, 'src', 'emails');
const AUDIENCES = ['seller', 'staff_admin', 'staff_sales', 'staff_intake', 'staff_finance'];
const REQUIRED = ['code', 'audience', 'trigger', 'timing', 'category', 'subject', 'preheader', 'from', 'body'];

export async function buildAll() {
  const templates = {}, catalogue = [], samples = {};
  for (const file of readdirSync(SRC).filter((f) => f.endsWith('.mjs')).sort()) {
    const code = file.replace(/\.mjs$/, '');
    const email = (await import(pathToFileURL(join(SRC, file)).href)).default;
    for (const k of REQUIRED) if (email[k] === undefined || email[k] === '') throw new Error(`${code}: missing field ${k}`);
    if (email.code !== code) throw new Error(`${code}: code does not match the file name`);
    if (!AUDIENCES.includes(email.audience)) throw new Error(`${code}: unknown audience ${email.audience}`);
    if (!['transactional', 'marketing'].includes(email.category)) throw new Error(`${code}: unknown category`);
    if (!Object.values(FROM).includes(email.from)) throw new Error(`${code}: unknown from address`);
    const html = htmlTemplate(email), text = textTemplate(email);
    const values = { ...GLOBALS, ...SAMPLES };
    // strict render with the samples: a template that reads a value nobody supplies fails the build
    samples[code] = { subject: renderText(email.subject, values), html: render(html, values), text: renderText(text, values) };
    const vars = [...new Set([...usedNames(html, values), ...usedNames(email.subject, values)])].filter((n) => !(n in GLOBALS)).sort();
    templates[code] = { subject: email.subject, html, text, from: email.from, reply_to: replyToFor(email), category: email.category === 'marketing' ? 'marketing' : email.audience.startsWith('staff_') ? 'staff' : 'transactional', audience: email.audience };
    catalogue.push({ code, audience: email.audience, category: email.category, trigger: email.trigger, timing: email.timing, subject: email.subject, from: email.from, variables: vars });
  }
  return { templates, catalogue, samples };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { templates, catalogue, samples } = await buildAll();
  const outFile = join(ROOT, '..', 'src', 'emails', 'templates.generated.json');
  const next = JSON.stringify(templates, null, 1) + '\n';
  if (process.argv.includes('--check')) {
    if (!existsSync(outFile) || readFileSync(outFile, 'utf8') !== next) { console.error('emails: src/emails/templates.generated.json is not current. Run npm run emails:build.'); process.exit(1); }
    console.log(`emails: ${catalogue.length} templates current`);
  } else {
    mkdirSync(dirname(outFile), { recursive: true });
    writeFileSync(outFile, next);
    writeFileSync(join(ROOT, 'catalogue.json'), JSON.stringify(catalogue, null, 1) + '\n');
    mkdirSync(join(ROOT, 'out'), { recursive: true });
    for (const [code, s] of Object.entries(samples)) writeFileSync(join(ROOT, 'out', `${code}.html`), s.html);
    console.log(`emails: built ${catalogue.length} templates`);
  }
}
