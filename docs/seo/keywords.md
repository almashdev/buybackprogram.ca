---
name: Keyword report and offer check
description: Target queries, who ranks, gaps and which page families show every offer (almash REQ-012)
---
# Keyword report: BuyBack Program (25 Dec 2026)

Read from the code on `main` (the site is not live). Web search: a US-based search tool, so "who ranks now" lists pages it returned, not a measured Canadian rank.
Search volumes are not included. They come once Search Console is connected.

## Keywords by intent

State: **has** = a page targets it, **weak** = a page exists but does not target it well or may not be indexed, **missing**.

| Keyword | Intent | Our page | State | Who ranks now |
|---|---|---|---|---|
| sell my iPhone / iPad / MacBook (no model, no city) | sell, head | only `/`, `/devices#[type]` | missing: no page per device type | [PayMore iPhone](https://paymore.ca/sell-iphone-for-cash/), [PayMore MacBook](https://paymore.ca/sell-macbook-for-cash/), [PayMore iPad](https://paymore.ca/sell-ipad-for-cash/) |
| sell my phone Canada, buyback program | sell, head | `/` | has | [SellCell](https://www.sellcell.com/canada/), [Reebelo](https://reebelo.ca/sell-phone), [Mobile Klinik](https://mobileklinik.ca/sell-your-phone), [Best Buy](https://www.bestbuy.ca/en-ca/event/cell-phone-trade-in-program/bltaa821942a7fed418) |
| sell iPhone Toronto | sell, local | `/sell-iphone/[place]`, `/sell/[model]/[place]`, `/offer/[model]/in/[place]` | weak: the first two need 3 paid sellers per place | [SellFoneNow](https://sellfonenow.com/sell-iphone-toronto), [PayMore](https://paymore.ca/regions/toronto/sell-iphone), [Kijiji](https://www.kijiji.ca/b-phone-tablet/city-of-toronto/iphone-15-pro-max/k0c132l1700273) |
| sell phone for cash near me | sell, local | `/in/[place]` | weak: mail first, no walk-in location | [Kijiji](https://www.kijiji.ca/v-cell-phone/hamilton/sell-your-phone-in-hamilton-same-day-cash-new-used/1740102288), [PayMore](https://paymore.ca/sell-cellphone-for-cash) |
| how much is my [model] worth | price | `/worth/[model]`, `/fr/valeur/[model]` | has | [Mobile Klinik](https://mobileklinik.ca/blog/how-much-is-an-iphone-13-worth/) (one post per model) |
| sell Samsung Galaxy, sell Google Pixel | sell | `/worth/[model]`, `/sell-samsung-galaxy/[place]` | weak: no type page without a city | [BankMyCell](https://www.bankmycell.com/sell/google), [Mobile Klinik](https://mobileklinik.ca/trade-in/) |
| sell broken or cracked iPhone | condition | `/offer/[model]/[storage]/broken/...`, `/devices#conditions` | weak: no broken-device page, grid variants with a condition are not indexed | [BankMyCell](https://www.bankmycell.com/blog/sell-broken-iphones/), [Swappa](https://swappa.com/blog/selling-broken-for-parts-devices/) |
| sell locked or blacklisted phone | condition | FAQ covers activation lock only | weak | [SellCell](https://sellcell.com/sell-locked-iphone), [BankMyCell](https://www.bankmycell.com/blog/sell-blacklisted-phones-bad-esn-imei) |
| trade in vs sell iPhone, Apple trade in Canada | compare | `/compare/sell-vs-trade-in/[model]` | has per model; no general page | [WhistleOut](https://whistleout.ca/CellPhones/Guides/where-to-sell-your-iphone-in-canada), [Apple](https://www.apple.com/ca/shop/goto/trade_in), [BankMyCell](https://www.bankmycell.com/blog/sell-vs-trade-in-iphone) |
| where to sell your phone in Canada | compare | none | missing: no general guide | [BankMyCell guide](https://www.bankmycell.com/blog/canada-20-ways-to-sell-your-old-smartphone-for-top-dollar/) |
| bulk device buyback business Canada, IT asset recovery | business | `/business`, `/business/sell-[type]/[industry]` | weak: nothing names IT asset recovery or data erasure proof | [PayMore](https://paymore.ca/business-services/), [Mobile Klinik](https://mobileklinik.ca/business-accounts), [Quantum](https://oecm.ca/supplier-partners/quantum-lifecycle-partners-lp/) |
| what to do before selling iPhone | how to | `/guides/[slug]` | has | [Apple Support](https://support.apple.com/en-us/HT201351) |
| mail in phone buyback Canada | how to sell | `/how-it-works` | has | [GoRecell](https://gorecell.ca/how-it-works/) |
| buy refurbished / used iPhone Canada | buyer side | `/buy`, `/shop` | weak: indexed only with stock | [Best Buy](https://www.bestbuy.ca/en-ca/shop/cell-phones-plans-accessories/refurbished-iphones), [Apple](https://www.macrumors.com/2021/09/21/apple-selling-refurbished-iphones-canada) |

## Questions people ask

| Question | Where we answer |
|---|---|
| How much is my device worth? | estimator, `/worth/[model]` |
| How do I send it, and how long until I am paid? | `/how-it-works`, `/faq` |
| What if you disagree with my condition? | `/faq` |
| Can I bring it in person? | home copy and place pages (drop-off setting); not in `/faq` |
| Can I sell in bulk? | `/faq`, `/business` |
| Do you buy broken phones? | `/faq` |
| Can I sell a locked phone? | activation lock in `/faq`; carrier lock only on `/worth/[model]` |
| How do I check if my phone is blacklisted, and do you buy it? | not answered (no match for "blacklist" or "stolen" in the public copy searched) |
| Is my parcel insured? | not answered |
| What should I send with it (charger, box)? | not answered in `/faq` |
Competitor question sources: [GoRecell FAQ](https://gorecell.ca/faq), [PayMore](https://paymore.ca/sell-iphone-for-cash/).

## Gaps, ranked

1. **No indexed page per device type.** `/sell-iphone` and the five others exist only with a place (`src/app/sell-iphone/[place]/page.tsx`; component `src/features/seo/TypePage.tsx`). Add `/sell-[type]` with all models and prices.
2. **Two families target "sell my [model] in [city]".** `/sell/[model]/[place]` waits for 3 paid sellers (`db/migrations/0024_place_sellers_signal.sql`), while `/offer/[model]/in/[place]` is indexed in every core place (`src/lib/seo/grid.ts:48`). Pick one before launch; the same migration records that sibling place pages were 92% alike.
3. **Newest models are not in the seed.** It stops at iPhone 16 and Galaxy S24 (`db/migrations/0008_price_table.sql:100`). Add current models in Admin with real prices.
4. **No answer on blacklisted phones, parcel insurance or what to include** (`src/features/home/content.ts:19`). Owner to give the rule first.
5. **No indexed broken-device page** (`src/app/devices/page.tsx`, section `#conditions`).
6. **No general "where to sell your phone in Canada" or trade-in guide** (`src/app/guides/page.tsx`, today only preparation steps).
7. **Offer bar missing on most families** (table below). Fix once in `src/components/Chrome.tsx:48` and `src/components/menu.ts:5`.
8. **The seller footer links the shop** (`src/components/Chrome.tsx:48`), though `docs/seo/data-and-buyers.md` says no sell page links to the buyers' side (REQ-082). Decide and fix.

## Offer check

Offers in code: sell an iPhone, iPad, MacBook, Samsung Galaxy, Google Pixel, other Android (`0008_price_table.sql`); broken devices; mail-in with a prepaid label; drop-off (setting); business bulk with courier pickup (`/business`); trade-in days (`/events`); used devices for sale (`/shop`, `/buy`, kept apart from the sell side).

No menu or footer lists the device types, broken devices or drop-off. The menu has Devices we buy, Business sales and Events.

| Page family | Shows | Missing |
|---|---|---|
| `/` (`app/page.tsx:62` chips) | all six types, broken, business, drop-off in text | events |
| `/devices` | all six types, broken, business | drop-off, events |
| `/sell-[type]/[place]` (`features/seo/TypePage.tsx`) | other types in the place, business | broken, events |
| `/in/[place]` | all priced types | business, broken, drop-off, events |
| `/worth/...`, `/sell/[model]/[place]` (`features/seo/OfferPage.tsx:69`) | same-type models; place page links its type page | other types, business, events |
| `/offer`, `/trade-in`, `/cash-for` (`features/seo/GridPage.tsx:72`) | same model; type page when a place is set | other types, business (only the office clearout case), events |
| `/business`, `/business/[place]` | business; industries on the national page | single-type links on place pages, events |
| `/business/sell-[type]/[industry]` | other types for that industry | single-device quote link, events |
| `/compare/...` | other models and the other comparison | types, business, events |
| `/how-it-works`, `/faq` | business, devices link | types by name, events |
| `/guides`, `/blog`, `/events` | quote link | types, business |
| `/fr/...` | all models | business, drop-off, events |

Paths in the table are under `src/`.
