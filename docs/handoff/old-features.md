# Old features: kept or dropped (REQ-053)

Source: `docs/handoff/EXISTING.md`, the earlier build read file by file (`main` at `d4e4ff4` and the side branch `claude/update-contact-info-7Wnbx`). Every page, section, route, form and integration it lists is below. Kept rows name the file that holds the feature today; Dropped rows give the reason from BUILD_PLAN.md or EXISTING.md "Keep / replace". `npm run check:old-features` fails when a Kept path does not exist.

## Pages, sections and routes

| Old item | Kind | Status | Current path (Kept) or reason (Dropped) |
|---|---|---|---|
| Home `/` as one long page with in-page anchors | page | Kept | `src/app/page.tsx` |
| Hero (headline, two calls to action, sample quote card) | section | Kept | `src/features/home/HeroDevices.tsx`, `src/features/home/content.ts` |
| Hero stat strip (10,000+ phones, 500+ sellers) | content | Dropped | Unverified claims (EXISTING.md quality notes, Claims; Competition Act) |
| Instant estimator, anchor estimator (steps, progress bar, bulk branch) | section | Kept | `src/features/home/Estimator.tsx`, `src/app/api/quote` |
| How it works (4 steps), anchor how-it-works | section | Kept | `src/app/page.tsx`, `src/features/home/content.ts` |
| Lead form panel, anchor get-offer | section | Kept | `src/app/page.tsx`, `src/features/forms/LeadForm.tsx` |
| Business sales, anchor business-sales | section | Kept | `src/app/page.tsx`, `src/app/business` |
| Why us (6 cards) | section | Kept | `src/features/home/content.ts` |
| Reviews (four hard-coded testimonials) | section | Dropped | Unverified testimonials with no source (EXISTING.md "Keep / replace") |
| FAQ (8 questions), anchor faq | section | Kept | `src/app/page.tsx`, `src/app/faq` |
| CTA banner | section | Kept | `src/app/page.tsx` |
| Contact, anchor contact | section | Kept | `src/app/page.tsx`, `src/app/contact` |
| Navigation and footer | section | Kept | `src/app/layout.tsx` |
| Blog list `/blog` | page | Kept | `src/app/blog/page.tsx` |
| Blog post `/blog/<slug>` (now sanitised) | page | Kept | `src/app/blog/[slug]/page.tsx`, `src/lib/sanitize.ts` |

## Forms

| Old item | Kind | Status | Current path (Kept) or reason (Dropped) |
|---|---|---|---|
| Lead form (model, storage, condition, notes) | form | Kept | `src/features/forms/LeadForm.tsx`, `src/app/api/lead/route.ts` |
| Business sales form (company, device count band, notes) | form | Kept | `src/features/forms/LeadForm.tsx` |
| Contact form | form | Kept | `src/features/forms/LeadForm.tsx` |
| Posting forms cross-origin to `almash.ca/api/contact` | form target | Dropped | Replaced by own capture and lead with Turnstile and consent, then the hub contract (EXISTING.md "Keep / replace") |

## Data, content and integrations

| Old item | Kind | Status | Current path (Kept) or reason (Dropped) |
|---|---|---|---|
| Device catalogue (6 types, 70 models incl. Android) and base prices | data | Kept | `db/migrations/0008_price_table.sql` |
| Condition, storage and carrier multipliers | data | Kept | `db/migrations/0008_price_table.sql` |
| GTA town list | data | Kept | `db/migrations/0020_kit_places.sql`, `db/migrations/0011_seo_pages.sql` |
| Brand tokens navy and amber, wordmark | brand | Kept | `src/app/globals.css` |
| Fonts Sora and Plus Jakarta Sans | brand | Kept | `src/app/layout.tsx`, `src/app/fonts` |
| Favicons | brand | Kept | `public/icon.svg`, `public/apple-icon.png` |
| Root title, description and Open Graph | SEO | Kept | `src/app/layout.tsx` |
| Hub blog feed (`almash.ca/api/blogs`) | integration | Kept | `src/server/blog.ts` |
| WhatsApp, call and email buttons (numbers from settings) | integration | Kept | `src/app/page.tsx` |
| Vercel Analytics | integration | Dropped | First-party beacon only (EXISTING.md "Keep / replace"; hosting rule) |
| `ignoreBuildErrors`, unoptimised images, placeholder assets, unused shadcn and form libraries | config | Dropped | Build hygiene (EXISTING.md "Keep / replace") |

## Side branch `claude/update-contact-info-7Wnbx`

| Old item | Kind | Status | Current path (Kept) or reason (Dropped) |
|---|---|---|---|
| Clients with a business flag | data | Kept | `src/app/business`, `src/features/bulk/BulkCard.tsx` |
| Pricing multipliers table and Admin pricing page | admin page | Kept | `db/migrations/0008_price_table.sql` |
| Submissions with devices (IMEI, photos, prices), seller submission page | portal | Kept | `src/app/sale`, `src/app/my-request` |
| Admin submissions, quotes and payouts | portal | Kept | `src/app/staff` |
| Resale inventory, public `/shop` and `/shop/<number>` | page | Kept | `db/migrations/0030_resale_shop.sql`, `src/app/shop/page.tsx`, `src/app/shop/[number]/page.tsx` |
| Buy now with Stripe Checkout and resale orders | feature | Dropped | A request to buy is a lead; card checkout waits for the returns policy, HST and a Stripe account (OPEN_QUESTIONS 7) |
| "Free shipping across Canada" | content | Dropped | Not a set policy (Competition Act) |
| Admin password cookie and service-key reads | auth | Dropped | Replaced by hub SSO with two-step sign-in and the door |
