// The site the app reads in the Simulator check of its widgets (REQ-120; .github/workflows/widget-shots.yml, and almashdev/almash
// scripts/native-widgets.mjs says what is exported here). Made-up people only. The words come from the real site code,
// src/features/mobile/glance-view.ts, so the pictures show what a person would see.
//   node scripts/sim-site.mjs prepare      before the build, in the app's folder: the app starts signed in (sim/widget-entry.ts)
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

const MODELS = ['iPhone 15 Pro', 'iPhone 13', 'Galaxy S23', 'iPad Air'], PHOTO = '00000000-0000-4000-8000-0000000000ff';
const at = (h) => new Date(Date.now() + h * 3600_000).toISOString(), id = (n) => `00000000-0000-4000-8000-00000000000${n}`;
const sale = (n, item, status, needs = [], more = {}) => ({ id: id(n), n: 1, item, photo: PHOTO, status, dropoff_at: null, answer_by: null, needs, ...more });
const wait = (n, what, item = null) => ({ what, id: id(n), n: 1, item, photo: item ? PHOTO : null });
const none = { waiting: 0, late: 0, first: [], groups: {}, next: [] };
const DAYS = {
  dropoff: { seller: () => ({ kind: 'seller', sales: [sale(1, 'iPhone 15 Pro', 'dropoff_booked', [], { dropoff_at: at(2) }), sale(2, 'iPhone 13', 'offered', ['offer'], { answer_by: at(20) }), sale(3, 'iPad Air', 'received')] }) },
  'final-offer': { seller: () => ({ kind: 'seller', sales: [sale(2, 'iPhone 13', 'final_offer_sent', ['final_offer'], { answer_by: at(40) }), sale(3, 'iPad Air', 'received')] }) },
  admin: { staff: () => ({ kind: 'staff', role: 'admin', waiting: 7, late: 2, first: [wait(4, 'lead'), wait(5, 'price', 'Galaxy S23'), wait(6, 'check', 'iPhone 13')], next: [{ id: id(1), n: 1, item: 'iPhone 15 Pro', photo: PHOTO, at: at(2) }],
    groups: { reply: { n: 3, late: 1, first: [wait(4, 'lead'), wait(7, 'chat')] }, offer: { n: 2, late: 0, first: [wait(5, 'price', 'Galaxy S23')] }, device: { n: 1, late: 1, first: [wait(6, 'check', 'iPhone 13')] }, payout: { n: 1, late: 0, first: [wait(8, 'approve', 'iPad Air')] } } }) },
  clear: { staff: () => ({ kind: 'staff', role: 'intake', ...none }) }
};
export const signIn = 'account';
export const menu = 'Your sales|Updates|Sell a device';
export const people = [
  { who: 'dropoff', home: 'Drop-off, iPhone 15 Pro', live: 'Drop-off, iPhone 15 Pro' },
  { who: 'final-offer', home: 'Final offer', live: 'Your final offer is ready' },
  { who: 'admin', home: 'waiting for you', live: null },
  { who: 'clear', home: 'Nothing is waiting', live: null }
];

export async function serve(port) {
  const { glanceView } = await import('../../../src/features/mobile/glance-view.ts');
  let who = people[0].who;
  const ok = (data) => ({ status: 200, body: { ok: true, data } }), no = (status, code) => ({ status, body: { ok: false, code, error: 'Not in this check.' } });
  const answer = (path) => {
    if (path === '/meta') return ok({});
    const side = /^\/(seller|staff)\/(glance|me)$/.exec(path); if (!side) return no(404, 'not_found');
    // the day belongs to one of the two; the other one's sign-in has ended
    const day = DAYS[who][side[1]]?.(); if (!day) return no(401, 'auth');
    if (side[2] === 'me') return ok(side[1] === 'staff' ? { name: 'Morgan', roles: [day.role] } : { name: 'Avery' });
    const v = glanceView(day, MODELS);
    if (v.refused.length) console.log(`::error::${who}: ${v.refused.join('; ')}`);
    return ok({ view: v.view, showing: null, seen: [] });
  };
  const server = createServer(async (q, a) => {
    let body = ''; for await (const c of q) body += c;
    const url = new URL(q.url, 'http://localhost').pathname, path = url.replace('/api/m/v1', '');
    if (url.startsWith('/shop-photo/')) { a.writeHead(200, { 'content-type': 'image/jpeg' }).end(readFileSync(new URL('sim/phone.jpg', import.meta.url))); return; }
    if (url === '/api/client-error') { console.log(`::error::the app reported ${body.slice(0, 1500)}`); a.end('{}'); return; }
    const r = answer(path);
    console.log(`${q.method} ${path.slice(0, 80)} ${r.status}`);
    a.writeHead(r.status, { 'content-type': 'application/json' }).end(JSON.stringify(r.body));
  });
  await new Promise((r) => { server.listen(port, r); });
  return { port: server.address().port, show: (w) => { who = w; }, close: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }) };
}
if (process.argv[2] === 'prepare' && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const p = JSON.parse(readFileSync('package.json', 'utf8')); p.main = 'scripts/sim/widget-entry.ts'; writeFileSync('package.json', JSON.stringify(p, null, 2));
}
