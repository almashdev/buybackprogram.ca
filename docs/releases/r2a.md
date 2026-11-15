# Release 2A: the iOS and Android apps, and every update by email, in the account, by app alert and (when urgent) by text

Built 2026-11-15. Checked locally (no CI run and no deploy). Schema marker `0029`. Change records: `docs/changes/2026-11-15-r2a-channels.md`, `docs/changes/2026-11-15-r2a-apps-push.md`.

Investor update: BuyBack Program now has its own iPhone and Android app, ready for the stores, and every seller update reaches people where they look: email, their account, the app and, when it cannot wait, a text.

## For sellers
- Every update we email is also saved in your account under **All updates**, newest first, with a count of the new ones.
- A short text when something needs your answer soon: an offer about to end, a final offer, an ID photo, a payout that could not be sent, a security change. At most three a day. Reply STOP and we only email. Texts come from our shared number, signed with a first name.
- The BuyBack Program app for iPhone and Android: alerts for offers, your sale, payouts and messages (you choose which), device and ID photos with the phone's camera, Face ID or fingerprint unlock, links in emails open the app, and a Share button on every model page.

## For staff
- Every alert that is not a digest also reaches your phone in the app. Choose the topics: new leads, sales, hot visitors, urgent alerts. Sales, Intake, Finance and Admin all have it on **Alerts**; Intake staff open on the intake bench.
- Admin, Settings: texting for urgent notices is a switch (on), with the daily cap per seller and how long in-app updates are kept.

## Website
- The site's icon is BuyBack's own mark (the old site carried the website builder's logo).

## Checks
Text, learn, emails, lint, types, migration guard, unit 51, store app, DB suite, generated types, build, smoke, contract test, SEO audit, npm audit: all pass.

## Waiting for the owner
Apple Developer and Google Play accounts, the Firebase project and its key: `docs/apps/publish.md`, listed in `docs/handoff/OWNER_STEPS.md`. Until the Firebase key is set, phone alerts wait in their queue and nothing else changes.

## Earlier work kept: the resale shop (0030)
The earlier GitHub branch `claude/update-contact-info-7Wnbx` was read item by item (EXISTING.md, side branch section). Everything it had is in this build already except the resale shop, now ported: Staff, Shop for Sales, Intake and Admin (bought devices once paid out, wiped and IMEI clear, or added by hand; photos; draft, listed, reserved, sold), the public shop at `/shop`, and "Ask to buy" as a lead for Sales. Card checkout is an open question (OPEN_QUESTIONS 7).
