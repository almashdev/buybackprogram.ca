# BuyBack Program store listing

The text lives in `apps/buyback/store` (one file a field, in the layout the stores' upload tools use) and is checked against each store's limits on every push (`node apps/buyback/scripts/check-app.mjs`). It was written for BuyBack Program; nothing is copied from another brand.

| Field | App Store (`apps/buyback/store/ios/en-CA`) | Google Play (`apps/buyback/store/android/en-CA`) |
|---|---|---|
| Name | `name.txt`: BuyBack Program (30 max) | `title.txt`: BuyBack Program: sell phones (30 max) |
| Subtitle or short description | `subtitle.txt`: Sell your phone for cash (30 max) | `short_description.txt` (80 max) |
| Description | `description.txt` (4000 max) | `full_description.txt` (4000 max) |
| Keywords | `keywords.txt` (100 max, no spaces after commas) | none |
| Promotional text | `promotional_text.txt` (170 max) | none |
| What is new | `release_notes.txt` | `changelogs/1.txt` (500 max) |
| Links | `support_url.txt`, `marketing_url.txt`, `privacy_url.txt` | set in the console: the same three pages |
| Graphics | Icon from `assets/icon-only.png` | `play-icon-512.png`, `feature-graphic.png` |

Category: Shopping (primary), Finance (secondary). Age rating: 4+ on the App Store, Everyone on Google Play. Price: free. Countries: Canada.

## One app for every role

One app, **BuyBack Program**, on both stores. A signed-in seller lands on their account; staff land on the staff portal after the hub sign-in, and Intake staff open on the intake bench. The listing speaks to sellers only.

## Native value (Apple guideline 4.2 and 4.3)

The app is not a bare web view: alerts through the phone's notification service with topics the seller chooses (offer ready, offer ending, label ready, device received, final offer, payout sent); the phone's camera for device and ID photos on the sale page; Face ID, Touch ID or fingerprint unlock; universal links and app links from emails and texts; the share sheet on model pages; haptics; a bundled offline screen. Other Almash apps publish from the same developer account, so the review notes say what BuyBack Program is and how it differs: a device buyback service that pays people for used phones, tablets and laptops, with its own price table, accounts and brand.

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

## Screenshots (to capture from the live site inside the app frame)

Sizes: iPhone 6.9 inch (1320 x 2868), iPad 13 inch only if the iPad build is offered, Android phone (1080 x 1920 or taller). Five screens, each with a short caption:

1. The estimator with a model picked and the price shown. Caption: "See your price in seconds."
2. The offer with Accept and the one-page bill of sale. Caption: "Accept and sign in the app."
3. The sale page with the prepaid label and tracking. Caption: "Ship it free with our label."
4. The account with updates and a payout sent. Caption: "Every sale and payout in one place."
5. Alerts and app lock on the profile. Caption: "Alerts and face unlock, on your phone."

## Review notes (paste into both stores)

> BuyBack Program buys used phones, tablets and laptops from people in Canada. A seller gets an instant quote from our price table, accepts an offer, ships or drops off the device, and is paid by Interac e-Transfer after inspection. No goods or services are sold in the app, so in-app purchase does not apply.
>
> Native features to try: alerts (Your account, Payout details and password, Alerts on this phone, Turn alerts on, Send a test alert); the camera when adding a device or ID photo on a sale; face or fingerprint unlock (App lock on the same page); the share sheet on any model page; account deletion (Delete my account on the same page).
>
> A demo account is in the sign-in fields below.

Before submitting: create the demo account on the live site with one sample sale at the offer step, and put its password in the stores' sign-in fields, never in this file. Export compliance (App Store): the app uses only standard HTTPS, so the exemption applies (the build sets `ITSAppUsesNonExemptEncryption` to false).
