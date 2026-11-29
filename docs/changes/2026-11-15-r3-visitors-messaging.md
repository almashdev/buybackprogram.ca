# Messaging apps, live map, call backs, greeting and address lookup (migrations 0041, 0042)

Migration `0041_visitors_messaging.sql`, guides in `0042_learn_content.sql`, DB test `32_visitors_messaging.sql`. From CarmaCars 0043, 0086, 0113, 0130, 0242, 0280, 0324, 1506 and the Meta adapter, adapted.

| Part | What changed |
| --- | --- |
| Sign-in mail and the email limit | `outbox_due` marks sign-in, password and security emails; `src/server/mail.ts` lets every other email use the daily limit less `email_signin_reserve` (25), so a seller can always get a sign-in link |
| Messaging apps | `src/integrations/meta` (signature check, parser in `src/lib/meta-parse.ts`, sender with a fake), webhook `/api/webhooks/meta`, `meta_inbound` into `app.chat` (`channel`, `external_id`), `meta_outbox` sent by the `meta` job every minute. A price question gets the table price at once; anything else goes to Sales as a waiting chat. A staff answer goes back through the app; outside `meta_reply_hours` (24) it is refused in plain words |
| Lead intent | `intent` job every 5 minutes: each new lead with a message is read once (`src/integrations/llm/intent.ts`, the model inside the allowance as feature `intent`, else the rules in `src/lib/intent-rules.ts`). The reading adds at most 35 to the score; shown on the lead page with the models the person looked at |
| Live map | `/api/t` passes Cloudflare's visitor location headers once a page view; the city and coordinates are rounded to 0.1 degree in the database. `/staff/live-map` (Sales and Admin, always dark): visitors over the towns we serve, the models each looked at, and **Take the lead** for a visitor whose lead nobody holds (also on Live visitors) |
| Phone number box | Under a quote, "Prefer a call?" (`/api/phone-box`, `phone_box`): a call-back lead in the pool with the quote attached, three a day per connection, switch `phone_box_on` |
| Greeting by name | `staff.greeting_name`, chosen on the Today page; "Good morning, Jo" in Toronto time |
| Address lookup | `postal_province` (the first letter fixes the province), `postal_area` table with the loader `scripts/postal-areas.mjs`, `town_suggest` from the place table, and `/api/address` with street suggestions from the address provider (`GOOGLE_MAPS_KEY`), each counted by `maps_take` against the usage cap (pauses at the cap). The seller's accept form fills the parts from the postal code or a picked suggestion |

Defaults (your default, confirm): 25 emails reserved for sign-in; app answers within 24 hours; map keeps a visitor 15 minutes; three call-back requests a day per connection; the intent reading adds 15 for ready, 10 for a deadline, 10 for more than one device.
