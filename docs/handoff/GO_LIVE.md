# BuyBack go-live

The steps that put buybackprogram.ca live, in order. Do not skip ahead: each step needs the one before it. Checked against the code on 2027-01-02 (schema 0196).

**State today:** the site, the database and the phone app are built. Nothing is deployed, because nobody owns the domain yet. The Almash server is running.

"Workflow" means GitHub, `almashdev/almash`, Actions, the name, **Run workflow**. "Secret" means a name whose value never goes into the code, a chat or a document.

| # | Who | What to do | How to see it worked |
|---|---|---|---|
| 1 | Owner | Buy **buybackprogram.ca** at a registrar that sells .ca names, in the company's name (.ca needs a Canadian owner). Turn on auto-renew | The registrar lists the domain with an expiry date |
| 2 | Owner | Cloudflare, **Add a domain**, type buybackprogram.ca, Free plan. Copy the two name servers into the registrar. If the platform's Cloudflare token cannot see the new zone, add the zone to the token | Cloudflare shows the zone as **Active** (minutes to a day) |
| 3 | Claude | Workflow `server-provision`, steps `certs`, then steps `github` | The run is green. The repository's environment `production` has `DEPLOY_HOST`, `DEPLOY_KNOWN_HOSTS`, `PUBLIC_HOST` and `DEPLOY_SSH_KEY` |
| 4 | Owner | Make the accounts and keys of the table "Keys" below. Only the first group is needed to open | Each key has a name in the password manager |
| 5 | Owner | GitHub, this repository, Settings, Environments, `production`, secret **`APP_SECRETS`**: one `NAME='value'` line for each key | GitHub shows the secret with today's date |
| 6 | Claude | Workflows `ses-env` (Amazon SES) and `ai-env` (the paid AI service), when another brand has not run them already | Both runs are green |
| 7 | Claude | Merge the release to `main`. In this repository: Actions, **ci**, Run workflow on `main`, action `deploy` | The deploy job is green. It migrates, starts the new version, checks it, and goes back by itself if a check fails |
| 8 | Claude | Workflow `server-dns`, app `buyback`: `check`, then `apply`, then `location` (the live map needs it) | `https://buybackprogram.ca/api/health` answers `ok`, with `schema` and `db_schema` both 0196 or newer and equal |
| 9 | Claude | Workflow `ses-dns` for buybackprogram.ca | The run lists the DKIM, MX, SPF and DMARC records. Amazon SES shows the domain as verified |
| 10 | Owner, then Claude | Cloudflare, buybackprogram.ca, Email, Email Routing, **Enable**. Then Claude runs workflow `email-routing`. Press the link in the email Cloudflare sends to the mailbox | An email to hello@buybackprogram.ca arrives in the mailbox |
| 11 | Owner | Open hub.almash.ca, approve your BuyBack Admin membership, then open buybackprogram.ca/staff | You land on Today as an Admin. Then do "Before it happens" under Lost authenticator below |
| 12 | Claude | Test email: on buybackprogram.ca, send the contact form with a mailbox you can read | The confirmation email arrives from buybackprogram.ca, not in spam |
| 13 | Claude | Test photo: make a test sale, add one device photo on the sale page, run the deploy again, open the photo | The photo still opens after the second deploy |
| 14 | Admin | First prices: Price table. Check each device type, correct what is wrong, press **These prices are current**. Then fill **Models with no price** (70 newer models wait for a first price) | The home page gives a price, not "ask us". Repeat every two weeks: after 14 days an unconfirmed price shows "ask us" |
| 15 | Admin | Settings: approve the legal texts once the lawyer has read them, type the drop-off address and the Mailing address (it is in the project notes, never in this repository; email footers show it, and it switches no email on), confirm the payout methods and the payout time, paste the two WhatsApp group links | The public pages show the approved texts |
| 16 | Admin | Academy, then **Agent settings**: switch on one agent, read its work for a few days, then the next | The card says it is on, and its work shows under What the agents did |
| 17 | Owner, then Claude | Search Console: add the domain for the company account and send Claude the `google-site-verification=` text. Claude runs workflow `dns-txt`. Then Admin, Search, **Connect Google Search Console** | Search Console shows the property as verified and the sitemap as read |
| 18 | Claude | One full test sale: quote, offer, sign, receive, test, final offer, payout record, certificate. Then delete the test data | Every email arrived and the sale reached Paid out |

The phone app has its own list and does not hold up the site: `docs/apps/native-publish.md`.

## Keys

Names only. The last column says what happens without it.

**Needed to open**

| Name | Where it comes from | Without it |
|---|---|---|
| `TURNSTILE_SECRET`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Cloudflare, Turnstile, Add widget, buybackprogram.ca | Forms work with no bot check. Do not open like this |
| `MOBILE_ELEVATE_SECRET` | 32 or more random characters | The app cannot send money |
| `FILE_LINK_SECRET` | 32 or more random characters | Investor file links are signed with the session secret instead |

**Soon after**

