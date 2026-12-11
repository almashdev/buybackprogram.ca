const TOKEN = /^[0-9a-f]{32,80}$/;

export type SaleFiles = { token: string; signed: unknown; kind: string; statement?: unknown };
/** The https links of a sale's PDFs (the site's /sale/[token]/bill-of-sale and /statement), or null for each that does not exist yet. Null when the sale is unusable. */
export function shapeFiles(s: SaleFiles | null, origin: string): { bulk: boolean; bill: string | null; statement: string | null } | null {
  if (!s || !TOKEN.test(s.token)) return null;
  const base = `${origin}/sale/${s.token}`, bulk = s.kind === 'bulk';
  return { bulk, bill: s.signed ? `${base}/bill-of-sale` : null, statement: bulk && s.statement ? `${base}/statement` : null };
}
