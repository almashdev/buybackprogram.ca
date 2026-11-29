# BuyBack: what the existing repo already does

Source read: `almashdev/buybackprogram.ca` at commit `d4e4ff4` (every file except the 57 stock shadcn files in `components/ui/`, which are unmodified generator output). Built with v0; the README still links the v0 project and says every merge to `main` auto-deploys (Vercel).

## Stack and versions

- Next.js 16.1.6 (App Router), React 19.2.4, TypeScript 5.7.3, Tailwind CSS 4.2 (`@tailwindcss/postcss`), shadcn/ui "new-york" with Radix 1.x/2.x, lucide-react 0.564, react-hook-form 7 + zod 3 (installed, not used by the forms), recharts, embla, sonner, vaul, date-fns 4, next-themes. pnpm lockfile.
- `@vercel/analytics` 1.6.1 in the root layout (third-party analytics).
- Fonts: Sora (body, `--font-sora`) and Plus Jakarta Sans 500 to 800 (display, `--font-clash`) through `next/font/google` (self-hosted at build).
- `next.config.mjs`: `typescript.ignoreBuildErrors: true`, `images.unoptimized: true`. No `output: 'standalone'`, no headers, no redirects.
- No database, no Supabase, no server actions, no API routes, no middleware, no environment variables used anywhere.

## Pages and routes

| Route | What it does |
|---|---|
| `/` | One long page of sections in this order: Navigation, Hero, Estimator (`#estimator`), How it works (`#how-it-works`), Lead form (`#get-offer`), Business sales (`#business-sales`), Why us, Reviews, FAQ (`#faq`), CTA banner, Contact (`#contact`), Footer. Nav links are in-page anchors. |
| `/blog` | Server page; fetches `https://almash.ca/api/blogs?source=buybackprogram` (revalidate 3600 s) and lists cards (image, date, title, excerpt). Empty list on any error. |
| `/blog/[slug]` | Fetches `.../api/blogs?source=buybackprogram&slug=<slug>`, `generateMetadata` from the post, `notFound()` when missing, renders `content_html` with `dangerouslySetInnerHTML`. |

No `robots`, `sitemap`, `manifest`, `not-found`, `about`, `faq`, `contact`, legal (privacy/terms) or model pages exist.

## Sections (content worth keeping)

- **Hero**: "Sell your phone. Get Paid Today." headline, two CTAs (estimate, business sales), stat strip "10,000+ Phones Bought", "500+ Happy Sellers", "Same Day", and a sample quote card (iPhone 15 Pro, $650 to $720).
- **Instant estimator** (`components/sections/estimator.tsx`, client only): device type > model > storage > carrier > condition > quantity; three-step progress bar; result range; "10+ (Bulk)" quantity sends the visitor to Business sales instead of a price.
  - Device catalogue: 6 types and 70 models: iPhone 11 to 16 incl. SE 2/3 (25), iPad (9), MacBook Air/Pro M1 to M4 (10), Samsung Galaxy S22 to S24, A34/A54, Z Fold 5, Z Flip 5 (13), Google Pixel 6 to 9 (9), Other Android: OnePlus 11/12, Motorola Edge 40/50, Sony Xperia 1 VI, "Other" (6).
  - Base price per model (CAD, for 128 GB, like new, unlocked), e.g. iPhone 16 Pro Max 950, iPhone 11 200, MacBook Pro 16" M4 2000, Galaxy S24 Ultra 700, Pixel 9 Pro XL 620, "Other" 180. Full table is in the file; it is the seed of the price table.
  - Multipliers: condition like new 1.00, good 0.85, fair 0.68, damaged 0.45; storage 64 GB 0.93, 128 GB 1.00, 256 GB 1.08, 512 GB 1.16, 1 TB 1.25; carrier unlocked 1.00, locked 0.90. Range shown = result x 0.92 to x 1.05, each rounded to the nearest $5.
  - Badges: iPhones, Android, iPads, MacBooks, Damaged devices, Bulk / Business.
