// Unanswered desk (REQ-068, from CarmaCars 1061): how long someone has waited, in words, and the order of the list. Pure (model.test.ts).
export function waitWords(min: number): string {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return `${m} min`;
  if (m < 1440) return `${Math.floor(m / 60)} h ${m % 60} min`;
  return `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h`;
}

/** Chats first (a person is typing now), then leads; inside each, the one waiting longest first. */
export function sortUnanswered<T extends { kind: string; waiting_since: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => (Number(a.kind !== 'chat') - Number(b.kind !== 'chat')) || Date.parse(a.waiting_since) - Date.parse(b.waiting_since));
}
