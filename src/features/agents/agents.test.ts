import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { AgentOverview } from '@almash/kit/agents';
import { agentsPage as adminPage } from '../mobile/modules/admin-pages.ts';
import { SPECIAL } from '../mobile/modules/admin-shape.ts';
import { agentsPage as staffPage } from '../mobile/modules/staff-ops-pages.ts';
import { ACTIONS, shapeAction } from '../mobile/modules/staff-ops-shape.ts';

const role = (r: string, enabled: boolean) => ({ role: r, label: r, enabled, has_key: true, preview_only: r === 'admin', note: null, tools: 20, waiting: 2, academy: { sections: 3, passed: 3, trained: true }, done_7d: 1, handed_back_7d: 0, failed_7d: 0 });
const d: AgentOverview = { admin: true, roles: [role('admin', false), role('sales', true)], items: [
  { id: '123e4567-e89b-42d3-a456-426614174000', number: 'AG-1001', role: 'sales', source: 'staff', title: 'Look up a sale', status: 'queued', outcome: null, created_at: '2026-12-24T15:00:00Z', finished_at: null, asked_by: 'Staff One', calls: [] },
  { id: '123e4567-e89b-42d3-a456-426614174001', number: 'AG-1002', role: 'sales', source: 'inbox', title: 'A chat', status: 'handed_back', outcome: 'Call the seller.', created_at: '2026-12-24T15:00:00Z', finished_at: null, asked_by: null, calls: [] }],
  did: [{ id: '12', at: '2026-12-24T15:00:00Z', number: 'AG-1', role: 'sales', tool: 'lead_lost', label: 'Sam', path: null, before: { status: 'new' }, after: { status: 'lost' }, why: null, undone: null }, { id: '13', at: '2026-12-24T15:00:00Z', number: 'AG-1', role: 'sales', tool: 'lead_lost', label: 'Sam', path: null, before: { status: 'new' }, after: { status: 'lost' }, why: 'Already sent', undone: null }] };

test('the app offers only actions the server runs', () => {
  const admin = [...JSON.stringify(adminPage(d)).matchAll(/"key":"(agent_[a-z]+)"/g)].map((m) => m[1]!);
  assert.deepEqual([...new Set(admin)].sort(), ['agent_ask', 'agent_cancel', 'agent_note', 'agent_retry', 'agent_switch', 'agent_undo']);
  assert.equal(admin.filter((k) => k === 'agent_undo').length, 1, 'no undo for what was sent');
  assert.ok(admin.every((k) => (SPECIAL as readonly string[]).includes(k)));
  const staff = [...JSON.stringify(staffPage(d)).matchAll(/"name":"(agent_[a-z]+)"/g)].map((m) => m[1]!);
  assert.deepEqual([...new Set(staff)].sort(), ['agent_ask', 'agent_cancel']);
  assert.ok(staff.every((k) => k in ACTIONS));
  assert.deepEqual(shapeAction('agent_ask', { role: 'sales', title: 'Look up a sale', on: true }), { ok: true, params: { role: 'sales', title: 'Look up a sale' } });
});
test('with no agent on, staff read who can switch one on', () => {
  const off = staffPage({ ...d, admin: false, roles: [role('sales', false)], items: [] });
  assert.match(JSON.stringify(off), /An Admin switches them on/); assert.doesNotMatch(JSON.stringify(off), /agent_ask/);
});
test('the Agents page is in both menus', () => {
  const shell = readFileSync('src/features/portal/menu.ts', 'utf8');
  assert.match(shell, /'\/staff\/agents', label: 'Agents'/); assert.match(shell, /'\/admin\/agents', label: 'Agent settings'/);
});
