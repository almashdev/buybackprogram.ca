# Owner steps for BuyBack

Only what a person must click. The order, and how to see that each step worked, is in `docs/handoff/GO_LIVE.md`.

## Before the site opens

| Step | Where |
|---|---|
| Buy the domain buybackprogram.ca | GO_LIVE step 1 |
| Add it to Cloudflare | GO_LIVE step 2 |
| Make the keys and save them in the secret `APP_SECRETS` | GO_LIVE steps 4 and 5 |
| Turn on Email Routing | GO_LIVE step 10 |
| Approve your own Admin membership in the hub | GO_LIVE step 11 |
| Save your ten recovery codes of the hub, and prepare the spare Admin sign-in | GO_LIVE, "Lost authenticator" |
| In the business bank, set the e-Transfer limit high enough for a day of payouts, and add each Finance person with their own login | Your bank |
| Open a carrier business account (Canada Post or another), so Intake can make prepaid labels | The carrier's site |

## In the Admin portal, once the site answers

| Step | Where |
|---|---|
| Check the prices and press **These prices are current** for each device type | Price table |
| Approve the privacy policy, the terms, the bill of sale and the bulk agreement, once the lawyer has read them | Settings, Legal texts |
| Confirm the public phone number, the payout methods and the payout time | Settings, Site facts and promises |
| Type the drop-off address. It is empty, so no drop-off can be booked until then | Settings, Offers, routes and returns |
| Check the largest payout Finance may send without you: $1,000 today | Settings, Payout methods and limits |
| Confirm the shipping days of each province with the carrier | Search |
| Paste the Google review link and the two WhatsApp group links | Settings |
| Switch the agents on, one at a time | Agent settings |

## When you want them

| Step | What it gives |
|---|---|
| Airwallex keys of the Almash account | Direct deposit to a seller's bank |
| eBay developer keys | eBay samples on Market prices |
| A device check provider | Automatic checks for stolen and unpaid devices |
| Meta Business sign-in | Messenger, Instagram and WhatsApp in Chats |
| Google Business Profile, verified | Outside reviews every morning |

## The phone app

The accounts (Apple, Google Play, Expo, Firebase) and their keys: `docs/apps/native-publish.md`.

Each person does these two alone, on the site: **Help**, **My account**.

- **Phone key.** It signs the person in to the app. It is shown once.
- **Money codes** (Finance and Admins who pay from the phone). The person scans the code with an authenticator app. Never send a key or a code in a message.
