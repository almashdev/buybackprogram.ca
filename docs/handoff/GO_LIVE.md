# BuyBack go-live

> **Owner rule 2026-11-24: cards run on Helcim only; nothing runs on Stripe.** Skip every Stripe step below. Instead: in the Helcim account, make an API token (General permissions) and copy the webhook verifier token; put `PAYMENTS_PROVIDER=helcim`, `HELCIM_API_TOKEN`, `HELCIM_VERIFIER_TOKEN` (and `HELCIM_TERMINAL_ID` if there are several) in the server env file and point Helcim's webhook at `/api/webhooks/helcim`. Until then cards are off and every pay page shows the Interac e-Transfer steps. Payouts are sent by e-Transfer from Admin To dos (no payout accounts).


What it takes to put buybackprogram.ca live on the Almash server, in order. Only the clicks a person must make are listed as owner steps; everything else Claude does by API once the sign-in exists. Checked 2026-11-20 against branch `almash-rebuild` (schema 0059). Nothing has been deployed and no DNS was changed.

State today: the build is complete for releases 1 to 5 (part 1); the full check passes locally (types, lint, unit, DB suite, build, smoke, contract, SEO audit, npm audit). No account is open yet: Cloudflare, AWS, Google and Meta were signed out on 2026-11-15 (`account-setup` notes), so no key exists and the server env file has not been written.

## Owner clicks, in order

| # | Area | Exactly what to click | Browser or laptop on | Unblocks |
|---|---|---|---|---|
| 1 | Domain and DNS | Sign in to Cloudflare in the CarmaCars Chrome profile when Claude asks. If `buybackprogram.ca` is not a Cloudflare zone yet: at the registrar, replace the two nameservers with the two Cloudflare shows (2 minutes). Claude then makes every record by API: `@` and `www` and `api` A or CNAME (proxied) to the Almash server, SES DKIM (3 CNAMEs), `mail` MX and SPF, `_dmarc`, Resend records, Search Console TXT; SSL Full (strict); the Turnstile widget | Yes | Everything below |
| 2 | Hosting | Open hub.almash.ca, approve your own BuyBack Admin membership, set the BuyBack break-glass password and its authenticator code. In GitHub (repo settings > Environments > production) confirm the `DEPLOY_HOST` variable is the Almash server's IP (not the CarmaCars server) when Claude asks; Claude adds `PUBLIC_HOST`, `DEPLOY_SSH_KEY` and `TURNSTILE_SITE_KEY` | Yes | Staff sign-in, deploys |
| 3 | Payment account | No card payments come in, so no Stripe account. In the BuyBack business bank account: set the Interac e-Transfer daily sending limit high enough for a day of payouts and add each Finance person as a user with their own login | Yes | Seller payouts |
| 4 | Email domain | Sign in to AWS when Claude asks (skip if the Almash admin key was already pasted for another brand) and click Submit on the SES production access form (Canada Central). Paste the API key of the BuyBack Resend account, or create a free one | Yes | Every email |
| 5 | Google keys | Sign in to Google when Claude asks so it can make the OAuth client (seller Google sign-in, Search Console, Business Profile) and the Maps key; add a card if Google asks for billing for Maps (daily caps keep it near zero). After go-live: Admin > Search, **Connect Google Search Console**; create or claim the Business Profile and verify it (video or postcard) | Yes | Google sign-in, search data, reviews |
| 6 | Meta keys | Sign in to Meta Business when Claude asks so it can make the app and connect the BuyBack Facebook page, Instagram account and WhatsApp number | Yes | Messenger, Instagram, WhatsApp chats, social posts |
| 7 | After the first deploy | In Admin > Settings: approve the privacy policy, terms, bill of sale and bulk agreement once the lawyer has read them; type the drop-off address; confirm payout methods and payout time; paste the two WhatsApp group invite links (`whatsapp_team_group_url`, `whatsapp_sales_group_url`). In Staff > Price table press **These prices are current** for each device type | No (any browser) | Honest copy, drop-offs, onboarding |
| 8 | Optional keys | a picture model on the server's own Ollama (`LLM_VISION_MODEL`, photo reading; touch-ups need no key), the video service, Drive, ad accounts, HubSpot, an IMEI check provider: each feature waits quietly on its fake until its key is in the env file (`OWNER_STEPS.md` steps 27, 28, 34) | Some | Those features only |
| 9 | Apps (separate track) | One developer account for every Almash business: Almash Corp's D-U-N-S number (free, about 2 weeks), Apple Developer ($99 USD a year) and Google Play ($25 once); a free Expo account for the native app builds; Firebase project BuyBack Program for phone alerts (`docs/apps/publish.md`). Exact clicks in OWNER_STEPS 14 and 21 | Yes | Store apps, phone alerts |

