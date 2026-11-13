# Release 1 migrations (0001 to 0013)

One record for the release's migrations. All are new; nothing existed before.

| Migration | What it adds | Source | Guide chapters |
|---|---|---|---|
| `0001_platform` | Schema marker, staff, sessions, audit log, email outbox, rate limits, live topics | kit `platform.sql.tmpl`, plus grants for the web role | None (plumbing) |
| `0002_door` | The staff door | kit `door.sql.tmpl` | None |
| `0003_signals` | Leads and visitor signals | kit `signals.sql.tmpl` | None |
| `0004_alerts` | Alerts, to-dos, activity | kit `alerts.sql.tmpl` | None |
| `0005_telephony` | Shared phone line tables, the `buyback` brand row | kit `telephony.sql.tmpl` | None |
| `0006_search_console` | Search Console tables | kit `gsc.sql.tmpl` | None |
| `0007_settings_events` | Settings, site facts, events core, legal texts; closes two kit gaps (foreign key indexes, a trigger function open to browser roles) | CarmaCars 0017, 0013 and the settings tables | `docs/guides/admin-settings.md` |
| `0008_price_table` | Device types, models, grades, prices with history, quotes, the price screen functions, the weekly review to-do | New for BuyBack (not in the inventory); quote freezing follows CarmaCars 0003 | `docs/guides/price-table.md` |
| `0009_leads_email` | Email catalogue on the outbox, lead capture, claims and timers, masking, calls first, lead hold, consent | CarmaCars 0090, 0016, 0950, 1153, 1506, 2320, 2321, 0601 | `docs/guides/leads.md` |
| `0010_visitors_ops` | Live visitors, history, to-do and alert reads, bug reports, client errors, site health, phone lookup, call scripts | CarmaCars 0060, 0086, 0118, 0235, 0433, 0460, 0462, 0800, 2720 | `docs/guides/leads.md`, `docs/guides/admin-settings.md` |
| `0011_seo_pages` | Places, carrier days, the page read with the quality gate, sitemap rows, IndexNow queue, redirects | CarmaCars 0095, 0097, 0115, 2350, 2402 | `docs/guides/admin-settings.md` |
| `0012_internal_api` | Hub read models and actions, sign-in records, break-glass, idempotency | Hub spec section 7, CarmaCars 0470 | None |
| `0013_door_r1` | The release 1 allow-list of the door | kit door | None |

Found while porting and fixed here: the kit templates grant nothing to `service_role`, so the kit's rate check would fail open for the web role (grants added in 0001 and 0005); eleven foreign keys in the telephony template had no index; `app.audit_log_no_change()` was callable by browser roles. These three belong in the kit and are reported for the platform repository.
