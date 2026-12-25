# Change record: several devices in one quote, and price alerts (migrations 0102, 0103)

- **0102 quote list.** `app.quote_list` prices a list of devices from the price table; every priced line is a frozen `app.quote`, a line with no price is "ask us" and is never in the total, and a price sent by a browser is not read. `app.lead_item` holds the lines of one lead; one accept or one offer makes one sale with every device at its own price. From `bulk_threshold` devices the list goes to the business form and fills in the bulk deal. New setting: `quote_list_max` (30 lines).
- Fixed on the way: a bulk line of 1TB or 2TB was refused as "Storage size missing"; the bot check box now draws on a form that opens after the page has loaded; the large name at the foot of every email was wider than the email (1,008 pixels) and stretched it past a phone's screen, so it is now 60 pixels high, 36 on a phone.
- `POST /api/quote/list` replaces `POST /api/quote` on the site. The phone app's `/quote` stays for installed builds; new builds use `/quote/list`.
- **0103 price alerts.** `app.price_watch` is the request and its own consent record (words, time, connection key). The tick job `price_watch` (every 5 minutes) sends one `price_watch_up` email a person when a watched price is up by `price_watch_min_raise` ($10) or more, then waits `price_watch_quiet_days` (7). It ends after `price_watch_days` (180), when that device is sold, or at the stop link `/price-alerts/<token>`. `price_watch_max` (20) devices an address.
- Tests: db/tests/96_quote_list.sql, db/tests/97_price_watch.sql, src/lib/quote-list.test.ts, the app's quoteList.test.ts.

## For sellers
- Add several devices to one quote and send them in one go. Ask for an email when a price goes up.

## For staff
- A lead shows each device in the list; the offer has a price for each line. The price table shows how many people watch a model.
