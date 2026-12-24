# BuyBack Program store listing

The text lives in `apps/buyback-native/store` (one file a field, in the layout the stores' upload tools use) and is checked against each store's limits by `node node_modules/@almash/kit/bin/native-store-check.mjs`. The copy in `apps/buyback/store` belongs to the older shell and goes when that folder is deleted. It was written for BuyBack Program; nothing is copied from another brand.

| Field | App Store (`apps/buyback-native/store/ios/en-CA`) | Google Play (`apps/buyback-native/store/android/en-CA`) |
|---|---|---|
| Name | `name.txt`: BuyBack Program (30 max) | `title.txt`: BuyBack Program: sell phones (30 max) |
| Subtitle or short description | `subtitle.txt`: Sell your phone for cash (30 max) | `short_description.txt` (80 max) |
| Description | `description.txt` (4000 max) | `full_description.txt` (4000 max) |
| Keywords | `keywords.txt` (100 max, no spaces after commas) | none |
| Promotional text | `promotional_text.txt` (170 max) | none |
| What is new | `release_notes.txt` | `changelogs/1.txt` (500 max) |
| Links | `support_url.txt`, `marketing_url.txt`, `privacy_url.txt` | set in the console: the same three pages |
| Graphics | `app-icon-1024.png` (the same picture as the app's icon) | `play-icon-512.png`, `feature-graphic.png` |

Category: Shopping (primary), Finance (secondary). Age rating: 4+ on the App Store, Everyone on Google Play. Price: free. Countries: Canada.

## One app for every role

One app, **BuyBack Program**, on both stores. Everyone starts on the public tabs. A signed-in seller also has the account; staff add the phone key an Admin made for them and get the portal of their role (Sales, Intake, Finance or Admin). The listing speaks to sellers only, and no staff screen is in the screenshots.

## Native value (Apple guideline 4.2 and 4.3)

Every screen is a native screen; there is no web view. The seller's phone test runs on the device being sold (touch, several fingers, colours, vibration). The phone's camera takes the device and ID photos. Alerts come through the phone's notification service with topics the seller chooses. Face ID, Touch ID or a fingerprint unlocks the app. Links from emails and texts open the app. It has its own layouts for a phone, a tablet and landscape, and for dark mode. Other Almash apps publish from the same developer account, so the review notes say what BuyBack Program is: a device buyback service that pays people for used phones, tablets and laptops, with its own price table, accounts and brand.

## Privacy answers (both stores)

| Data | Collected | Why |
|---|---|---|
| Name, email, phone | Yes, linked to the person | Account, offers, payouts, support |
| Mailing address | Yes | The bill of sale and the prepaid label |
| Photos | Yes | Device photos and the one-time ID photo the person adds |
| Government ID image | Yes, deleted on schedule | The ID check before the first payout |
| Payout details | Yes | The e-Transfer address the payout goes to |
| Device token | Yes | Alerts the person turned on |
| Usage data | Yes, not linked to identity | First-party page counts; no third-party trackers, no advertising id |

Tracking across other companies' apps and sites: none. Account deletion: in the app, Your account, Payout details and password, Delete my account.

## Screenshots

Sizes: iPhone 6.9 inch (1320 x 2868), iPad 13 inch (2064 x 2752, needed because the app runs on iPad) and Android phone (1080 x 1920). The five screens, their order and their captions are in `apps/buyback-native/store/screenshots.json`; the finished pictures are in `store/screenshots/<device>/`.

The pictures there now were made on Dec 24 from the app's own screens drawn in a test browser, with a made-up seller (`example.test`). They show the real layout and text, but not a phone's status bar. Take them again from the first TestFlight build: capture the five screens as the demo seller into `<captures>/<device>/01.png` to `05.png`, then run `node apps/buyback-native/scripts/store-shots.mjs <captures>`, which adds the captions and sets the exact sizes.

## Review notes

The text is `apps/buyback-native/store/review_notes.txt`. Before submitting: make the demo seller account on the live site with one sample sale at the offer step, and put its password in the stores' sign-in fields, never in a file.
