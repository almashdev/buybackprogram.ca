# Seller updates on every channel (migration 0027)

Migration `db/migrations/0027_channels.sql`, DB test `db/tests/23_channels.sql`. New for BuyBack (the reference platform's channel policy release had not been merged when this was built; the rule is the owner's: email by default, text only when urgent, in-app always).

| Part | What changed |
| --- | --- |
| One door for every seller notice | `app.notify` still queues the branded email first, then saves an in-app notice when the address has an account, then queues a text when the notice type is urgent |
| Wording | Each seller notice type carries its account title, body, link and (urgent only) text in `app.notification_type`. A database check refuses a text on a type that is not urgent |
| Urgent types | Offer about to end, final offer, final offer reminder, payout failed, ID needed, ID not accepted, security notice |
| Texts | Through the existing text outbox and the hub's shared line. Like every text on the shared line they never name the business or its web address, and are signed with the sale owner's first name (else `notify_text_signer`, "Sales team"); they point to the email. Never to a number whose latest answer was STOP on any business, at most `notify_texts_per_day` (3) a day, switched off by `notify_text_urgent` |
| In-app | `app.seller_notice`, `app.seller_notices` (newest first, unread count), `app.seller_notices_read`; the account shows "You have N new updates" and the new **All updates** page. Purged after `notice_keep_days` (365) by the nightly purge |
| Repeats | The same dedupe key adds nothing on any channel |
