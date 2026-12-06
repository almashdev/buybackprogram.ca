// How BuyBack renders the @almash/ledger templates (@almash/kit/ledger). One place, used by the migration writer and by the
// test that keeps the migration equal to the package. Only the core functions are rendered: BuyBack keeps its own
// posting for payouts, corrections, shop sales, commissions, tips and expenses (see docs/changes/2026-11-20-ledger-package.md).
export const LEDGER_PARAMS = {
  TZ: 'America/Toronto', STAFF_TABLE: 'app.staff', PARTY_TABLE: 'app.ledger_parties', PAYABLE_CODE: '2000', PAYABLE_NAME: 'Seller payouts payable',
  CURRENCY_SQL: "'CAD'::text", TO_BASE_SQL: 'p_cents', ACCOUNTING_URL: '/staff/accounting',
};
export const BEGIN = '-- >>> @almash/ledger (rendered, do not edit by hand)';
export const END = '-- <<< @almash/ledger';
export async function ledgerSql() {
  const { render, LEDGER_VERSION } = await import('../node_modules/@almash/kit/bin/ledger-render.mjs');
  const opt = { only: ['functions'], replace: true };
  return { version: LEDGER_VERSION, sql: render('core', LEDGER_PARAMS, opt) };
}
