// The test database of the Simulator walk, on the Mac: the roles, the database and the dump (plain SQL with inserts).
//   node restore.mjs postgresql://postgres@127.0.0.1:5433 site.sql
import postgres from 'postgres';
const [server, file] = process.argv.slice(2); if (!/@(localhost|127\.0\.0\.1):/.test(server ?? '')) throw new Error('A local test database only.');
const on = (name) => postgres(`${server}/${name}`, { max: 1, onnotice() {} }), top = on('postgres');
for (const s of ['create role anon nologin', 'create role authenticated nologin', 'create role service_role nologin', 'create role heal_agent nologin', 'create role bb_app login', 'grant service_role to bb_app', 'create database bb_sim', 'grant connect on database bb_sim to bb_app']) await top.unsafe(s);
await top.end(); const sql = on('bb_sim'); await sql.file(file).simple();
await sql.unsafe('reset all'); console.log('sales in the test database:', (await sql.unsafe('select count(*)::int n from app.sale'))[0].n); await sql.end();
