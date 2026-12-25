# BuyBack Program master spec

What BuyBack Program is, what it sells, pricing and fees, roles and portals, workflows, integrations and accounts, the owner's rules, what is done, what is open and known bugs. Written Dec 4, 2026 (sections 8 to 10 updated Dec 23) for the move to the Claude Code project (one project for all businesses, one repo each).

How to use it: this file summarises. The rules with the owner's words, dates and Done when lines are in `docs/owner/requirements.md` (REQ ids below). Build detail: `CLAUDE.md`, `docs/handoff/` (BUILD_PLAN, OPEN_QUESTIONS, SEO_PAGES, GO_LIVE, OWNER_STEPS), the knowledge base and `docs/releases/`. Rules for every Almash business: almashdev/almash `docs/owner/requirements.md` and its master spec. Never write account, card or ID numbers, keys or personal details here.

## 1. What it is

Buys used phones, tablets and laptops in Canada (iPhone, iPad, MacBook, Samsung, Pixel and other Android). Sellers get an instant estimate, a real offer, mail in or drop off the device, have it inspected and get paid. Businesses sell fleets of devices through the bulk desk. It is a phone buyback business, not vehicles. Domain: buybackprogram.ca.

## 2. Offerings

- Instant estimate and offer for used devices
- Mail-in with a prepaid label, or drop-off with same-day inspection
- Bulk desk for businesses, with courier pickup above a quantity
- Resale shop (card checkout later)

## 3. Pricing and fees

Every price and fee is a setting an Admin can change, never a constant in code. Values marked OPEN_QUESTIONS are working defaults the owner has not confirmed.

- One price table in the database (model x storage x condition), edited by Admin or Sales; the estimator, offers and SEO pages read only that table (OPEN_QUESTIONS 1)
- Four grades: Like new, Good, Fair, Broken; the final offer is repriced after inspection, free return within 7 days if declined (OPEN_QUESTIONS 5)
- Payouts by Interac e-Transfer, recorded in a payout ledger; large payouts need Admin approval (OPEN_QUESTIONS 2)

## 4. Roles and portals

| Role | Does |
|---|---|
| Admin | Everything |
| Sales | Offers, bulk desk, price table |
| Intake | Receiving and inspection |
| Finance | Payouts |
| Seller | Sell requests, offers |
| Business seller | Bulk sales and payout statements |

Staff sign in through the Almash hub (single sign-on). Every Admin upgrade also goes to each relevant staff portal. Hiring pages feed the central Almash careers page.

## 5. Workflows

- Estimate > sell request > offer > accepted > label or drop-off > received > inspected > final offer accepted > paid out (or device returned)
- Bulk: enquiry > device list > bulk offer > pickup > count and inspect > payout statement

## 6. Integrations and accounts

| Service | Use |
|---|---|
| Almash OVH server | App container behind Caddy, Postgres from migrations, storage, scheduler |
| Cloudflare | DNS, proxy, WAF, Turnstile |
| GitHub | Source of truth for code and database; CI |
| Amazon SES | Every email |
| Phone | the shared Almash Quo line through the hub |
| Payments | No card payments in. Payouts by Interac e-Transfer, and by Airwallex once its keys are set |
| Google | Workspace mailbox and aliases, Search Console |
| Paid AI API | The agents, the staff assistant, page drafts and photo reading. The live chat is plain code |
| App stores | Almash Corp Apple and Google developer accounts |
| Almash hub | Single sign-on, shared phone line, lead inbox, internal API `/internal/v1` |

## 7. The owner's rules (summary; full wording in the REQs)

- REQ-001 Port the CarmaCars Nov 28 hotfixes
- REQ-002 One infrastructure like CarmaCars; OpenClaw removed
- REQ-003 Every CarmaCars upgrade and fix is ported here by copying the code
- REQ-004 SEO pages built from the CarmaCars SEO spec as the template
- REQ-005 An app launched on the App Store and Google Play, ranking high
- REQ-006 Live, with every part of the setup working
- REQ-007 Own branding everywhere; the owner's name never public
- REQ-008 Shared staff tools from CarmaCars: central inbox, hottest leads first, PDF signing, tips, call helper
- REQ-009 Growth: Growth operator role, backlinks, ChatGPT profile, social content calendar, holiday promos
- REQ-010 Investor portal and self-healing site
- REQ-011 The shared Almash phone line
- REQ-012 Card processor: Stripe and Helcim are out
- REQ-013 The master spec and this file hold everything; nothing lives only in chat
- REQ-014 BuyBack tests the phones it buys
- REQ-015 BuyBack buys phones, not vehicles

Also from the shared working rules (CLAUDE.md): output is final; answer, next steps, validation, edge cases; one combined CI run per release; fixes to a live site ship as hotfixes; push finished work without asking; plain short English, no em dashes; never guess a value.

## 8. What is done (Dec 25, 2026)

Built and passing the full checks. Not live: buybackprogram.ca has to be bought first (`docs/handoff/GO_LIVE.md`).

- Website, portals and phone app on one code base; database migrations up to 0109.
- Search pages on the shared visual board with real local data, sitemaps and share images.
- Lead dashboard, live chat in plain code, grouped alerts, spend guard on AI calls, growth tools (offers, first-call wins, email look).
- Market prices read eBay, own buys and a manual sample.
- Phone app for iPhone and Android in apps/buyback-native; the store accounts and submission are owner steps.

Status of each instruction, with proof: `docs/owner/requirements.md`.

## 9. What is open

1. eBay keys (owner step) before eBay prices are read.
2. Airwallex keys (owner step) before direct deposit is offered.
3. The app on the App Store and Google Play (owner accounts).
4. Open questions and their defaults: `docs/handoff/OPEN_QUESTIONS.md`.

## 10. Known bugs and gaps

- No page yet where an Admin makes a phone key for another staff member, so only an Admin can sign in to the app as staff.
- Nothing else known beyond section 9. New ones go to `docs/owner/requirements.md` the same day.
