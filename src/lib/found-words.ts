/** What staff wrote about each phone that is worth less than offered: the reason of the final offer starts with it, so nobody types it twice. */
export function foundWords(devices: ReadonlyArray<{ note?: string | null; missing?: boolean; model_name?: string; unit_cents?: number; final_unit_cents?: number | null }>): string {
  const less = devices.filter((d) => !d.missing && d.note?.trim() && (d.final_unit_cents ?? 0) < (d.unit_cents ?? 0));
  return less.map((d) => (devices.length > 1 ? `${d.model_name}: ${d.note!.trim()}` : d.note!.trim())).join('; ').slice(0, 500);
}
