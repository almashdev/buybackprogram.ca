# BuyBack open questions

Only decisions that block building. Each has a recommended default; the build proceeds on the default and lists it in the release notes, and every default is a setting or a one-line change later.

1. **Where do the offer prices come from?**
   Default: A price table in the database (device model x storage x condition x price), seeded from the prices the current estimator uses and edited by Admin or Sales in one screen with a CSV import. Every row has an "updated on" date; the estimator, offers and SEO pages read only this table. A weekly to-do reminds Sales to review it, and a model with no row or a row older than `price_max_age_days` (14) is shown as "ask us" and kept out of search. A market-price feed can replace the numbers later without changing anything else.

2. **How are sellers paid?**
   Default: Interac e-Transfer sent by Finance from the business bank account, recorded in a payout ledger (reference, amount, who sent it). Payouts above a threshold setting need Admin approval and nobody approves their own. Bank transfer (EFT) and cheque are settings that stay off until asked for. Note: the existing site promises cash, Interac, crypto (BTC, ETH, USDC) and cheque, paid same day; until the owner confirms which methods continue, R1 copy keeps naming only the methods the ledger supports, and cash at drop-off and crypto are settings that stay off. Payout is sent within one business day of the seller accepting the final offer.

3. **Mail-in inspection or drop-off?**
   Default: Both. Mail-in is the main path: a prepaid shipping label by email, the device is inspected on receipt and a final offer follows within two business days. Drop-off at the Ontario address is offered on the quote page with instant inspection and same-day payout. Bulk business deals add courier pickup above a quantity setting (25 devices).

4. **Which devices?**
   Default: what the existing site already buys and prices: iPhone, iPad, MacBook, Samsung Galaxy, Google Pixel and other Android (OnePlus, Motorola, Sony), seeded from the current estimator's 70 models. The site states it does not buy smartwatches or earbuds, so Apple Watch and AirPods stay off until the owner turns them on. New brands and models are added by data entry, not code.

5. **How are conditions graded?**
   Default: Four grades: Like new, Good, Fair, Broken or cracked, each with a written checklist (screen, body, battery health band, working functions, iCloud or Find My lock off) shown beside the estimator and used by Intake. The final offer is repriced if the inspected grade is lower; the seller can accept, or have the device returned free within seven days.

6. **Which developer account publishes the BuyBack apps?**
   Default: Almash Corp's Apple Developer Program (organization) and Google Play Console accounts, shared by the Almash brands; the App Store then shows Almash Corp's legal name as the seller. If the owner wants BuyBack under its own company, a separate account is enrolled instead (one D-U-N-S number and US$99 a year more).

7. **Card checkout for the resale shop?**
   An earlier GitHub branch sold shop devices by Stripe Checkout with shipping orders. Default: buyers ask to buy through the lead form and Sales arrange payment and hand-over; online card checkout is added once the shop's returns and warranty policy, HST on sales and a Stripe account for BuyBack are set.
