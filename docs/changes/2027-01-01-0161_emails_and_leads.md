# 0161: emails and leads that were missing

almash REQ-150. Before: a seller got no reminder of a drop-off or an unused label. Sales had no button to refuse a request or to ask for a detail. A lead that nobody took alerted once. An email that came back was only a number on Site health. A seller who changed their mind had to write to us.

Now:

- `app.sale_reminders` (in `sales_tick`): a booked drop-off a day before, and a label that is not used after 3 and 6 days. Nothing after two weeks: that is the Late to arrive list.
- `app.lead_ask_details`, `app.lead_decline`: an email to the seller from the lead page, with the staff member's words. Only for a request to sell. A refusal needs no call first, because there is nothing to agree on, and it is no first reply when a phone lead was not called. The seller's page then shows no quote to accept, and `app.accept_now` refuses it.
- `app.leads_waiting_again` (in `leads_tick`): after 60 minutes, each next wait twice as long, five times at most, 8 am to 9 pm Toronto.
- `app.mail_undelivered` (in `email_suppress`): one To do for the open sale or lead. `app.emails_undelivered` is the list, 30 days: one bounce is one line, the email just before it. `app.ses_event` acts on our own mail only, because the topic of Amazon reports every sender of the account: a complaint about our message or our domain, a bounce of an address we wrote to.
- `app.sale_cancel_by_seller` (`seller_act`, action `cancel`): before the device arrives, with a tick that it is still with the seller. `offer_withdraw` does the work and tells Sales, Intake and Finance of a cancelled sale that was accepted. The email asks to void a label or courier that was made.
- `app.sell_again_ask` (in `growth_tick`): once, 60 days after a payout. Marketing: consent, daily limit, unsubscribe, the come-back switch and the mailing address.
- `app.lead_text_confirm`: a request with only a phone number is confirmed by text, when texts and urgent texts are on. +1 numbers only, once a day to a number, 100 a day in all.
- `app.contact_out_check`: another person's address or number stays out of what staff write to a seller. What the seller gave (payout address, numbers, their own messages) passes, as do serial, IMEI and order numbers and file names. With no number of ours in Settings, no number is refused.
- A partner is told when the commission changes.

Nothing goes to old rows: reminders, asks and alerts past their moment are marked as done in the migration. No switch is turned on. No money moves.

Settings: `dropoff_reminder_hours`, `label_reminder_days`, `lead_again_minutes`, `sell_again_days` (0 stops each one).

Guide: staff (Work a new lead, Talk to the seller, Emails from sellers and leads), seller (Send your device), admin (Site health, Growth), in 0162. What's new: `p2027-01-01-emails-leads`. Undo: set the settings to 0; the buttons go with a new migration that removes the two `door_route` rows.

Test: `db/tests/99_zz_emails_and_leads.sql`.
