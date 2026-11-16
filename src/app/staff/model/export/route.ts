import { ask, getStaff } from '@/server/staff';
import type { Fm } from '../page';

export const dynamic = 'force-dynamic';
// One sheet of the finance model as CSV (assumptions, forecast or actuals), for Finance and Admin.
const money = (c: number) => (c / 100).toFixed(2);
export async function GET(req: Request) {
  const me = await getStaff();
  if (!me || (me.role !== 'admin' && me.role !== 'finance')) return new Response('Not found', { status: 404 });
  const sheet = new URL(req.url).searchParams.get('sheet') ?? 'forecast';
  const d = await ask<Fm>('staff_read', 'finance_model');
  const rows = sheet === 'assumptions' ? [['key', 'assumption', 'unit', 'value'].join(','), ...d.assumptions.map((a) => [a.key, `"${a.label.replace(/"/g, '""')}"`, a.unit, a.unit === 'cents' ? money(a.value) : a.value].join(','))]
    : [['month', 'devices', 'paid_out', 'sales', 'costs', 'net'].join(','), ...(sheet === 'actuals' ? d.actuals : d.forecast).map((f) => [f.month, f.devices, money(f.bought_cents), money(f.sold_cents), money(f.costs_cents), money(f.net_cents)].join(','))];
  return new Response(rows.join('\n'), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="buyback-model-${sheet.replace(/[^a-z]/g, '')}.csv"`, 'cache-control': 'private, no-store' } });
}
