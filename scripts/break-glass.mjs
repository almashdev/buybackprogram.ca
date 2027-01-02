#!/usr/bin/env node
// Prepare or switch the break-glass admin (docs/handoff/GO_LIVE.md, "Lost authenticator"). The web role cannot change it.
//   BREAK_GLASS_PASSWORD='...' node scripts/break-glass.mjs sql                      prints the lines to paste in `sudo almash db psql buyback`
//   BREAK_GLASS_PASSWORD='...' DATABASE_URL=... node scripts/break-glass.mjs on      the same, straight into a database, as its owner
//   DATABASE_URL=... node scripts/break-glass.mjs off                                disables it
// The authenticator setup address is printed once: scan it and store it with the password. Nothing is written to disk.
import { randomBytes, scryptSync } from 'node:crypto';
import postgres from 'postgres';

const mode = process.argv[2];
if (!['sql', 'on', 'off'].includes(mode) || (mode !== 'sql' && !process.env.DATABASE_URL)) { console.error('usage: [DATABASE_URL=...] [BREAK_GLASS_PASSWORD=...] node scripts/break-glass.mjs sql|on|off'); process.exit(2); }
const sql = mode === 'sql' ? null : postgres(process.env.DATABASE_URL, { max: 1 });
if (mode === 'off') { await sql`select app.local_admin_set(null, null, false)`; console.log('break-glass: off'); }
else {
  const pw = process.env.BREAK_GLASS_PASSWORD ?? '';
  if (pw.length < 16) { console.error('BREAK_GLASS_PASSWORD must be at least 16 characters'); process.exit(2); }
  const salt = randomBytes(16);
  const hash = `scrypt$${salt.toString('base64url')}$${scryptSync(pw, salt, 64).toString('base64url')}`;
  const { newSecret, otpauthUri } = await import('@almash/kit/src/auth/totp.ts');
  const secret = newSecret();
  if (sql) await sql`select app.local_admin_set(${hash}, ${secret}, true)`;
  else console.log(`\\set HISTFILE /dev/null\nset default_transaction_read_only = off;\nselect app.local_admin_set('${hash}', '${secret}', true);\n`);
  console.log(sql ? 'break-glass: on.' : 'Paste the three lines above in the database.');
  console.log('Add this to an authenticator app, then clear your terminal:');
  console.log(otpauthUri(secret, 'local-admin', 'BuyBack Program'));
}
await sql?.end();
