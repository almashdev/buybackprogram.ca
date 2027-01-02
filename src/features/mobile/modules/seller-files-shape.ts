const TOKEN = /^[0-9a-f]{32,80}$/;

export type SaleFiles = { token: string; signed: unknown; replaced?: Array<{ id: string }>; kind: string; statement?: unknown; certificate?: unknown };
/** The https links of a sale's PDFs (the site's /sale/[token]/bill-of-sale, /statement and /certificate), or null for each that does not exist yet. Null when the sale is unusable. */
export function shapeFiles(s: SaleFiles | null, origin: string): { bulk: boolean; bill: string | null; statement: string | null; certificate: string | null; /** Copies that were signed again, by id (0179). */ replaced: Record<string, string> } | null {
  if (!s || !TOKEN.test(s.token)) return null;
  const base = `${origin}/sale/${s.token}`, bulk = s.kind === 'bulk';
  return { bulk, bill: s.signed ? `${base}/bill-of-sale` : null, statement: bulk && s.statement ? `${base}/statement` : null, certificate: s.certificate ? `${base}/certificate` : null, replaced: Object.fromEntries((s.replaced ?? []).map((r) => [r.id, `${base}/bill-of-sale?copy=${r.id}`])) };
}
