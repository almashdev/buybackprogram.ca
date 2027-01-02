# 0175: new shop devices by email, and drop-offs in a calendar

almash REQ-150. Before: a buyer who found nothing in the shop had no way to hear of the next device. A drop-off was a line in an email, so a seller typed it into a calendar by hand, and staff saw the drop-offs of today and tomorrow only.

Now:

- `app.shop_news`: one request for each address, for all kinds or some. It holds the words that were agreed to, and it is consent for these emails only. What was asked waits in `asked_kinds` until the button in our email is pressed (`shop_news_confirm`), also when a running request is changed, so nobody changes the emails of another person. Seven days without the press end it. The form answers the same for a known and an unknown address.
- The form is on the shop, on a page of a kind and on a device, on the site and in the app. It is hidden, and the database refuses a request, while `company_address` is empty or the email is switched off.
- `app.shop_news_tick`: from `shop_news_hour` (11 in Toronto), once a day for each person, outside the quiet hours and inside `marketing_per_day`. It takes what was listed after the person asked and before that hour, is still listed, has a photo and was not in an earlier email (`app.shop_news_sent`), newest first, `shop_news_max` (12) at most. The rest goes the next day. An email that did not leave by 8 hours is late and is dropped.
- Every one of these emails has its own one-click stop (`/shop-news/<token>`, also in List-Unsubscribe). "No marketing" from any other email ends the request too. An older "no marketing" does not block a request that is confirmed later: that person asked for these emails. Erasing a person erases the requests.
- `app.shop_news_stats` in `app.resale_list`: how many people, for which kinds, and the last email, for Sales and Admins. No addresses.
- `app.sale.dropoff_seq`: the SEQUENCE of the invite. 0 with the first booking, one more for each new time and for the cancellation. The UID comes from the sale, so the calendar moves or takes out the same event. The invite is a file on the email that already goes: booked or moved (`device_dropoff_booked`), and the cancellation on the email that the sale is cancelled or goes by mail (`offer_withdrawn`, `sale_cancelled_by_seller`, `device_label_ready`). The kit's mail run sends no files, so these rows go in a run of their own with the same limits.
- `/calendar/sale/<token>` is "Add to my calendar" on the sale page. `/calendar/staff/<token>.ics` is the private calendar of one staff member (Sales, Intake, Admin): booked drop-offs from today on, with the sale code, the device and the time. No name, number, address or amount. The role is read again each time the calendar asks; a suspended or ended person gets a 404 and the address is deleted. "Make a new address" stops the old one.
- `/calendar` is not closed in robots.txt: Google Calendar obeys robots.txt and would refuse the address. A header keeps it out of search.

No email is sent by the migration. A drop-off that was booked before it gets its first invite when it is moved. No money moves. The selling side and the shop are not linked by any of this.

Guide: staff (Today, Talk to the seller, The shop by kind), seller (Send your device), admin (Change a setting). What's new: `p2027-01-02-shop-calendar`. Undo: switch off `shop_new_devices` in the notification types; the rest goes with a new migration.

Test: `db/tests/99_zzzzzzzz_shop_news_calendar.sql`, `src/features/shop/news.test.ts`, `src/features/calendar/dropoff.test.ts`, `tests/e2e/shop-news-calendar.spec.ts`.
