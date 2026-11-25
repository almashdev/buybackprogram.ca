# 0066 connector read tools (round 4)

From CarmaCars r50 3870 and 3871 (connector evidence reads). New door reads, each as the person whose key or connection it is:

| Tool | Door | Who |
|---|---|---|
| `comms_get` | `staff_read:cx_comms` | Sales on leads and sales they hold, Finance, Admin |
| `id_checks_list` | `staff_read:cx_id_checks` | Finance, Admin |
| `tax_records` | `staff_read:cx_tax` | Finance, Admin |
| `sale_photos` | `staff_read:cx_photos` | Sales on their sales, Intake, Finance, Admin |

Files come back as links signed for ten minutes (`src/server/connector-files.ts`, kit `storage` links with `SESSION_SECRET`), bound to the document and the person; `/api/connector/file/<document>/<person>` asks `app.document_open` again as that person. No call recordings exist (calls run through Quo in the hub). Payer matching is n/a: nobody pays BuyBack by card. Tests: `db/tests/43_connector_reads.sql`, `src/features/api-access/tools.test.ts`.
