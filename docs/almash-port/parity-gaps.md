# Parity gaps vs CarmaCars (REQ-068), BuyBack

Owner, Dec 5: "Make sure every Almash build is just as nice if not nicer than the CarmaCars build ..." and "There's a lot of gaps, not just that. Fill them".
The route-name matrix over-reports gaps, so each row below was checked by opening the page or the code. Status: done, exists, waits for kit, not applicable.

| Area | CarmaCars | BuyBack (checked Dec 5) | Fix | Status |
|---|---|---|---|---|
| Unanswered desk | /admin/unanswered, /staff/unanswered | lead counter only, no list | `/staff/unanswered` (0070): leads without a first reply and waiting chats, late marked | done |
| Tasks desk | /admin/tasks | `/staff/todos` has add, close, snooze | none | exists |
| Messages inbox | /admin/messages | `/staff/chats` (waiting first, AI answers) plus the hub shared line | none | exists |
| Audit log | /admin/audit | `/staff/activity` (per person) | none | exists |
| Bug reports | /admin/bug-reports | "Report a bug" in `/staff/activity?bug=1`, read under `/admin/health` | none | exists |
| Live visitors, live map | /admin/live | `/staff/visitors`, `/staff/live-map` | none | exists |
| Account notifications | /account/notifications | `/account/updates` (marks read) | none | exists |
| Review page | /review | `/sale/<token>/review` | none | exists |
| Unsubscribe | page | `/unsubscribe/<token>` (GET shows the button, POST unsubscribes, List-Unsubscribe-Post) | none | exists |
| How it works page | /how-it-works | only a home section | `/how-it-works` and `/fr/comment-ca-marche`, hreflang both ways, sitemap, llms.txt, menu | done |
| French pages | i18n | home and model value pages | added how it works; more French pages follow the kit i18n | partial |
| Gift cards | /account/gift-cards | none | not applicable: BuyBack pays sellers, it sells no stored value | not applicable |
| Wallet stamp card | wallet | none | not applicable: no repeat purchase | not applicable |
| Live chat AI with hand-back, on-site search, visitor map and pulse, sounds, what's new | kit modules | chat and search exist in part | wire when the parity-kit tags land | waits for kit |
| Desk-wide search | /admin/search | none | wire with the kit search module | waits for kit |
