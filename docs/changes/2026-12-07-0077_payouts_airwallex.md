# 0077 seller payouts by direct deposit through Airwallex (Almash REQ-088)

BuyBack keeps its own payout ledger, so the kit's payout SQL template does not apply as is; this migration gives
`app.payout` the contract the kit job calls (`payout_awx_due`, `payout_awx_claim`, `payout_awx_beneficiary`,
`payout_awx_result`), run by `runAirwallexPayouts` from `src/integrations/payouts` on the tick (every 5 minutes).

- Tables `app.payout_switch` and `app.payout_bank` (the kit's), the bank account per seller, account number encrypted by
  the server (`@almash/kit/security` field crypto, `FIELD_KEY_1`), last four shown. Admin verifies by phone (To-do).
- Payout method `bank` ("direct deposit to your bank account") while the switch is on and setting `payout_bank_enabled`.
- `payout_awx_queue` (Finance or Admin): ready payout, approved when over the limit, verified account, switch on, no blocker.
- PAID at Airwallex: `payout_send` runs as the staff member who queued it with reference `Airwallex <transfer>`.
- Guards: no hand send or fail while on Airwallex; a refused or failed transfer comes off with the reason and an urgent
  alert; a changed bank account takes unclaimed payouts off and refuses claimed ones at the claim; `payout_awx_release`
  (Admin, after checking Airwallex for the request id); no key on the server turns the switch off; deleting an account
  erases its bank accounts.
- Tests: `db/tests/99_payouts_airwallex.sql`.
