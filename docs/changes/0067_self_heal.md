# 0067 Site errors, self-healing and the Admin's quiet inbox (and 0068, guides)

Ported from the reference brand's round 5 (CarmaCars release 50: `4701_r50_site_errors`, `4800_r50_self_heal`, `4801_r50_self_heal_guides`, `5051_r50_admin_email_quiet`, `5052_r50_crash_todo_groups`, `5063_r50_admin_now_cap`) through the kit 0.2.0 templates `sql/site-errors.sql.tmpl`, `sql/self-heal.sql.tmpl` and `sql/admin-email-quiet.sql.tmpl`, as they are (staff table `app.staff`, Admin `s.owner or s.role = 'admin'`). Owner rule: the site fixes its own problems from a database of fixes, and the Admin's inbox is not spammed.

## What it does

- **Site errors**: the server's own request errors (`src/instrumentation.ts`, kit `serverErrorRow`; not-found and redirect signals left out) and real browser crashes (kit `clientErrorKind` = crash, from `/api/client-error`) are kept 30 days in `app.site_error`, at most 300 an hour. Each error signature has one open To do at priority 2 (never an email). It closes by itself after 24 quiet hours (`crash_sweep`, hourly). The old browser error list (`client_error_log`) is unchanged.
- **Self-healing**: every minute the tick (`src/server/tick.ts`, kit `tickWithHeal`) reports each job's result (`app.heal_tick_report`), runs again once a job a fix asked for, then runs the engine (`app.job_heal`). What nothing fixes is escalated once: one urgent alert to each Admin, one top To do and one bug report. Server fixes are queued for `almash heal` on the Almash server (role `heal_agent`, two functions).
- **Money out**: BuyBack pays sellers. Payouts, the ledger, statements, rewards and tips match the kit's money rule (`app.heal_is_money`), so a failing payout job is escalated at once and never run again or changed automatically. `db/tests/44_self_heal.sql` checks it.
- **Admin > Self-healing** (`/admin/self-healing`, Admin menu): what needs you, what is being fixed, what was fixed this week, the fix library. Admins only: no staff role sees site health.
- **The Admin's quiet inbox**: a staff email to an Admin goes at once only for the kinds set to "at once" (the Admin digest, a failing site check, a dispute answer due, a risk hold, an approval, texts not sending), at most 3 an hour; the rest is one line in a daily email from 07:00 Toronto (`admin_digest`, BuyBack's own layout, `emails/src/emails/admin_digest.mjs`). Security, legal and payout emails always go at once. Each Admin chooses per kind under Admin > Settings, **Emails to you**. Mail to sellers, businesses and other staff is unchanged; alerts still show in the bell.

## Changed for BuyBack

- The outbox names its email in `code` (0009): a trigger fills `template` from it before the gate, and the gate takes the daily line from the email's catalogue label.
- `app.admin_digest_queue` queues the daily email through `app.notify` and marks its lines sent.
- `app.admin_digest_list` hands the tick the kit's `admin_digest_due` rows as one JSON list (the web role's `rpc` reads one value, not a table); the web role calls it instead of `admin_digest_due`.
- No table grant to the web role; the functions the site calls join the pinned list in `db/tests/02_security.sql`.
- No Helcim route here, so the reference brand's Helcim limit change does not apply.

## Not ported

- The site_errors, site_health, search_console_issues and heal_status connector tools: wait for the next connector pass.

## Tests

`db/tests/44_self_heal.sql`; the kit's `sql/tests/16_site_errors.sql`, `17_self_heal.sql`, `18_admin_email_quiet.sql`; kit unit tests `heal/heal.test.ts`, `client-error/server.test.ts`, `email/admin-digest.test.ts`.

## Guides

Admin guide: **Self-healing** and **Emails to you** (`docs/guides/src/admin.md`, migration 0068). `learn.config.json` reads the kit's heal and ui screens for their labels.
