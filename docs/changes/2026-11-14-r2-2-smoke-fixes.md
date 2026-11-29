# Release 2.2: the smoke run passes; place pages need sellers paid from the place (migration 0024)

Migration `db/migrations/0024_place_sellers_signal.sql`, DB tests `db/tests/12_email_seo.sql`, `db/tests/99_leave_clean.sql`. New here (no reference row): the five smoke failures left by release 2, each fixed at its cause.

| Smoke failure | Cause | Fix |
| --- | --- | --- |
| Staff email clash (`staff_email_key`) | The smoke signed in Admin, Sales and Intake as `admin@example.test` and the like, the addresses the database suite had already given other staff ids | The smoke's people are `smoke-<role>@example.test` |
| Emails left queued after the tick | The outbox rendered and sent 50 a tick; the suite left 124 queued, so a seller's email waited behind them. In production a busy hour would do the same | `runMail` works through a backlog in batches of 50, up to 400 a tick (`src/server/mail.ts`). The suite also clears its own unsent test mail (`99_leave_clean.sql`) |
| Payout above the Finance limit | `20_sales.sql` lowered the Finance limit to $100 and switched cheque and crypto on, and left them so | `99_leave_clean.sql` puts back every setting a test changed, from the audit log |
| Missing page store | Next.js answers every dynamic page `private, no-store`, so the Node entry never kept a programmatic page | The proxy marks a public programmatic page (plain GET, no query, no session cookie) `x-page-public: 1`; the entry stores that page and strips the mark (`server/page-store.mjs`, unit test keeps both rules equal) |
| Near-duplicate /sell and /worth pages (92% of pairs) | Every place page carried the same province facts and the whole price table; every model page carried the same grading guide | A place page needs a place-level signal before it is indexed: sellers paid from that place in 12 months (`seo_place_min_sellers`, default 3), shown on the page as a count. Place pages show the offer range and link to the one price table. The grading guide lives once on /devices; model pages link to it. The quote tool is an aside, not counted as page content. 0.8% of pairs now |

Also: "an iPhone", "an iPad" in the page questions (was "a iPhone").
