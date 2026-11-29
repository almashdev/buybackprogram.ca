# The store apps and phone alerts (migration 0028)

Migration `db/migrations/0028_apps_push.sql`, DB test `db/tests/24_apps_push.sql`. Ported from the reference platform's store app (`apps/carmacars`, 0300 push notifications, 0390 native apps, 0463 customer push topics) in the shape the Almash app shell takes.

| Part | What changed |
| --- | --- |
| App shell | `apps/buyback`: Capacitor config (`ca.buybackprogram.app`, opens `/app`), offline screen, icon, splash and store graphics from the new BuyBack mark (`public/brand/buyback-mark.svg`), native project setup (camera and Face ID texts, no location), store listing text for both stores, the build workflow `.github/workflows/apps.yml` (run by hand once the owner's keys are in place) |
| Site side | `/app` sends a seller to the account, Intake to the intake bench, other staff to the portal; universal links and app links (`/.well-known/*`, 404 until the store ids are set); the shell layer (lock screen, offline bar, alert banner, camera on photo fields); Share on model pages (app only) |
| Phone alerts | `push_device`, `push_pref`, `push_outbox`; every in-app seller notice becomes an alert on its topic (offers, sale, payouts, messages), urgent ones marked urgent; every staff bell alert that is not a digest (leads, sales, visitors, alerts). Alerts never carry an email or a phone number. Sent from the minute tick through Firebase (`FCM_SERVICE_ACCOUNT`); a removed app forgets its phone |
| Profile and Alerts pages | **Alerts on this phone** (turn on, topics, test, turn off) and **App lock**, shown only inside the app |
| Icon | The old site's icon was the website builder's logo; the favicon, Apple icon and logo now use the BuyBack mark. The two unused 32 px icons are removed |
