# Guide me coverage

Guide me (kit `guide-me`, migration `0063_guide_me.sql`) is in the staff menu for every role and on the seller's account page. Step files are `src/features/guide-me/flows/*.json`; `src/features/guide-me/flows.test.ts` checks each one with the kit's `checkFlows` (every `data-guide` name it points at is on a live screen). Runs are kept per person (`app.guide_me_run`); an Admin reads completions and drop-off with `app.guide_me_report`.

| Who | Workflow | Step file |
|---|---|---|
| Admin, Sales | Turn a lead into an offer | `bb-make-offer.json` |
| Admin, Intake | Receive a device | `bb-receive-device.json` |
| Every staff role | Report a bug | `bb-report-bug.json` |
| Seller | Follow your sale | `bb-seller-sale.json` |

Not covered yet: inspection on the bench, Finance's payouts and ID checks, and the partner portal; they need their `data-guide` anchors next.
