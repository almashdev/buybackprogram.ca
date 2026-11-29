# BuyBack setup

Everything the build needs from outside services. Rule: Claude does every step it can; the owner clicks only where a
person must accept terms, pay, prove identity, set a password or own a sign-in. Steps that need the owner's laptop or
browser on are marked (browser).

## Owner must click

1. **Domain.** `buybackprogram.ca` stays the domain; keep it renewed. If the domain is not on Cloudflare yet, at the registrar change the two nameservers to the ones Claude gives you (browser, 2 minutes). That one change lets Claude make every record below by API. Only if you keep DNS at the registrar, add these records yourself:
   - `@` A (proxied) to the server
   - `www` CNAME to `buybackprogram.ca` (proxied)
   - `api` A (proxied) to the server (Auth, REST, Storage)
   - three SES DKIM CNAMEs `<token>._domainkey` (values from SES)
   - `mail` MX `feedback-smtp.<SES region>.amazonses.com` (priority 10) and `mail` TXT `v=spf1 include:amazonses.com ~all` (custom MAIL FROM)
   - `_dmarc` TXT `v=DMARC1; p=quarantine; rua=mailto:<dmarc address>`
   - Resend fallback records as Resend shows them (`resend._domainkey` TXT, `send` MX and TXT)
   - `@` TXT `google-site-verification=<token>` (Search Console)
2. **Payout bank account.** Seller payouts go out by Interac e-Transfer from the BuyBack business bank account (OPEN_QUESTIONS.md 2). In your bank, set the e-Transfer sending limit high enough for a day of payouts and add Finance staff as users with their own logins (browser, once). No Stripe account is needed at launch; if card payouts or Stripe Connect are chosen later, Claude adds that step then.
3. **Amazon SES.** Nothing per business if the Almash AWS admin key was already pasted at hub phase 3. If not: create the AWS account or an IAM admin key and paste it once; submit the SES production access form (browser, one form). Claude deletes the admin key after making the per-business user.
4. **Resend (fallback email).** Paste the API key of the existing BuyBack Resend account (or create a free one).
5. **Google sign-ins (browser, once for Almash).** Sign in to Google when Claude asks, so it can create the Google Cloud OAuth client (Search Console, Business Profile reviews, customer Google sign-in) and the Maps key. If Google asks for a billing account for Maps, add a card (the daily caps keep it inside the free allowance).
6. **Search Console.** In BuyBack Admin > Marketing > SEO, click Connect Google Search Console with the Google account that owns the property (browser, one click after Claude verifies the domain by DNS).
7. **Google Business Profile.** Create or claim the BuyBack profile (online buyer, with the drop-off address if there is one) and verify it (video or postcard). Then click Connect Google in Admin > Settings > Reviews (browser).
8. **Hub sign-in.** Open the hub and approve your own BuyBack Admin membership if asked; set the break-glass password and its second factor for BuyBack (browser).
9. **Legal.** Approve the privacy and terms wording once the lawyer has reviewed it (one Approve click in Admin > Settings > Terms).
10. **App stores (once for Almash, for the R2A apps).** Skip any step already done for another Almash brand.
   - D-U-N-S number for Almash Corp: look it up or request it at developer.apple.com/enroll/duns-lookup (free, up to 5 business days).
   - Apple Developer Program as an Organization with a company Apple Account and two-step sign-in on (US$99 a year; browser, ID check). Then in App Store Connect > Users and Access > Integrations, create an App Store Connect API key (App Manager) and paste the key file, key id and issuer id where Claude asks; Claude stores them as GitHub secrets.
   - Google Play Console as an Organization (US$25 once; browser, identity check). Then create a service account with release rights for the API and paste its JSON key where Claude asks.
   - Accept the store agreements (paid apps, tax and banking forms are not needed for a free app) when Apple or Google ask (browser).
   - Firebase: sign in with the Google account when Claude asks, so it can create the BuyBack Firebase project for push (free). Upload the Apple push key (APNs .p8, made in the Apple account) when Claude shows the screen.
   - Submit for review: click Submit in App Store Connect and Play Console once Claude has uploaded the builds, listing copy and screenshots (browser, 2 minutes each).

## Claude does

1. Server: `almash db create buyback`, roles `bb_*`, network, slim Supabase (Auth, REST, Storage) with a business-only JWT secret, env file `/opt/almash/env/buyback.env`, Caddy site file, backups and the restore test.
2. Cloudflare (API token from hub phase 0): zone, every DNS record above, SSL Full (strict), Turnstile widget (site key public, secret on the server), one rate-limit rule on sign-in paths, zone analytics read by the cf-analytics job.
3. GitHub: repo `almashdev/buyback` (once the org exists), environment `production` with its secrets, deploy key limited to `almash deploy buyback`, the kit tag pinned.
4. Payout ledger: the `payouts` settings (methods, daily limit, approval thresholds), the CSV export Finance uses to send e-Transfers in bulk, and the fake payout adapter for CI. No Stripe webhook at launch.
5. SES: domain identity with DKIM, custom MAIL FROM `mail.buybackprogram.ca`, configuration set, IAM user allowed to send only from `buybackprogram.ca`, SNS topic to `https://buybackprogram.ca/api/webhooks/ses`, daily caps as settings. Resend domain verified as the fallback.
6. Quo and the shared line: Nothing. The hub owns the shared line and the Quo key; this business only talks to the hub.
7. Hub: Register `buyback` on the hub Businesses page: role map, service keys `hub-to-buyback` and `buyback-to-hub` (made by `almash secret new`), comms number link to the shared line.
8. Search Console: DNS verification, sitemap submitted, IndexNow key file served, daily sync on the minute tick, URL Inspection of the key pages.
9. Analytics: nothing to sign up. The first-party beacon (`/api/t`) feeds live visitors, signals and lead scores; Cloudflare zone analytics are read by API. No third-party trackers.
10. Google Business Profile: profile text, categories, service areas, hours and photos prepared for the owner to paste or set by API after verification; review sync connected after step 7 above.
11. Uptime monitor entry for `https://buybackprogram.ca/api/health`, owner-steps annotation on every deploy listing anything still waiting on the owner.
12. Maps: key restricted to the domain and the Places and Geocoding APIs, daily caps per SKU (inventory row "Google Maps daily caps").
13. AI (from R5): Workers AI through the same Cloudflare account and token (scope added by API), budget per feature as settings.
14. Apps (R2A): `apps/buyback` from the CarmaCars shell, icons and splash from the brand kit, `apple-app-site-association` and `assetlinks.json` served, Firebase project and FCM key on the server, signing keys and store API keys in GitHub secrets, `apps.yml` builds and uploads to TestFlight and the Play internal track, store listing text and screenshots filled by API.