Then Claude: writes `/opt/almash/env/buyback.env` from the list below, runs `almash db create buyback` and the migrations, registers `buyback` on the hub (role map, service keys, shared line), runs the CI `deploy` job from `main`, checks `/api/health` (schema 0059), points DNS at the server, submits the sitemap and posts the update.

## Environment variables of the production build

Server env file `/opt/almash/env/buyback.env` (names in `.env.example`). Status: **every value is missing today**, because the file has not been written; the column says what each one waits for.

### Required (the site or its jobs fail without them)

| Variable | What it is | Waits for |
|---|---|---|
| `DATABASE_URL` | `bb_app` role on the server's Postgres, database `buyback` | Claude: `almash db create buyback` |
| `NEXT_PUBLIC_APP_URL` | `https://buybackprogram.ca` | Nothing (value known) |
| `APP_ENV` | `production` | Nothing |
| `SESSION_SECRET` | 32+ random characters | Claude: `almash secret new` |
| `HUB_INTERNAL_URL`, `HUB_PUBLIC_URL`, `HUB_ISSUER` | The hub on the private network and its public address | Hub live on the server |
| `INTERNAL_KEY_ID`, `INTERNAL_KEY_SECRET` | Key the hub signs its calls to BuyBack with | Step 2, hub registration |
| `HUB_KEY_ID`, `HUB_KEY_SECRET` | Key BuyBack signs its calls to the hub with (texts, sign-in) | Step 2 |
| `HUB_NUMBER_ID` | The hub's id of the shared line (`shared`) | Hub comms set up |
| `TICK_SECRET` | The minute scheduler's key | Claude: `almash secret new` |
| `VISITOR_SALT`, `UNSUBSCRIBE_SECRET` | Random | Claude: `almash secret new` |
| `TURNSTILE_SECRET`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Bot check on public forms (the site key is read at run time) | Step 1 |
| `AWS_SES_ACCESS_KEY_ID`, `AWS_SES_SECRET_ACCESS_KEY`, `AWS_SES_REGION` (`ca-central-1`), `AWS_SES_CONFIGURATION_SET`, `SES_SNS_TOPIC_ARN` | Sending and bounce handling | Step 4 |
| `RESEND_API_KEY` | Marketing email and the fallback sender | Step 4 |
| `STORAGE_DIR` (`/data/buyback/files`) or `STORAGE_S3_*` | ID and device photos | Nothing (folder mounted by the deploy) |
| `PAGE_CACHE_DIR` (`/data/page-cache`), `DATA_DIR` (`/data`) | Page store and the disk figure | Nothing (defaults) |
| `BREAK_GLASS` (`off`) | Local Admin sign-in only when the hub is down | Nothing |

### Optional (each feature runs on its fake, or hides its button, until set)