- **How it works** (4 steps): enter details, instant estimate (no signup), drop off or ship, paid same day.
- **Lead form** side panel: "Response within 2 hours", payment methods Cash, Interac, Crypto, Cheque, "Toronto & GTA, local pickup or ship anywhere in Canada", WhatsApp button.
- **Business sales**: benefits (10 to 500+ devices, simple agreements, lump-sum payment, GTA pickup, all industries: offices, retail, healthcare, construction, schools), WhatsApp/call button, bulk form.
- **Why us** (6 cards): same-day payment, fair market offers, we buy damaged too, local Toronto pickup, safe and secure (receipts, data wiped), no listing hassle (vs Facebook Marketplace and Kijiji).
- **Reviews**: four hard-coded testimonials with first name + initial, city and device. No source, no rating data, no schema markup.
- **FAQ** (8 Q&As): offer speed, payment (cash, e-Transfer, crypto BTC/ETH/USDC, cheque, same day), devices bought (phones, iPads, MacBooks; not watches or earbuds), damaged devices, multiple devices, service area (Toronto, Mississauga, Brampton, North York, Scarborough, Markham; rest of Ontario by mail), bulk process, data wiping.
- **Contact**: a sales@ mailbox on the brand domain, the business phone line, "Toronto & the GTA", short contact form, WhatsApp button.
- **Brand**: navy `#0F1B2D` (theme colour) and amber accent (`amber`, `amber-light`, `navy`, `grey-text` tokens in `app/globals.css`), "B" amber tile logo with "BuyBack" white + "Program" amber wordmark. Favicons `icon.svg`, `icon-light/dark-32x32.png`, `apple-icon.png`; logo files are v0 placeholders.
- Root metadata: title "BuyBackProgram | Sell Your Phone, Get Paid Today | Toronto & GTA", description, keywords, Open Graph (`en_CA`, no image).

## Forms and where submissions go

All three are client components posting JSON cross-origin to `https://almash.ca/api/contact` with `source: "buybackprogram"`; success is HTTP 201, otherwise the server's `error` text or a generic message.

| Form | Fields sent |
|---|---|
| Lead form (`#get-offer`) | name, email, phone, `inquiry` = device model (free text), `form_data` {storage, condition, notes} |
| Business sales | contactName as name, email, phone, `inquiry` = device types, `form_data` {companyName, deviceCount band (10-25 ... 250+), notes} |
| Contact | name, email, `inquiry` = message, empty phone and form_data |

The estimator result is not saved and not carried into the lead form; the visitor re-types the model.

## Data, backends, integrations

- Almash central API (`almash.ca/api/contact` for leads, `almash.ca/api/blogs` for posts). No auth, no key.
- WhatsApp click-to-chat links (`wa.me/<business line>`), `tel:` and `mailto:` links.
- Vercel Analytics. Nothing else (no email provider, no payments, no captcha, no CRM).
- Environment variable names used: none.

## Quality notes

- **Security**: no secrets in the repo. Blog post HTML from the central API is injected unsanitised (`dangerouslySetInnerHTML`), so the site trusts the hub's HTML completely; sanitise on render. Forms have no captcha, honeypot, rate limit or consent checkbox (CASL), and the browser posts straight to almash.ca (CORS must stay open there). No security headers or CSP.
- **Claims**: "10,000+ phones bought", "500+ happy sellers", "same-day payment", "response within 2 hours" and the four testimonials are unverified; keep only what is true (Competition Act), and never mark the testimonials up as reviews unless they are real.
- **Pack mismatch fixed**: the site already buys Samsung, Pixel and other Android and says it does not buy watches or earbuds; the pack's "Apple only at launch" default was changed (OPEN_QUESTIONS 4).
- **Payout methods**: the site promises cash, Interac, crypto and cheque, same day; the pack default is e-Transfer only (OPEN_QUESTIONS 2 now records this).
- **SEO basics missing**: no sitemap, robots, canonical, JSON-LD, OG image, model pages or legal pages; one H1 on a single long page.
- **Build hygiene**: `ignoreBuildErrors: true` hides type errors; `images.unoptimized` plus raw `<img>` in the blog; two `globals.css` files (`styles/globals.css` unused); v0 placeholder images and logo; `.gitignore` lists v0 runtime files; footer year hard-coded "(c) 2025"; nav scroll handler sets a state both branches ignore; emoji used as icons; package name `my-project`; zod/react-hook-form installed but unused; about 45 unused shadcn components.
- **Hard-coded values**: phone, WhatsApp number, email, prices, multipliers, service-area towns and stats are all in component code.

