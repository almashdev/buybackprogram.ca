# 0100: the seller's side after the quote, and the data-wipe certificate

- **What happens now**: the sale page, the request page and the phone app open with one card: what the seller does, what we do and by when. One set of words for both (`src/features/seller/next-step.ts`), dates from the sale and the settings. The get-ready steps have ticks kept with the sale (`app.sale.ready_steps`), the label file opens from the card, and a parcel links to the carrier's own tracking page (Canada Post, Purolator, UPS, FedEx).
- **How a device was erased** is now recorded: factory reset, drive erased, or destroyed (`sale_device.wipe_method`, `wiped_at`, `wiped_by`, `wiped_role`). The old tick box said only yes or no. Devices graded through the device test were moved to factory reset; devices ticked by hand keep no method, so no certificate claims more than was recorded.
- **Certificate**: one per paid sale, only when every device we bought on it has a method (`app.wipe_certificate`, `app.wipe_view`). PDF at `/sale/<token>/certificate`; anyone checks its code at `/certificate/<code>` (noindex, rate limited; models, method and date only: no name, sale code or device number). Taking an erasure record back makes the certificate and the check stop answering at once.
- **Email** `data_wipe_certificate` is its own email, not a line in the payout email: a device is often erased after the money went out, and a promise in the payout email would then be false. When the payout is recorded and a bought device has no method, Intake gets a To do.
- A destroyed device cannot be added to the shop.
- Backward compatible: new columns, tables and functions; the grade form still accepts a save without the new field. `intake_grade` refuses the old `wiped: true` without a method, so an old open tab is asked to reload its form.
- Tests: db/tests/61_wipe_certificate.sql, src/features/seller/next-step.test.ts, src/lib/pdf.test.ts, tests/e2e/sale-flow.spec.ts. Schema marker 0100.

## For staff
- Grading asks **how the device was erased** in place of the tick box. The device test fills it in when the erased check passes.
- On a paid sale, Intake records the erasure under Devices. When the last one is saved, the seller gets the certificate by email.
- The sale page shows the certificate, its code and what it still waits for, and which get-ready steps the seller has ticked.
