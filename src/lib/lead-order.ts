/** Leads as Sales work them (platform REQ-046): the hottest first, and of two as hot the newest. */
export const hottestFirst = <T extends { intent_score?: unknown; created_at?: unknown }>(rows: readonly T[]): T[] =>
  [...rows].sort((a, b) => Number(b.intent_score ?? 0) - Number(a.intent_score ?? 0) || String(b.created_at).localeCompare(String(a.created_at)));
