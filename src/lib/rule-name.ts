/** A staff email kind with no written label, in words: "staff_api_access" reads "API access". */
export function ruleName(r: { template: string; label: string | null }): string {
  const t = r.label ?? r.template.replace(/^staff_/, '').replace(/_/g, ' ').replace(/\bapi\b/g, 'API');
  return t.charAt(0).toUpperCase() + t.slice(1);
}
