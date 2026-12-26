# 0148 Every person is answered, nobody is woken (REQ-135)

- Inbound email: `sortMail` (src/features/inbound/sort.ts) reads the From line, the mail headers and the words. Bounces, automatic replies, newsletters, receipts, bank notices, codes and sales pitches are kept as `set_aside` with the reason for 90 days, without a lead, an alert or an answer. Words of a mail with a code are never kept. Not clear: it stays a lead. Someone we know (a sale, a lead) is matched before this.
- Leads > Emails set aside (website and app): `staff_read:emails_set_aside`, `staff_do:email_to_lead`.
- The Cloudflare email worker (infra/cloudflare/email-forwarder) sends the From line, the bounce mark and the headers, and decodes coded subjects and accents. Deploy it with the site.
- Chat: `app.chats_waiting_tick` tells the visitor once after `chat_tell_minutes` (30), by chat and by the email `chat_still_waiting`; Sales get the alert again every `chat_again_minutes` (60) from 8 am to 9 pm; a chat with no address closes after 3 days.
- Night: `app.not_at_night`, settings `text_quiet_from_hour` 22 and `text_quiet_until_hour` 8, Toronto. Texts and phone alerts to sellers wait for the morning (`send_after`). An answer to a seller's message still alerts the phone; staff alerts are unchanged. A phone alert about an offer answered in the night is dropped.
- Jobs: `job_run` has what the job did, a note and the last time it did something. A job whose service is not set up says so.
- AI work on one thing stops after 3 failures (`ai_failure`) for 30 days.
- `seller.person_only`: the switch on the sale stops reminders, marketing, automatic texts and agents for that person; mail about a step they took goes. Joining two accounts keeps it.
- A signed-in seller's offer form starts with the name, address and way to be paid of the last sale (`seller_sale.saved`). A private link never carries them.
- Tests: `db/tests/99_zz_answered.sql`, `src/features/inbound/sort.test.ts`, `src/lib/job-outcome.test.ts`, `infra/cloudflare/email-forwarder/worker.test.mjs`. The suite has no night (`db/tests/00_no_night.sql`).
- Rollback: the previous site version runs on this schema (new columns have defaults, no argument changed).
- A message to a seller whose address sends mail back is refused with what to do instead; it was saved as sent.
- One email goes once: `outbox_due` and `meta_due` take their rows (`claimed_at`, 5 minutes), so the minute tick and a form sent in the same second no longer send the same email twice or block each other. Found by the smoke check. A new site must report `held` rows back; the previous one waits 5 minutes for them.
