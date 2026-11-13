#!/usr/bin/env node
// Set or switch the break-glass admin. Run on the server as the migrator (the web role cannot change it):
//   BREAK_GLASS_PASSWORD='...' DATABASE_URL=... node scripts/break-glass.mjs on     sets the password, makes a new authenticator secret, enables it
//   DATABASE_URL=... node scripts/break-glass.mjs off                                disables it
// The authenticator setup address is printed once; scan it and store it with the password. Nothing is written to disk.
import { randomBytes, scryptSync } from 'node:crypto';
import postgres from 'postgres';

const mode = process.argv[2];
if (!['on', 'off'].includes(mode) || !process.env.DATABASE_URL) { console.error('usage: DATABASE_URL=... [BREAK_GLASS_PASSWORD=...] node scripts/break-glass.mjs on|off'); process.exit(2); }
const sql = postgres(process.env.DATABASE_URL, { max: 1 });
if (mode === 'off') { await sql`select app.local_admin_set(null, null, false)`; console.log('break-glass: off'); }
else {
  const pw = process.env.BREAK_GLASS_PASSWORD ?? '';
  if (pw.length < 16) { console.error('BREAK_GLASS_PASSWORD must be at least 16 characters'); process.exit(2); }
  const salt = randomBytes(16);
  const hash = `scrypt$${salt.toString('base64url')}$${scryptSync(pw, salt, 64).toString('base64url')}`;
  const { newSecret, otpauthUri } = await import('../packages/kit/src/auth/totp.ts');
  const secret = newSecret();
  await sql`select app.local_admin_set(${hash}, ${secret}, true)`;
  console.log('break-glass: on. Add this to an authenticator app, then clear your terminal:');
  console.log(otpauthUri(secret, 'local-admin', 'BuyBack Program'));
}
await sql.end();
