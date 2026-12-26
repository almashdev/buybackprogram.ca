# Change record: 0136 lists you can find things in, late work on Today, calm pages (almash REQ-112)

- Lists: the portal's one Table and its card lists (Shop, ID checks, Data checks) have find, filter and sort from 8 rows on (kit `list`). The sort is kept per person in `app.list_sort` (`app.list_sorts`, `app.list_sort_save`, `POST /api/list-sort`). Reports, books and the printed dispute pack stay as they were. Sales keeps its own search over every sale, so its list has filters and the order only.
- Late work: `app.sale_late` (a label out for more than 10 days, the same days the agents use, or a drop-off day that is over) and `app.payout_late` (the rule the late mark already used). Sales and Payouts have a Late view, and Today counts exactly its rows: Late to arrive for Sales, Intake and Admin, Payouts late for Finance and Admin.
- Today: the numbers stand in named rows of at most four. "On their way" opens the Sales list with the same devices, because the Intake list leaves out sales that are not signed yet. "Amount to pay" stands under Payouts to send. To dos open stands in the title of the To do card.
- Chats: how long a chat waits has a column of its own, so the list can be filtered by status.
- Calm pages: one short line under each heading. `npm run lint` runs the kit's density check with no baseline.
- Jobs: the minute tick spreads its jobs by the business's name. Errors: the message says which part of the site failed.
- Test: `db/tests/99_zzz_list_sorts_late.sql`, `db/tests/02_security.sql`, `tests/e2e/lists.spec.ts`. Undo: put the previous site version back; the table and the functions may stay.

## For staff
- Find, filter and sort every list. Your order is remembered.
- Today counts what is late.
