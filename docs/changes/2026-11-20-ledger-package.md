# The shared ledger package, the phone app and run-time public keys

Release: R5 part 2. Migration `db/migrations/0059_ledger_package.sql`, DB tests in `db/tests/37_ledger.sql`, `scripts/ledger-pkg.test.mjs`, `packages/ledger` tests.

**Ledger.** The `@almash/ledger` package (copied unchanged from the Ajar build) is under the books. Hybrid: BuyBack's tables, sweep and several payable accounts (sellers 2000, partners 2210, tax 2300) stay; only the package core functions are installed (`ledger_post`, `ledger_alloc`, `ledger_currency`, `ledger_base`, `ledger_report`, `d_accounting`, `d_ledger_entry`, `d_ledger_period`), with the shims `app.me()` (as `app.staff_now()`), `app.need_role()` (as `app.staff_role_now()`) and the view `app.ledger_parties` over sellers, staff and partners. `app.accounting` is overridden: trial balance, profit and loss, balance sheet, ledger and tax from the package; the payouts and journal views stay BuyBack's own. Kit-payments is not installed. Every date is Toronto's (`scripts/ledger-params.mjs`); the DB tests use `app.today_toronto()` and a new test posts a payout at 23:30 Toronto on its Toronto day. `src/features/ledger/ledger.ts` wraps the package; "Revenue" reads "Income".

**Phone app.** `apps/buyback-native` (Expo) and `/api/m/v1` (`src/features/mobile`): seller price and self-test with no account; Intake staff with a phone key (the existing API-key mechanism, role enforced by the database), the board, receive by sale code, the intake checklist. The route projects only safe fields. The CI check job type-checks the app and runs its tests; ESLint ignores `apps/**`.

**Public values.** The last build-time read (`ORIGIN` in `src/lib/site-seo.ts`) is read by name at run time. `src/lib/public-values.test.ts` guards it.
