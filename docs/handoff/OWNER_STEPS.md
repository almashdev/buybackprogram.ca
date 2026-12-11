# Owner steps for BuyBack (only the clicks a person must make)

Nothing here has been done for you yet: no account was opened, no DNS was touched and no browser was used in this build. Each line is one action.

| # | Step | The exact action | Needed for |
|---|---|---|---|
| 1 | GitHub | Connect the `almashdev/buybackprogram.ca` repository so the local repository can be pushed there | CI and deploy |
| 2 | Domain | If `buybackprogram.ca` is not on Cloudflare yet: at the registrar, change the two nameservers to the ones Cloudflare shows (browser, 2 minutes) | Go-live |
| 3 | Amazon SES | Only if not already done for another Almash brand: paste the AWS admin key once and submit the SES production access form | Sending email |
| 4 | Resend | Paste the API key of the BuyBack Resend account (or create a free one) | Marketing email, fallback |
| 5 | Hub | Open the hub, approve your own BuyBack Admin membership, and set the break-glass password and its authenticator code | Staff sign-in |
| 6 | Phone number | Admin > Settings > Site facts: confirm "Public phone number" is the shared line (it is seeded with the number the old site showed) | Call and WhatsApp buttons |
| 7 | Payout promises | Admin > Settings > Site facts: confirm "Payout methods" and "Payout time". The old site promised cash, crypto, cheque and same day; the new copy says Interac e-Transfer within one business day until you change it | Honest copy |
| 8 | Prices | Staff > Price table: check the seeded prices (they are the old estimator's numbers), then click "These prices are current" for each device type. Repeat weekly; unconfirmed prices show as "ask us" after 14 days | Quotes and search pages |
| 9 | Shipping days | Admin > Search: confirm the Ontario shipping days with the carrier and tick the box. Until then place pages stay out of search | Place pages in search |
| 10 | Stats | Admin > Settings: enter the real "devices bought" and "sellers paid" counts if you want them on the home page (hidden while 0) | Home stats |
| 11 | Search Console | After go-live: Admin > Search, connect Google Search Console with the Google account that owns the property | Search data |
| 12 | Legal | Admin > Settings > Legal texts: click Approve on the privacy policy and the terms once the lawyer has reviewed them (shown as version 1 drafts until then) | Legal sign-off |
| 13 | Bank | In the business bank account, set the e-Transfer sending limit for a day of payouts and add Finance staff as users | Release 2 payouts |
| 14 | App stores | Get Almash Corp's D-U-N-S number at dnb.com (free, about 2 weeks), then enrol in the Apple Developer Program ($99 USD a year) and Google Play Console ($25 once) as an organisation (skip any already done for another Almash brand). Make a free Expo account and sign in when Claude asks, so EAS can build `apps/buyback-native` | Release 2A apps |
| 15 | Drop-off address | Admin > Settings > Offers, routes and returns: type the drop-off address (empty today, so a drop-off cannot be booked until it is set) | Release 2 drop-off |
| 16 | Payout methods | Admin > Settings > Payout methods and limits: Interac e-Transfer is on. Cash at drop-off, crypto and cheque (the old site's other methods) are there and switched off. Switch one on only if you will really pay that way; the site copy follows the switches by itself | Release 2 payouts |
| 17 | Finance limit | Same screen: the largest payout Finance may send without an Admin approval is $1,000. Change it if you want | Release 2 payouts |
| 18 | Bill of sale | Admin > Settings > Legal texts: click Approve on the bill of sale once the lawyer has reviewed it (version 1 draft is in use until then) | Legal sign-off |
| 19 | Prepaid labels | Open a Canada Post (or other carrier) business account so Intake can make prepaid labels. Staff paste the tracking number into the sale | Release 2 mail-in |
| 20 | Server storage | Nothing to click: the deploy mounts `/data/buyback/files` for ID and device photos (`STORAGE_DIR`) | Release 2 files |
| 21 | Store apps | In App Store Connect create the app **BuyBack Program** (`ca.buybackprogram.app`) and in Play Console **BuyBack Program: sell phones**, then add the keys as GitHub secrets: the list is in `docs/apps/publish.md` sections 1, 2 and 4 | Release 2A apps |
| 22 | Firebase | Create the Firebase project BuyBack Program, add both apps, upload the APNs key, and put the service account JSON in the server env file as `FCM_SERVICE_ACCOUNT` (`docs/apps/publish.md` section 3). Until then phone alerts wait in their queue | Release 2A alerts |
| 23 | App links | Put the Apple Team ID in `APP_APPLE_TEAM_ID` and the Play signing fingerprints in `APP_ANDROID_CERT_SHA256` in the server env file | Links open the app |
| 24 | Texts for urgent notices | Nothing to click: on by default (Admin > Settings > Sales: "Text the seller as well as emailing, for urgent notices only", 3 a day). Texts leave through the hub once the shared line is connected there | Release 2A texts |
| 25 | Bulk agreement | Admin > Settings > Legal texts: click Approve on the bulk sale agreement once the lawyer has reviewed it (version 1 draft is in use until then) | Release 3 bulk deals |
| 26 | Google review link | Admin > Settings > reviews: paste the link to leave a Google review for the business (empty hides the button) | Release 3 reviews |
| 27 | Device check provider | Choose an IMEI check provider and put `IMEI_PROVIDER=http`, `IMEI_CHECK_URL` and `IMEI_CHECK_KEY` in the server env file. Until then Intake records each check by hand | Release 4 holds |
| 28 | Chat assistant | Optional: set `LLM_URL` (the server's own model, Ollama) and `LLM_MODEL` in the server env file so the assistant, intent reading and drafts use it. Nothing leaves the server and there is no outside AI account. Without them, FAQ answers come word for word from the FAQ. | Step 8 |
| 30 | Google sign-in for sellers | Nothing new to click if the Almash Google Cloud OAuth client exists (step 5): Claude adds the redirect `https://buybackprogram.ca/account/sign-in/google/callback` and puts `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the server env file. Until then the button is hidden | Release 3 part 4 |
| 31 | Inbound email | Cloudflare dashboard > buybackprogram.ca > Email > Email Routing: click Enable (one click; Claude adds the records and the worker from `infra/cloudflare/email-forwarder`, with the secret and the team inbox address) | Release 3 part 4 |
| 32 | Messenger, Instagram and WhatsApp | Sign in to Meta Business when Claude asks, so it can create the app, connect the BuyBack page, Instagram account and WhatsApp number, and put the keys in the server env file (browser) | Release 3 part 5 |
| 33 | Street address suggestions | Nothing to click if the Maps key exists (step 5): Claude restricts it to the Places API and puts `GOOGLE_MAPS_KEY` in the server env file. The daily cap is on Admin > Usage | Release 3 part 5 |
| 34 | Media, ads and CRM keys | Nothing works differently until these are set; each is optional. Claude puts them in the server env file when you give access: `LLM_VISION_MODEL` (a picture-reading model on the server's own Ollama; touch-ups need no key and scene photos are not generated), `VIDEO_RENDER_URL` and `VIDEO_RENDER_KEY` (short videos), `GOOGLE_DRIVE_KEY` (Drive import, restricted to the Drive API), the ad account tokens and bridges (`GOOGLE_ADS_*`, `META_ADS_*`), `CRM_API_KEY` (HubSpot private app). Sign in to each service when Claude asks (browser) | Release 4 parts 4 and 5 |
| 35 | Phone keys for Intake | After go-live, Admin > Access: make a phone key for each Intake person (one per person, write scope) and hand it to them once; they paste it in the app under Settings, Staff sign-in. Revoke it there when someone leaves | Intake in the app |
| 36 | Store submission | Review the store text and privacy answers Claude drafts for the Expo app, then press Submit for review in App Store Connect and Play Console. Nothing is submitted without that press | App in the stores |
| 37 | Money out from the app | Put `MOBILE_ELEVATE_SECRET` (32 or more random characters, for example `openssl rand -hex 32`) in the server env file; without it the app cannot send money. Then, for each Finance and Admin person who will pay from the phone: generate a base32 secret, add it to their authenticator app (as a second entry named "BuyBack app"), and store it on the server with `select app.money_totp_enroll('<staff id>', '<base32 secret>');` run as the database owner (psql on the server). Never commit or message the secret. A person without a secret sees "Ask an Admin to set up your authenticator code" | Money out in the app |
| 29 | Release 3 and 4 defaults | Read "Defaults to confirm" in `docs/releases/r3.md` and `r4.md`; each is a setting | Honest copy |

The go-live order, every env var and what is still missing: `docs/handoff/GO_LIVE.md`.

Needs your laptop or browser on: steps 2, 3, 5, 11, 13, 14, 19, 21, 22, 27, 31, 32, 34, 36.

The books need no click: the ledger package runs on migration 0059 and uses Toronto time.
