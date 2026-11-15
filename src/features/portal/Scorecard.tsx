import { Badge } from './ui';

// The scorecard rows: one measure, this month's value, the target and whether it is met.
export interface Score { name: string; role: string; month: string; mode_today: string | null; rows: Array<{ kpi: string; label: string; unit: string; target: number; value: number | null; met: boolean | null }> }
export const scoreCols = [{ head: 'Measure', cell: (r: Score['rows'][number]) => r.label }, { head: 'This month', num: true, cell: (r: Score['rows'][number]) => r.value === null ? 'no data yet' : `${r.value} ${r.unit}` },
  { head: 'Target', num: true, cell: (r: Score['rows'][number]) => `${r.target} ${r.unit}` }, { head: '', cell: (r: Score['rows'][number]) => r.met === null ? null : <Badge tone={r.met ? 'ok' : 'warm'}>{r.met ? 'on target' : 'below target'}</Badge> }];
