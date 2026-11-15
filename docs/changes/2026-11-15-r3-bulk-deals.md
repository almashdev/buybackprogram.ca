# Bulk business deals (migrations 0031, 0032)

Migration `db/migrations/0031_bulk_deals.sql`, DB test `db/tests/26_bulk_deals.sql`, guides in `0032_learn_content.sql`. From the CarmaCars supply-side rows (owner application, add items in a list, on-screen agreement, owner statements), adapted to companies selling a fleet of devices.

| Part | What changed |
| --- | --- |
| Deal | `bulk_deal_create`: a business enquiry (lead kind `bulk`) becomes one sale of kind `bulk`, once, with the company, contact and the count they gave |
| Device list | `app.bulk_line` (RLS on, nothing for browser roles). `bulk_lines_import` reads a pasted list (tabs, commas or semicolons; header skipped): model by name, code or synonym, storage, condition in plain words, quantity, IMEI for a one-device line. Each line priced by `price_current` with the bulk change; a line that cannot be priced is flagged with the reason, never guessed. `bulk_line_set` fixes, hand-prices (above the table margin or with no table price: Admin only) or removes a line |
| Offer | `offer_send` routes a bulk sale to `bulk_offer_send`: every line priced, the bulk minimum met, one device row per device, one total, courier pickup from the pickup threshold. Email `bulk_offer_ready` |
| Agreement | `bulk_agreement` version 1 (draft until the lawyer approves it). `bill_of_sale_text` fills the company, the device count and a grouped list, and now trims leading blank lines. `sale_accept` records `agreement.kind = bulk_agreement` with the signer's role (required for a bulk deal); pickup gets its own to-do |
| Intake | `intake_missing` (Intake, Admin): a device not in the shipment is paid nothing and cannot be graded until cleared. Grades on bulk devices price with the bulk change |
| Statement | `bulk_statement`: every device, offered and paid, change and reason, missing, erasure record, totals, payout reference. PDF at `/sale/<token>/statement`; email `bulk_statement_ready` after the payout, also in the account under Updates |
| Staff | Door names `bulk_*` and `business_list` for Sales and Admin. Page `/staff/business` (the business inbox), the bulk card on the sale page, Start the bulk deal on the enquiry |
| Settings | `bulk_adjust_pct` 0, `bulk_offer_valid_days` 14, `bulk_lines_max` 500 (defaults to confirm) |
| Guide fix | The staff guide told staff to answer the shared line with the business name; it now says their own name only (owner rule) |
