# BuyBack Program store listing

The text lives in `apps/buyback-native/store` (one file a field, in the layout the stores' upload tools use) and is checked against each store's limits by `node node_modules/@almash/kit/bin/native-store-check.mjs`. The copy in `apps/buyback/store` belongs to the older shell: it is out of date, do not paste from it. It was written for BuyBack Program; nothing is copied from another brand.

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

Category: Shopping (primary), Finance (secondary) on the App Store; Shopping on Google Play. Price: free, no in-app purchases. Countries: Canada. Seller: the company that holds the store account (not decided in the accounts yet).

Name, subtitle and keywords: people search for the act and the device ("sell phone", "sell iphone", "cash for used phone"), so the subtitle says "Sell your phone for cash" and the keywords name the devices and other words for selling used ones without repeating the name or subtitle. No place in the results is promised.

## One app for every role

One app, **BuyBack Program**, on both stores. Everyone starts on the public tabs. A signed-in seller also has the account; staff add the phone key an Admin made for them and get the portal of their role (Sales, Intake, Finance or Admin). The listing speaks to sellers only, and no staff screen is in the screenshots.

## Native value (Apple guideline 4.2 and 4.3)

Every screen is a native screen; there is no web view. The seller's phone test runs on the device being sold (touch, several fingers, colours, vibration). The phone's camera takes the device and ID photos. Alerts come through the phone's notification service with topics the seller chooses. Face ID, Touch ID or a fingerprint unlocks the app. Links from emails and texts open the app. It has its own layouts for a phone, a tablet and landscape, and for dark mode. Other Almash apps publish from the same developer account, so the review notes say what BuyBack Program is: a device buyback service that pays people for used phones, tablets and laptops, with its own price table, accounts and brand.

## App Privacy (App Store Connect)

Tracking: **No**. Data used to track you: none. The same list is in `apps/buyback-native/app.json`, `ios.privacyManifests`: change both together. The purpose is App Functionality for every row; email also has Developer's Advertising or Marketing (the optional "Send me offers" choice).

| Apple data type | Linked to the person | What it is in the app |
|---|---|---|
| Name | Yes | Account, offers, the signature on the bill of sale |
| Email Address | Yes | Account, quotes, offers, payouts, optional offers by email; kept if typed in a form that is then left unsent |
| Phone Number | Yes | Optional: texts and call backs; kept if typed in a form that is then left unsent |
| Physical Address | Yes | The bill of sale and the prepaid label |
| Payment Info | Yes | The e-Transfer address, or the bank account for direct deposit (account number stored encrypted; Airwallex receives it to pay) |
| Purchase History | Yes | The devices sold to us or bought from the shop |
| Photos or Videos | Yes | Device photos and the ID photo (deleted 30 days after it is checked) |
| Audio Data | No | Only when a signed-in person presses the microphone: turned into words and not kept |
| Customer Support | Yes | Chat and messages about a sale |
| Other User Content | Yes | Form messages, reviews, notes |
| User ID | Yes | The account |
| Device ID | Yes | The alert token and phone model, when alerts are on |
| Other Diagnostic Data | No | App error reports, with emails and long numbers masked |
| Other Data Types | Yes | Government ID (inside the ID photo); birthday month and day, optional |

Third-party AI (App Store guideline 5.1.2(i)): chat text is read by AI services that Cloudflare and Anthropic run for us. The privacy page names both. Do not submit before the chat asks first (kit 0.127.1, `useAiAsk`).

Not collected: location, contacts, health, browsing history, search history, product interaction, advertising data.

## Data safety (Google Play)

- Data collected: yes. Shared with third parties: no (service providers that work for us are not "sharing"). Encrypted in transit: yes. People can ask for deletion: yes.
- Account deletion in the app: Account, Payout details and password, Delete my account. Web address for deletion: `https://buybackprogram.ca/privacy` (signed in on the site, the same button is at `https://buybackprogram.ca/account/profile`). An account with a sale in progress cannot be deleted yet; records of completed sales are kept as the law requires.

| Category and type | Required or optional | Purpose |
|---|---|---|
| Personal info: name, email address | Required to sell | App functionality, account management; email also marketing (opt in) |
| Personal info: phone number, address, user IDs | Phone optional; address required to sell | App functionality |
| Personal info: other info (government ID, birthday month and day) | ID required before a first payout; birthday optional | App functionality, fraud prevention and compliance |
| Financial info: user payment info, purchase history | Required to be paid | App functionality |
| Photos and videos: photos | Optional, except the ID | App functionality |
| Audio: voice or sound recordings (processed ephemerally) | Optional | App functionality |
| Messages: other in-app messages | Optional | App functionality |
| App activity: other user-generated content | Optional | App functionality |
| App info and performance: crash logs, diagnostics | Required | App functionality |
| Device or other IDs: alert token | Optional | App functionality |

## Age rating and other questions

- App Store: every content question "None"; no gambling, contests or unrestricted web access; no user-to-user messaging and no public user content inside the app (chat is with the business, and its automatic answers come from the site's own facts). Expected rating 4+.
- Google Play content rating questionnaire: utility or shopping app, no objectionable content, no user interaction between users, no location sharing. Expected Everyone. Target audience: choose 18 and over (sellers sign a contract and show ID; the terms state no age rule yet). News app: no. Government app: no. Financial features: none (no loans, trading or wallet).
- Ads: **No**. Advertising ID: not used.
- Export compliance: only standard HTTPS; `ITSAppUsesNonExemptEncryption` is false (`ios.config.usesNonExemptEncryption`).

## Permissions, with the words the phone shows

| Permission | Words (`app.json`) |
|---|---|
| Camera | BuyBack uses the camera to scan the code on a packing slip and to photograph your ID and your device for a sale. |
| Microphone (iPhone; Android `RECORD_AUDIO`, added by the audio module) | BuyBack uses the microphone when you press Speak, to turn your words into text. |
| Photo library (iPhone) | BuyBack lets you choose an existing photo of your ID or device from your library, to add to a sale, to the shop or to a bug report. |
| Face ID | BuyBack uses Face ID to keep your account on this phone private. |
| Notifications, biometric unlock (Android) | `POST_NOTIFICATIONS`, `USE_BIOMETRIC`: asked by the system. |

Location and reading shared storage are blocked on Android; the app asks for no location.

## Sign-in for the reviewer

Make one seller account on the live site for the review, with a made-up name, an email address the business owns for this purpose, and a password, and one sample sale at the offer step. Type them into App Store Connect (App Review Information) and Google Play (App access). Never put them in a file. Staff sign-in is not needed for the review.

Google sign-in is off in this build (`extra.googleIos` and `googleAndroid` are empty). If it is turned on, add Sign in with Apple first (App Store guideline 4.8).

## Screenshots

Six sets, five pictures each, same order and captions: iPhone 6.9 inch (1320 x 2868), iPad 13 inch (2064 x 2752), iPhone Duo closed (1398 x 2034) and open (2853 x 2007, landscape, where the app shows two columns), Android phone (1080 x 1920) and Android tablet (1600 x 2560). The list is in `apps/buyback-native/store/screenshots.json`; the pictures are in `store/screenshots/<device>/`.

The iPhone set is from the Simulator recording of the seller (Jan 2). The others are the app's own screens drawn in a test browser (`scripts/look`) with a made-up seller: the bar at the top is the one the app draws on Android, not the iPhone's own. Take them again from a test build, put the captures in `<captures>/<device>/01.png` to `05.png`, then run `node node_modules/@almash/kit/bin/native-store-frame.mjs <captures>`.

## Review notes

The text is `apps/buyback-native/store/review_notes.txt`. Before submitting: make the demo seller account on the live site with one sample sale at the offer step, and put its password in the stores' sign-in fields, never in a file.