| Name | Where it comes from | Without it |
|---|---|---|
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google Cloud, Credentials, OAuth client (web), redirect `https://buybackprogram.ca/account/sign-in/google/callback` | No Google button. Search Console cannot be connected |
| `EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET` | developer.ebay.com, application keys, production | Market prices has no eBay samples |
| `AIRWALLEX_CLIENT_ID`, `AIRWALLEX_API_KEY` | Airwallex, Developer, API keys (the Almash account) | Payouts go by e-Transfer. Direct deposit stays hidden |
| `IMEI_PROVIDER`, `IMEI_CHECK_URL`, `IMEI_CHECK_KEY` | The device check provider you choose (`IMEI_PROVIDER` is `http`) | Intake records each check by hand |
| `INBOUND_EMAIL_SECRET` | Random, the same value in the email worker (`infra/cloudflare/email-forwarder`) | Replies stay in the mailbox and do not land on the sale |
| `GOOGLE_MAPS_KEY` | Google Cloud, key limited to the Places API | No street suggestions |

**Phone app:** `FCM_SERVICE_ACCOUNT`, `APP_APPLE_TEAM_ID`, `APP_ANDROID_CERT_SHA256`, `GOOGLE_IOS_CLIENT_ID`, `GOOGLE_ANDROID_CLIENT_ID` on the server. The build keys (Apple, Google Play, Expo, Firebase) are GitHub secrets, listed in `docs/apps/native-publish.md`.

**Optional:** Messenger, Instagram and WhatsApp (`META_*`, `WHATSAPP_*`, `INSTAGRAM_ACCOUNT_ID`), Google reviews (`GBP_*`), short videos (`VIDEO_RENDER_*`), Drive import (`GOOGLE_DRIVE_KEY`), ads (`GOOGLE_ADS_*`, `META_ADS_*`), the partner CRM (`CRM_API_KEY`), the Apple Wallet pass (`WALLET_*`). Every name is in `.env.example`.

**Made on the server, never by hand:** the database address, the session, tick, visitor and unsubscribe secrets, and the hub keys.

> To change a secret later: a deploy never replaces a value whose name ends in `_SECRET` or `_PASSWORD` once the server has one. Change it on the server.

## Lost authenticator: how to get back in

Staff sign in at hub.almash.ca, so the authenticator belongs to the hub, not to this site. The hub has one owner.

**Before it happens (owner, 10 minutes, once)**

1. Keep the ten recovery codes the hub shows once at the first sign-in in the password manager. Each works once.
2. Prepare the spare Admin sign-in of this site. On a computer with this repository and `npm ci` done:
   `BREAK_GLASS_PASSWORD='a pass phrase of 16 characters or more' node scripts/break-glass.mjs sql`
   Scan the printed address with an authenticator app on a second device. Keep the pass phrase in the password manager.
3. On the server, `sudo almash db psql buyback`, paste the three printed lines. It stays closed until the switch below is on.

**A staff member lost it**

The owner opens the hub, **Staff**, the person, **Reset authenticator**. Their sessions end, and they set up a new one at the next sign-in. Only the owner sees this page. An Admin of this site cannot do it.

**The owner lost it, with a recovery code**

1. Sign in at the hub with the password. At the code step, type a recovery code.
2. The hub page has no button to reset your own authenticator. Do the steps below while you have codes left.

**The owner lost it, with no recovery code**

1. Someone with access to the server runs `sudo almash db psql hub`, then:
   `set default_transaction_read_only = off;`
   `select app.second_factor_reset(id, id) from hub.staff where is_owner;`
2. Sign in at the hub with your password. It asks you to set up a new authenticator and shows ten new recovery codes.
3. Password lost too: run the workflow `server-job` in `almashdev/almash`, business `hub`, job `owner-link`. It emails the owner a link that works once, for 24 hours. The link sets a password only; it does not replace step 1.

**The hub is down, or you cannot wait: the spare Admin sign-in of this site**

1. Add the line `BREAK_GLASS='on'` to the secret `APP_SECRETS`, then run this repository's **ci** workflow on `main`, action `deploy`.
2. Open buybackprogram.ca/sign-in/local. Type the pass phrase and the 6-digit code. Five tries in 15 minutes.
3. It works for 30 minutes at a time as an Admin. It never prepares, approves or sends a payout, and makes no keys. Every try is in the audit log, and each use sends an alert.
4. Afterwards change the line to `BREAK_GLASS='off'` and deploy again. Removing the line is not enough: the server keeps the last value.

**Money codes of the phone app (a second, separate authenticator)**

- Another Admin opens **Admin**, **Staff access**, and presses **Clear** beside the person. Then the person sets up new ones on **Help**, **My account**. Nobody clears their own.
- With only one Admin: on the server, `sudo almash db psql buyback`, `set default_transaction_read_only = off;`, then `delete from app.money_totp where staff_id = (select id from app.staff where email = 'THE ADMIN EMAIL');`. Until then, pay from the site: it does not need these codes.
