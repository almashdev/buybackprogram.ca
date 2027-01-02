---
name: Keyword report and offer check
description: Target queries, who ranks, gaps and which page families show every offer (almash REQ-012)
---
# Keyword report: BuyBack Program (25 Dec 2026, updated 2 Jan 2027)

Read from the code on `main` (the site is not live). Web search: a US-based search tool, so "who ranks now" lists pages it returned, not a measured Canadian rank.
Search volumes are not included. They come once Search Console is connected.

## Keywords by intent

State: **has** = a page targets it, **weak** = a page exists but does not target it well or may not be indexed, **missing**.

| Keyword | Intent | Our page | State | Who ranks now |
|---|---|---|---|---|
| sell my iPhone / iPad / MacBook (no model, no city) | sell, head | `/sell-iphone` and the five other type pages | has |  [PayMore iPhone](https://paymore.ca/sell-iphone-for-cash/), [PayMore MacBook](https://paymore.ca/sell-macbook-for-cash/), [PayMore iPad](https://paymore.ca/sell-ipad-for-cash/) |
| sell my phone Canada, buyback program | sell, head | `/` | has | [SellCell](https://www.sellcell.com/canada/), [Reebelo](https://reebelo.ca/sell-phone), [Mobile Klinik](https://mobileklinik.ca/sell-your-phone), [Best Buy](https://www.bestbuy.ca/en-ca/event/cell-phone-trade-in-program/bltaa821942a7fed418) |
| sell iPhone Toronto | sell, local | `/sell-iphone/[place]`, `/sell/[model]/[place]`, `/offer/[model]/in/[place]` | weak: the first two need 3 paid sellers per place | [SellFoneNow](https://sellfonenow.com/sell-iphone-toronto), [PayMore](https://paymore.ca/regions/toronto/sell-iphone), [Kijiji](https://www.kijiji.ca/b-phone-tablet/city-of-toronto/iphone-15-pro-max/k0c132l1700273) |
| sell phone for cash near me | sell, local | `/in/[place]` | weak: mail first, no walk-in location | [Kijiji](https://www.kijiji.ca/v-cell-phone/hamilton/sell-your-phone-in-hamilton-same-day-cash-new-used/1740102288), [PayMore](https://paymore.ca/sell-cellphone-for-cash) |
| how much is my [model] worth | price | `/worth/[model]`, `/fr/valeur/[model]` | has | [Mobile Klinik](https://mobileklinik.ca/blog/how-much-is-an-iphone-13-worth/) (one post per model) |
| sell Samsung Galaxy, sell Google Pixel | sell | `/sell-samsung-galaxy`, `/sell-google-pixel`, `/worth/[model]` | has |  [BankMyCell](https://www.bankmycell.com/sell/google), [Mobile Klinik](https://mobileklinik.ca/trade-in/) |
| sell broken or cracked iPhone | condition | `/sell-broken`, `/worth/[model]` | has |  [BankMyCell](https://www.bankmycell.com/blog/sell-broken-iphones/), [Swappa](https://swappa.com/blog/selling-broken-for-parts-devices/) |
| sell locked or blacklisted phone | condition | `/faq` and `/sell-broken` (carrier lock, activation lock, blacklist) | has |  [SellCell](https://sellcell.com/sell-locked-iphone), [BankMyCell](https://www.bankmycell.com/blog/sell-blacklisted-phones-bad-esn-imei) |
| trade in vs sell iPhone, Apple trade in Canada | compare | `/compare`, `/compare/sell-vs-trade-in/[model]` | has |  [WhistleOut](https://whistleout.ca/CellPhones/Guides/where-to-sell-your-iphone-in-canada), [Apple](https://www.apple.com/ca/shop/goto/trade_in), [BankMyCell](https://www.bankmycell.com/blog/sell-vs-trade-in-iphone) |
| where to sell your phone in Canada | compare | `/compare` | has |  [BankMyCell guide](https://www.bankmycell.com/blog/canada-20-ways-to-sell-your-old-smartphone-for-top-dollar/) |
| bulk device buyback business Canada, IT asset recovery | business | `/business` (names IT asset recovery and the wipe), `/business/sell-[type]/[industry]` | has |  [PayMore](https://paymore.ca/business-services/), [Mobile Klinik](https://mobileklinik.ca/business-accounts), [Quantum](https://oecm.ca/supplier-partners/quantum-lifecycle-partners-lp/) |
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
| Can I sell a locked phone? | `/faq` and `/sell-broken`: carrier lock and activation lock |
| How do I check if my phone is blacklisted, and do you buy it? | `/faq`, `/sell-broken` |
| Is my parcel insured? | `/faq` |
| What should I send with it (charger, box)? | `/faq` |
Competitor question sources: [GoRecell FAQ](https://gorecell.ca/faq), [PayMore](https://paymore.ca/sell-iphone-for-cash/).

## Gaps, ranked (all built but 3, which needs real prices)

1. Built: a page per device type, `/sell-[type]` (`src/features/seo/TypeHub.tsx`).
2. Built: one page for "sell my model in city". `/sell/<model>/<place>` redirects to `/offer/<model>/in/<place>` (`sellTwin` in `src/lib/seo/grid.ts`).
3. Open, Admin: the models added in `db/migrations/0105_new_models.sql` have no price, so they say "ask us". Add real prices in Admin, Prices.
4. Built: blacklist, parcel insurance, what to put in the box, carrier lock (`src/features/home/content.ts`).
5. Built: the broken-device page `/sell-broken` (`src/features/seo/BrokenPage.tsx`).
6. Built: the general "where to sell your phone in Canada" guide on `/compare` (`src/features/seo/ways.ts`).
7. Built: the offer bar and the six device types on every public seller page (`src/components/OfferBar.tsx`).
8. Built: the seller footer has no shop link (`src/components/Chrome.tsx`).

Still needs the owner: Search Console (no volume or rank is stated without it), real reviews before any review page, and how far French goes.

## Offer check

Every public seller page ends with the offer bar: one device, several, business, broken, mail or drop-off, price alerts, bonus codes, trade-in days, and a link to each of the six device type pages. The home page has a section for each. The shop and buyers' pages are kept apart (REQ-082). `src/features/offers/families.test.ts` holds it.
