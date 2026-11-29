# Release 2 migrations (0014 to 0019)

| Migration | What it adds | Source | Guide chapters |
|---|---|---|---|
| `0014_sales_offers` | Sellers and their sessions and links; sales, devices on a sale, the status flow with history; one offer per request; accept and sign (the bill of sale kept as signed, with its fingerprint); accept now; walk-in sales; notes and messages; payout method switches; home stats from real sales | CarmaCars 0011, 0129, 0177, 0250, 0502, 0540, 0720, 0741 and the customer sign-in rows | `docs/guides/sales-offers.md`, `docs/guides/seller-account.md` |
| `0015_intake_identity_payouts` | Document index; seller ID checks with a review queue and image purge; label and drop-off; receive by code, grade, IMEI and serial, the IMEI check; final offer and returns; the payout ledger with the Finance limit, no self-approval, corrections and day reconciliation | CarmaCars 0071, 0602, the handover and field photo features, 0012, 0970, the money ledger | `docs/guides/intake.md`, `docs/guides/payouts.md` |
| `0016_kit_upgrade_grants` | The kit 0.1.1 "fail closed and tighten grants" upgrade, then BuyBack's stricter rule again (the web role holds no table privilege outside the Search Console tables); retires the two careers settings | kit `sql/upgrade-grants.sql.tmpl` | None (plumbing) |
| `0017_sales_ops` | 37 email types; seller and staff views of a sale with limited views by role; the seller portal reads; texts through the hub gateway; sale timers (reminder, expiry back to a lead, final offer reminder, late payout alert, auto leads, close after 30 days); staff digests; nightly data health; the hub's orders, money and caller lookup on sales; Today for every role | CarmaCars 0441, 0741, 2411, the reminders engine, staff digests, the customer portal | `docs/guides/sales-offers.md` |
| `0018_door_r2` | The release 2 allow-list of the staff door and the web role's function grants | kit door template | None |
| `0019_kit_email_routing` | The kit 0.1.2 email routing upgrade: categories pick the provider (SES for transactional and staff mail, Resend for marketing only), marketing always carries its unsubscribe link, an unsubscribe stops marketing only. BuyBack's `notify`, `outbox_due`, `unsubscribe_email` and `may_market_email` follow it | kit `sql/upgrade-email-routing.sql.tmpl` | None |

Not ported, with the reason:

- The local workarounds in `0001`, `0005` and `0007` were not removed when the kit took them over: an applied migration is never edited. `0016` brings the same end state.
- The kit's upgrade template grants the web role direct table access. BuyBack keeps its stricter R1 rule (functions only) and revokes those grants at the end of `0016`. This should be discussed in the platform repository.
- The ID "read" by a vision model, and the IMEI provider adapter, belong to the compliance release (R4). In R2 a person reviews the ID on one screen and records the IMEI check result and where it was checked.
- Carrier label purchase by API: no carrier account exists yet. Staff record the tracking number of a label made in the carrier's own tool and may attach the label file.
- Kit 0.1.2 also brought `kit/esign`, `kit/payments`, signed storage links and a booking SQL template. They arrived after this release's signing, ledger and file door were built and tested, so R2 keeps its own (the bill of sale snapshot with a fingerprint, the payout ledger for money going out, `/files/<id>` behind a database check). Moving the signing onto `kit/esign` (which needs `pdf-lib`) is a follow-up to weigh; `kit/payments` is for card money coming in, which BuyBack does not have.
- New in this release and not in the inventory: the Code 39 packing slip, the small PDF writer for the certified copy (no browser, no library), payout method switches.
