import assert from 'node:assert/strict';
import { test } from 'node:test';
import { people, serve } from '../apps/buyback-native/scripts/sim-site.mjs';

// The saved site of the widget check (REQ-120): the words the check looks for on the phone are the ones the site's own code writes.
test('each made-up day answers its words, for the seller or the staff member only', async () => {
  const site = await serve(0), post = async (p) => { const r = await fetch(`http://127.0.0.1:${site.port}/api/m/v1${p}`, { method: 'POST', body: '{}' }); return { status: r.status, view: (await r.json()).data?.view }; };
  try {
    for (const p of people) {
      site.show(p.who);
      const both = [await post('/seller/glance'), await post('/staff/glance')], mine = both.filter((x) => x.status === 200);
      assert.equal(mine.length, 1, p.who); assert.ok(both.some((x) => x.status === 401), p.who);
      for (const w of p.home.split('|')) assert.ok(JSON.stringify(mine[0].view.board).includes(w), `${p.who}: ${w}`);
      assert.equal(mine[0].view.live[0]?.title ?? null, p.live, p.who);
    }
    assert.equal((await post('/nowhere')).status, 404);
  } finally { await site.close(); }
});