## Keep / replace

| Keep (move into the new structure) | Replace |
|---|---|
| URLs `/`, `/blog`, `/blog/[slug]` and the `#estimator`, `#get-offer`, `#business-sales`, `#faq`, `#contact` anchors | Hard-coded price maps: seed `device_models` / `device_prices` from them, then delete |
| All section copy (hero, how it works, why us, FAQ, business benefits, contact) | Cross-origin `almash.ca/api/contact` posts: own capture + lead (hub contract), Turnstile, consent |
| Estimator UX (steps, progress bar, bulk branch) and its multipliers as the first pricing rules | Vercel Analytics: first-party beacon |
| Brand tokens, fonts, wordmark, favicons | Unsanitised blog HTML: sanitise, or move posts into the repo's guides |
| Device list incl. Android brands; GTA town list as the place-set seed | Unverified stats and testimonials |
| WhatsApp, call and email buttons (wired to the shared line) | `ignoreBuildErrors`, unoptimised images, placeholder assets, unused deps |

## Side branch claude/update-contact-info-7Wnbx

Read 2026-11-15 (one commit `ae0e0e6`, "Build full backend and portal system for BuyBackProgram.ca", never merged into `main`). It adds a Supabase backend (`supabase/migrations/001..003`), a seller `/account`, an `/admin` portal, a resale shop with Stripe Checkout and API routes to the old v0 site. Item by item against `almash-rebuild`:

| Item on the branch | Decision |
|---|---|
| `bbp_clients` with a B2B flag and the Admin B2B toggle | Already in almash-rebuild: `app.seller`, business sellers and bulk leads with company (sale kind `bulk`). |
| `bbp_pricing_multipliers` + Admin pricing table, estimator reading `/api/pricing` | Already in almash-rebuild: `app.device_price` price table, Staff, Price table with import and review, the estimator and every quote read it. |
| `bbp_submissions` + `bbp_submission_devices` (IMEI, photos, auto, admin and final price), multi-device submit form, seller submission page with quote accept or decline | Already in almash-rebuild: sell requests, `app.sale` and `app.sale_device` (IMEI, serial, grading, final price), seller account and sale pages, offer acceptance with the bill of sale, device photos. |
| Admin submissions, quote and payout routes, `bbp_payouts` | Already in almash-rebuild: Staff Sales, Intake, Payouts (ledger, ID and IMEI gates, approval limits). |
| `bbp_resale_inventory` + Admin resale pages, public `/shop`, `/shop/<id>` with photos and specifications | **Ported now** (`0030_resale_shop`): Staff, Shop (Sales, Intake, Admin), public `/shop` and `/shop/<number>`, photos, a bought device listed only after payout, wipe and a clear IMEI check. |
| Buy now with Stripe Checkout, `bbp_resale_orders` with shipping address, tracking and ship button, success page | Not ported now: a request to buy is a lead (kind `buy`) and Sales arrange payment and hand-over. Card checkout waits for the returns policy, HST and a Stripe account (OPEN_QUESTIONS 7). |
| "Free shipping across Canada" on the device page | Not ported: not a set policy (Competition Act). |
| Admin password login cookie, service-key Supabase reads from pages, `.env` names | Not worth porting: replaced by hub SSO with two-step sign-in and the door. No secrets were in the branch. |
| Estimator change to read the API price table | Already in almash-rebuild (server-side quote from the price table). |