| Variable | Feature | Waits for |
|---|---|---|
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Seller sign-in with Google | Step 5 |
| `GOOGLE_MAPS_KEY` | Street address suggestions | Step 5 |
| `GBP_ACCOUNT_ID`, `GBP_LOCATION_ID`, `GBP_REFRESH_TOKEN` | Google reviews sync | Step 5 (profile verified) |
| `META_APP_SECRET`, `META_VERIFY_TOKEN`, `META_PAGE_TOKEN`, `META_PAGE_ID`, `INSTAGRAM_ACCOUNT_ID`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID` | Messenger, Instagram and WhatsApp chats and posts | Step 6 |
| `INBOUND_EMAIL_SECRET` | Emails to our addresses land on the sale or lead | Step 1 (Email Routing enabled) |
| `FCM_SERVICE_ACCOUNT`, `APP_APPLE_TEAM_ID`, `APP_ANDROID_CERT_SHA256` | Phone alerts and app links | Step 9 |
| `CAREERS_FEED_URL` | Careers page roles (default almash.ca) | Nothing |
| `LLM_URL`, `LLM_MODEL` | The server's own model: assistant wording, intent reading, drafts, guide rewrites | Step 8 |
| `LLM_VISION_MODEL` | Photo reading (on the server's own Ollama) | Step 8 |
| `VIDEO_RENDER_URL`, `VIDEO_RENDER_KEY` | Short videos | Step 8 |
| `GOOGLE_DRIVE_KEY` | Drive photo import | Step 8 |
| `GOOGLE_ADS_TOKEN`, `GOOGLE_ADS_BRIDGE_URL`, `META_ADS_TOKEN`, `META_ADS_BRIDGE_URL` | Ad automation | Step 8 |
| `CRM_API_KEY` | Partner CRM sync | Step 8 |
| `IMEI_PROVIDER`, `IMEI_CHECK_URL`, `IMEI_CHECK_KEY` | Automatic IMEI blacklist and finance check (Intake records it by hand until then) | Step 8 |
| `INTERNAL_KEY_ID_NEXT`, `INTERNAL_KEY_SECRET_NEXT` | Only during a key rotation | Nothing |

### GitHub (repo `almashdev/buybackprogram.ca`, environment `production`)

Variables `DEPLOY_HOST`, `PUBLIC_HOST`, `TURNSTILE_SITE_KEY` (public, for nothing at build time: the form reads it at run time), `APP_APPLE_TEAM_ID`; secret `DEPLOY_SSH_KEY`. The app secrets (`ANDROID_*`, `ASC_*`, `FIREBASE_*`, `PLAY_SERVICE_ACCOUNT_JSON`) only for the apps workflow.

## The books (ledger package) and schema 0059

Migration `0059_ledger_package.sql` puts the shared `@almash/ledger` package (`packages/ledger`, copied unchanged from the Ajar build) under the books. A hybrid port, because BuyBack already had the tables, the sweep and the payables for sellers, partners and tax, which the package's single payable code and kit-payments sweep do not fit. Only the package core functions are installed (`ledger_post`, `ledger_alloc`, `ledger_currency`, `ledger_base`, `ledger_report` and the three `d_*` doors), with the host shims `app.me()` and `app.need_role()` and the view `app.ledger_parties` (sellers, staff, partners). Trial balance, profit and loss, balance sheet, ledger and tax come from the package; the payouts and journal views stay BuyBack's own. Every date in the books is Toronto's (`scripts/ledger-params.mjs`, `TZ = America/Toronto`), and the DB tests use `app.today_toronto()`, with a test that a payout sent at 23:30 Toronto books on its Toronto day. `scripts/ledger-pkg.test.mjs` keeps the migration equal to the package render and is part of `npm test`. The package suite runs with `bash packages/ledger/bin/test-db.sh` (`scripts/check-all.sh`).

## The phone app (`apps/buyback-native`)

Expo SDK 54, built with EAS from this repo; bundle id `ca.buybackprogram.app` (the same id as the older Capacitor shell in `apps/buyback`: submit only one of them to each store; the Expo app is the one to submit, the shell stays as a fallback). It talks to `/api/m/v1` on buybackprogram.ca (`src/features/mobile`, contract test in `npm test`). Sellers, with no account: get a price from the price table, open the phone self-test from the link on their sale page (the link is the only key). Intake staff: connect the phone once with a phone key (Admin > Access makes it; it acts as that staff member, inside their role, and only a write key may receive a device or save a check), see the Intake board, receive a device by scanning or typing its sale code, and answer the intake checklist. The seller's name, contact and payout details and all prices stay off the app. No cookie is used; the key lives in the Keychain or Keystore (optional Face ID). The CI check job type-checks the app and runs its client tests. Not in version 1: phone alerts (Firebase), photo and ID capture (they stay on the staff site), sensor tests (the checks that need a phone sensor are answered by hand and sent marked as typed in), signing up (a seller's account is made on the site).

## Public values at run time

The bot-check site key is read from the page (`<meta name="bb-turnstile">`) and every other public value from the server environment when the container starts. The last build-time read (the site address in `src/lib/site-seo.ts`) now reads its name at run time. `src/lib/public-values.test.ts` fails the build if code reads a `NEXT_PUBLIC_` value or a build-constant key again.

## Production build and smoke test on a fresh database

Run 2026-11-20 on this machine: a new empty Postgres database, every migration (0001 to 0055), `next build` with `APP_ENV=production`, the standalone server behind `server/entry.mjs`, then these checks. All passed.

- `/api/health`: schema 0055, database 0055, state match; every response carries `x-almash-schema: 0055` and a nonce CSP.
- Public pages answer 200: home, `/worth/iphone-13`, `/sell-iphone/toronto`, `/devices`, `/business`, `/faq`, `/contact`, `/shop`, `/careers`, `/fr`, `/sitemap.xml`, `/robots.txt`, `/llms.txt`, `/og`; an unknown address answers 404.
- Private pages redirect with 307: `/staff`, `/admin`, `/staff/disputes` and `/staff-restore` to the hub sign-in, `/account` to the seller sign-in; `/sso/start` sends to `hub.almash.ca/sso/authorize`.
- The home page carries the drawn hero mark, the pause control, the route progress bar and the bot-check site key read at run time.
- `POST /api/tick` refuses without the secret (401) and runs every due job with it.
- A contact form posted to `/api/lead` makes the lead (source recorded) and queues the confirmation email, which waits for the SES keys (step 4).

The full release check before the push (`acabbd9`) also passed: DB suite (r48 port 56 of 56), smoke 385 of 385, contract 72, SEO audit 319 pages with 0 problems, npm audit clean.

## Round 4 (2026-11-25)

No new owner step: the connector file links use `SESSION_SECRET` (already 32 characters or more on the server). Reconnect the connector once after deploy so the four new tools appear.
