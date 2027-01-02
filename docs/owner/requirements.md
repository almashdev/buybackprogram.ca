# Owner requirements (BuyBack Program): standing rules

Each item: ID (REQ-###), Status, Proof, Test, Asked, Owner (his words, or recorded wording), Rule, Done when. Add every new owner instruction here before work starts; commit messages name the REQ ids. Rules for every Almash business are also in almashdev/almash docs/owner/requirements.md. REQ ids added Dec 4, 2026 (the first 2 items existed without ids).

### REQ-001 Port the CarmaCars Nov 28 hotfixes
- Status: in progress (every item is built; the last box, the design kit guard, is ticked Dec 25; one item has Test: GAP)
- Proof: see the checklist below, each item with its file and line
- Test: src/lib/portal-hotfixes.test.ts, src/lib/sitemap-guard.test.ts (npm test, 110 pass); database suite passes
- Asked: Nov 28 14:01
- Owner: "Apply every single one of these changes to the Almash builds as well, and make sure you haven't left any changes hanging."
- Source: carmacars/carmacars, commits on origin/r50-hotfix2 since 2026-11-28T00:00 Toronto and branch origin/hotfix-design (REQ-139 to REQ-164 in its docs/owner/requirements.md). The CarmaCars repo is read-only here. Owner, Nov 28 18:52: "For the Almash builds, just copy the relevant code. Don't build from scratch." So copy each item's CarmaCars code (and its tests) and adapt only what must differ here: names, branding, the business's words and data. No CarmaCars name or car wording stays in anything a user sees.
- Checklist (each: CarmaCars commit, what, why):
  - [~] 411ae7e7 settings cache: STRUCK. The app.setting_* functions read the table directly (db/migrations/0007_settings_events.sql:33); no cached settings row, no program_settings columns.
  - [x] 411ae7e7 mask SQL values in logs. Proof: scripts/mask-sql-errors.sed, scripts/test-db.sh:12 and scripts/test-db-one.sh:9 (psql wrapped so its errors pass through the mask). Test: src/lib/portal-hotfixes.test.ts 'sql errors in deploy and CI logs'; the database suite ran through the masked script (ALL DB TESTS PASSED).
  - [~] ddfd7354 raise_task: STRUCK. No raise_task function in db/migrations (grep); the open-row indexes (todo_source_open db/migrations/0017_sales_ops.sql:45, seo_draft_open, guide_rewrite_open) already stop duplicates, no To do race.
  - [x] ddfd7354 live refresh on an error panel. Proof: src/features/portal/Act.tsx:41 (no refresh while [data-testid="error-panel"] is shown), src/lib/client-error/Recover.tsx:22 (the panel carries it). Test: src/lib/portal-hotfixes.test.ts 'a live refresh never fires while the error panel is shown' (source check).
  - [~] ddfd7354 deploy SES line: STRUCK. Deploy is the Almash server's forced command (.github/workflows/ci.yml); its script lives in the platform repo. Goes to the platform repo list.
  - [x] ee7f4cfc sitemap fails with a reason. Proof: src/lib/sitemap-guard.ts, src/app/sitemap.xml/route.ts:7,12 (503, Retry-After, x-buyback-reason, logged). Test: src/lib/sitemap-guard.test.ts. One sitemap route, no hub queries to trim.
  - [x] b7ac4b3f phone tiles 3 a row. Proof: src/app/portal.css:21 (the Today tiles .pt, three a row under 40rem, lone last tile full width; used by Tiles in src/features/portal/ui.tsx:13). Test: src/lib/portal-hotfixes.test.ts 'Today tiles'. Account menu part STRUCK: the staff shell has a visible Sign out (src/features/portal/Shell.tsx:55), no hidden account panel.
  - [~] 14892176 top bar direct buttons: STRUCK. The staff shell has no Alerts or Account icons hiding pages; every page is a link in the portal menu (src/features/portal/Shell.tsx:44-57, PortalMenu.tsx).
  - [x] 2ed6b22f design kit guard. Proof: package.json `lint` runs `almash-component-rules` (kit bin/component-rules.mjs: one owner for each component, no fixed width a small phone cannot show). Test: that check, in CI at every lint.
  - [x] 7d669f9e and 088cdae2 usage notices and Cloudflare wording: no usage banners or digests here. Wording check: no Resend-limit or Cloudflare Email limit text in src, emails, scripts or .github (src/content/deck-updates.json:116 says 'no Cloudflare Workers'). Open for the owner: inbound email still uses the free Cloudflare Email Routing worker (infra/cloudflare/email-forwarder, src/app/api/inbound/email/route.ts); CarmaCars REQ-164 keeps free Email Routing, so it stays. Test: GAP (YAGNI).
  - [x] 34c6e64d pg_temp last. Proof: db/tests/41_definer_search_path.sql (every definer function in app and public, names failures). Test: that assertion, passing in the full database run.
  - [~] 86471cf3 academy quiz: STRUCK. src/app/staff/academy and src/app/admin/academy have no per-question no-AI note and no 'tries left' text (grep).
  - [x] 40f1160f process: hotfixes, no new release number. Proof: CLAUDE.md:21 (rule 11). Test: not testable, a written rule.
- Not applicable here: insurer rentals, referral credits, partner e-sign, car or field-shift items, WhatsApp group names, ads facts, CarmaCars-only branding.
- Done when: every box above is ticked with a Proof (file and line) and a Test, or struck out with a one-line reason, the change is on the default branch, and CarmaCars items that were still pending (kit guard, usage notices) are re-checked against CarmaCars once they ship.


### REQ-002 One infrastructure like CarmaCars; OpenClaw removed (platform REQ-019, REQ-020)
- Status: in progress (built for the Almash server; not deployed)
- Test: GAP (the live check of GO_LIVE step 8)
- Proof: no Vercel file or package in the repo; .github/workflows/ci.yml deploys through the platform workflow deploy-brand; docs/handoff/GO_LIVE.md. Checked Dec 25: nothing is deployed, buybackprogram.ca is not registered yet.
- Asked: Nov 28 19:33, 19:39
- Owner: "I won't be using vercel. I'm switching to the same infra as carmacars. Cloudflare and ovh and amazon ses and resend and quo and whatever else I'm forgetting. No supabase or vercel" / "Openclaw is no longer being used." / "Get everything live and get me to the final clicks for everything"
- Rule: this app runs on the Almash OVH server through the platform's deploy-brand workflow (almashdev/almash docs/server/GO-LIVE.md). The Nov 28 port checklist above applies to this code (the rebuilt app), not the old site that was on main.
- Asked (added, recorded Dec 4 from the chat audit): Nov 12 to Nov 14
- Owner (Dec 4 audit): "Don’t use vercel anymore. Switch to the same set up as carmacars." / "Idk vercel, we’re using the same infrastructure as carmacars remember" / "Ur gonna need to do that as well as do all the switches from vercel to cloudflare" / "I was sharing one backend for all of my websites previously ... I own all those businesses with no other business partners, so they can kind of have some commingling."
- Added Rule (Dec 4 audit): Infrastructure: OVH server, Cloudflare DNS, SES, Quo; no Vercel. All brands deploy to the Almash OVH server (one server, a database per business), with DNS on Cloudflare, email on Amazon SES and phones on Quo. No Vercel projects or deploys; every domain's DNS moves from Vercel to Cloudflare, done by Claude in the Almash Chrome.
- Done when: the app answers from the Almash server through Cloudflare, and the port checklist is done on this code.

## Added Dec 4, 2026 (handoff to the Claude Code project)
- Added Done when (Dec 4 audit): no repo has a Vercel deploy hook; every domain's records point at the OVH server in Cloudflare.

### REQ-003 Every CarmaCars upgrade and fix is ported here by copying the code
- Status: in progress
- Proof: docs/almash-port/carmacars-port-log.md and progress.md
- Test: GAP
- Asked: Nov 20 10:52, Nov 26, Nov 28 18:52
- Owner: "all of this gets done across ALL businesses" / "For the Almash builds, just copy the relevant code. Don't build from scratch."
- Rule: Every CarmaCars upgrade and fix (releases and hotfixes) is ported to BuyBack Program by copying the CarmaCars code and its tests, changing only names, branding, words and data. Only the parts that fit BuyBack Program (see the brand port map, platform repo almashdev/almash REQ-002). No CarmaCars name, data or car wording reaches a user here. The porting work is done, not only written up.
- Asked (added, recorded Dec 4 from the chat audit): Nov 12 and Nov 13
- Owner (Dec 4 audit): "I want you to use what you built with Karma Cars to make everything better and to implement all the cool features that we've done with Karma Cars that are relevant to each business, and not just copy Karma Cars" / "Signals, leads. Just the building and layout of different pages. Usability. Speed. Security. The structure with the server and stuff. And way more." / "Yes, using the code from carmacars is 100% okay." / "It should include all of the processes from start to finish that we have implemented with karmacars.ca, such as the emails, SEO, Search Console, server, sign-ins, notifications, reviews, portals ... the self-healing stuff, the lead stuff, the games. The phone number stuff for salespeople. The integration with the phone software."
- Added Rule (Dec 4 audit): Port CarmaCars features into every build, adapted, by copying code. Each build gets every relevant CarmaCars feature, copied from the CarmaCars code and adapted to the business (not a car rental clone). "Games" means public prize games for leads, not staff games. Keep a feature catalog per business.
- Done when: the latest CarmaCars release and every hotfix since have a ledger line in docs/almash-port, each built here with its tests or struck with a one-line reason.
- Added Done when (Dec 4 audit): each repo has a catalog with each CarmaCars feature marked ported or not relevant, and the ported ones pass tests.

### REQ-004 SEO pages built from the CarmaCars SEO spec as the template
- Status: built, not live
- Proof: src/lib/seo, src/features/seo, sitemap routes in src/app; docs/owner/seo-plan.md section 11. The counts in docs/handoff/SEO_PAGES.md are older than the 5 billion cap (REQ-029). Checked Dec 25: nothing is deployed, buybackprogram.ca is not registered yet.
- Test: src/lib/seo/grid.test.ts, data-blocks.test.ts, near-duplicate.test.ts; the SEO audit in CI
- Asked: Nov 30 (after the usage reset); earlier: "billions" of pages for every Almash site
- Owner: (recorded wording, Nov 30) give every Almash business its own SEO page multipliers and per-page information, as thorough as the CarmaCars spec, using it as the base template; figure out the relevant multipliers and info for each business
- Rule: BuyBack Program gets programmatic SEO pages with its own multipliers (device model x storage x condition x place, plus brand and repair alternatives) and per-page data sections as deep as the CarmaCars vehicle page spec: every service and synonym, every place in the enabled regions, real cited data only, charts and icons, a human-written paragraph on why each section matters, every offering of the business on every page, the design kit look. Bloat pages outside the market are not built. The exact number of pages to submit is reported before submission. SEO, AEO and GEO (FAQ blocks, llms.txt, schema) on every page.
- Asked (added, recorded Dec 4 from the chat audit): Nov 13, Nov 15 and Nov 30
- Owner (Dec 4 audit): "Make sure the SEO is really good across all of the Almash websites, even the almash one itself." / "Make a fuck ton of seo pages for each Almash page, like billions" / "make sure every single seo page and every notification is setup for all of the other pages" / "make sure every single Almash build has a relevant multiplier for the SEO pages for all sorts of different features and information built in for each build. ... Use what I gave you as a base template and add in as many multipliers just the same way that I did but for each other business."
- Added Rule (Dec 4 audit): SEO: very thorough pages and multipliers per business. Each business gets the CarmaCars SEO system (multipliers, page sections as thorough as the CarmaCars vehicle page spec, sitemaps, Search Console) and the full notification set.
- Done when: docs/handoff/SEO_PAGES.md lists the multipliers and sections mapped to the CarmaCars template, the pages are live and indexable with real data, the sitemaps are submitted in Search Console, and the exact page count was reported to the owner.
- Added Done when (Dec 4 audit): each repo lists its multipliers and page sections, pages exist, and a notification registry exists.

### REQ-005 An app launched on the App Store and Google Play, ranking high
- Status: in progress (app built and tested; not in the stores)
- Proof: apps/buyback-native, store text and pictures in apps/buyback-native/store, .github/workflows/apps-native.yml. Open: the Apple, Google, Expo and Firebase accounts, the site live first, `ascAppId` in eas.json, and a page where an Admin makes a phone key for another staff member (docs/handoff/OWNER_STEPS.md)
- Test: apps/buyback-native/src/*.test.ts, the parity, words and store checks in CI; .github/workflows/native-sim.yml
- Asked: Nov 13, Nov 28 21:33, Dec 4
- Owner: "Don't forget that we want to launch apps for everything." (Nov 28) / "make sure we rank high on the app store when we launch." / "Yeah, you're supposed to launch that ... And you're supposed to be launching it for each Almash business." (Dec 4)
- Rule: BuyBack Program ships a real iOS and Android app (copied from the CarmaCars store app, not written from scratch, not a bare web wrapper), published under Almash Corp as seller (owner Nov 29: "for Almash builds it's Almash"), with a full store listing (keywords, screenshots, review plan) built to rank high at launch. Push, deep links, camera and account deletion included.
- Asked (added, recorded Dec 4 from the chat audit): Nov 13
- Owner (Dec 4 audit): "Also all are going to be apps"
- Added Rule (Dec 4 audit): Every build is also an app. Each business ships an app as well as a website.
- Done when: the BuyBack Program app is live on the App Store and Google Play with a full listing and opens every portal of the business.
- Added Done when (Dec 4 audit): each repo has an app build.

### REQ-006 Live, with every part of the setup working
- Status: in progress
- Proof: docs/handoff/GO_LIVE.md (rewritten Dec 25, 18 steps in order). Checked Dec 25: nothing is deployed, buybackprogram.ca is not registered yet.
- Test: GAP
- Asked: Nov 24, Nov 28 19:39, Nov 30, Dec 1
- Owner: "Get everything live and get me to the final clicks for everything" (Nov 28) / "Work as fast as possible ... all Almash builds live and functional" (Nov 24)
- Rule: BuyBack Program is live with the full Almash setup checklist (queue doc section 8): domain on Cloudflare (WAF, caching, crawler settings); the Almash server with CI, deploy and backups; subdomains; own database from migrations in GitHub; the server's own AI for chat and auto-replies (Gemini only for image generation); Google Workspace mailbox and aliases; Amazon SES with DKIM, SPF and DMARC (Resend for marketing only); the shared Almash Quo line through the hub; the payment provider; Google Search Console and Bing; analytics with bot filtering and the visitor map. Every owner step is taken to his last click in the Almash Chrome profile.
- Asked (added, recorded Dec 4 from the chat audit): Nov 30
- Owner (Dec 4 audit): "There's a lot you have to do for the Almash builds once they go live ... like Google Search Console setup and doing the QUO setup and the Amazon SES. And Cloudflare and the server. And the Google Workspace emails. And the aliases. And if Supabase is needed, then that too. And Gemini, if that's necessary. And putting an AI into the server for Almash. And the subdomain stuff. And the payment processor."
- Added Rule (Dec 4 audit): Setup checklist when each build goes live. Each build has a go-live checklist covering every item named, done by Claude up to the owner's final clicks.
- Asked (added, recorded Dec 4 from the chat audit): Dec 1
- Owner (Dec 4 audit): "bring every single Almash build live. and every component of them too. All integrations, all connections, and full tests."
- Added Rule (Dec 4 audit): Bring every Almash build live, fully tested. After the CarmaCars work (owner, Nov 29: "do carmacars for now and then we'll do almash builds later once theyre live"), every build goes live with all integrations and full tests.
- Done when: the site answers from the Almash server through Cloudflare, every checklist item is checked live, full tests pass, and the laptop list shows only the final clicks.
- Added Done when (Dec 4 audit): each repo's checklist is complete with proof per item.
- Added Done when (Dec 4 audit): each site is live and its full test suite passes.

### REQ-007 Own branding everywhere; the owner's name never public
- Status: in progress
- Proof: emails/ (one theme for every template), CLAUDE.md public repo hygiene. Open: no check in this repo fails the build when the owner's name reaches a page
- Test: emails/emails.test.mjs (no other brand in an email); GAP for the owner's name
- Asked: Nov 20, Nov 29 04:11
- Owner: "It shouldn't be anywhere public at all. That's unacceptable." (owner name, Nov 29) / every email for a business is written in that business's own branding
- Rule: Every page and every email (transactional, marketing, staff, partner, hiring) is in BuyBack Program's own branding, logo shown cleanly on every device (BIMI, Apple Branded Mail). The owner's name appears on no public page, structured data, sitemap, PDF or public repo.
- Done when: a check fails the build when the owner's name reaches a public page, and every email template renders in this brand's theme only.

### REQ-008 Shared staff tools from CarmaCars: central inbox, hottest leads first, PDF signing, tips, call helper
- Status: in progress
- Proof: tips db/migrations/0054, heat order on leads and grouped alerts, prize games src/features/games, one Chats list for the website and the messaging apps. Open: no PDF filler, no town hall, no interviews in this site
- Test: db/tests/38_r48_port.sql, db/tests/99_lead_dashboard.sql, src/features/games/rules.test.ts; GAP for the open parts
- Asked: Nov 15, Nov 24, Nov 30, Dec 1
- Owner: "Same inbox in every Almash build." (Dec 1) / leads hottest first, "Same for every Almash build." (Nov 30) / PDF filler and signing, "Same tool in every Almash build." (Nov 30) / tips "on CarmaCars and across all Almash builds" (Nov 15)
- Rule: BuyBack Program gets, copied from CarmaCars: one central inbox per staff portal for every channel (DMs, comments, email, texts, live chat, calls, voicemail), filtered by role; leads sorted by a heat score with the reason shown; the PDF filler that finds fields and collects e-signatures with a certificate; tips; the call helper pop-up with scripts, notes and signals; lead-capture prize games; townhall and interviews inside the site.
- Done when: each tool works in this build for a test person in every staff role it applies to.

### REQ-009 Growth: Growth operator role, backlinks, ChatGPT profile, social content calendar, holiday promos
- Status: in progress
- Proof: social posts and their plan db/migrations/0090 and 0091, ads, events and directories on Admin, Marketing. Open: no Growth staff role, no ChatGPT profile check, no promos planned ahead of holidays, no connected accounts
- Test: db/tests/90_social_plan.sql, db/tests/36_growth_ops.sql; GAP for the open parts
- Asked: Nov 18, Nov 20, Nov 29, Nov 30, Dec 2
- Owner: "This will have to get done across all businesses." (backlinks, Nov 30) / Growth operator: "Roll it out to every Almash business" (Nov 30) / "an auto-generated CONTENT CALENDAR per business, approved by staff before anything goes live" (Nov 20)
- Rule: BuyBack Program gets a Growth operator portal (marketing, ads, SEO, backlinks, promos, campaigns, reviews), a repeatable backlink and listings tracker, a claimed ChatGPT business profile checked weekly, a monthly social content calendar per channel that staff approve before anything posts, and promos scheduled ahead of every holiday and event.
- Asked (added, recorded Dec 4 from the chat audit): Nov 16, Nov 17 and Nov 19
- Owner (Dec 4 audit): "Are all of the businesses, including Karma Cars, generating social media content automatically?" / "Connect all brands to Instagram and TikTok and WhatsApp and Facebook directly" / "Every page is auto generating social content in video, photo, and carousel formats with captions and auto replies and music and everything right?"
- Added Rule (Dec 4 audit): Social content and direct social connections for every brand. Each brand connects to its Instagram, TikTok, WhatsApp and Facebook and auto-generates video, photo and carousel posts with captions, music and auto replies (follow the CarmaCars REQ-615 strategy rules).
- Asked (added, recorded Dec 4 from the chat audit): Dec 2
- Owner (Dec 4 audit): "Make sure that ChatGPT business profile is checked on a regular basis for each business and set up for each business."
- Added Rule (Dec 4 audit): ChatGPT business profile per business, checked regularly. Each business has a ChatGPT business profile that is set up and checked on a regular basis.
- Done when: the role, the tracker, the profile and the calendar exist and are in use.
- Added Done when (Dec 4 audit): each brand has the four connections live and a scheduled job proving posts in three formats.
- Added Done when (Dec 4 audit): each business has a profile and a weekly check log.

### REQ-010 Investor portal and self-healing site
- Status: in progress (built; the owner's documents are not uploaded)
- Proof: investor portal db/migrations/0062, src/app/investor; news written for investors src/content/investor-news.ts; self-heal db/migrations/0067
- Test: db/tests/99_investor_portal.sql, db/tests/44_self_heal.sql, db/tests/99_self_heal_known_fix.sql, src/content/investor-news.test.ts
- Asked: Nov 24, Nov 25
- Owner: every business's investor portal holds its business plan, financial forecast, investor pitch deck, feature decks and a what's new feed (Nov 24) / the site heals itself from a database of fixes, not Claude on a schedule (Nov 25)
- Rule: BuyBack Program has an investor portal with its plan, forecast, deck, feature decks and updates feed, and the CarmaCars self-heal (fix database matched to site health, errors and Search Console) is ported.
- Done when: the investor portal shows each document and the self-heal applies a known fix in a test.

### REQ-011 The shared Almash phone line
- Status: in progress (this side is built; no real call or text yet)
- Proof: src/server/texts.ts, the customer lookup in src/app/internal/v1
- Test: db/tests/42_hub_bridge.sql, db/tests/03_internal_api.sql; the contract test in CI
- Asked: Nov 20, Oct 21
- Owner: all Almash businesses except TokenRocket share one line; the greeting is just the staff member's name; no call recording notice
- Rule: Calls and texts go through the one shared Almash Quo line owned by the hub. Callers are routed by which business's customer database they are in; staff greet with their own name only; no recording notice; this app never holds a Quo key and sends texts through the hub.
- Asked (added, recorded Dec 4 from the chat audit): Nov 13 and Nov 15
- Owner (Dec 4 audit): "all of my other businesses share one phone number though." / "It's a smart idea to route customers by which database they exist in." / "I don't want a separate personal number for each rep. I never wanted that." / "Don't put this call may be recorded on those calls, because those calls will be through quo" / "[the Quo number] is the correct phone number for quo and for all Almash businesses (except TokenRocket)"
- Added Rule (Dec 4 audit): One shared phone number; no per-rep number; no recording notice. All Almash businesses except TokenRocket share the one Quo line; calls and texts are routed by which business's records hold the caller; no personal number per rep; no "call may be recorded" notice.
- Done when: a call and a text from a test customer of this business reach its pop-up and inbox through the hub.
- Added Done when (Dec 4 audit): the shared number is set in each repo except TokenRocket; a known customer's call routes to the right business.

### REQ-012 Card processor: Stripe and Helcim are out
- Status: in progress (built; the Airwallex keys are missing)
- Proof: this business takes no card payments. Payouts by direct deposit through Airwallex: db/migrations/0077, src/integrations/payouts. No Stripe or Helcim code
- Test: db/tests/99_payouts_airwallex.sql
- Asked: Nov 24, Nov 29
- Owner: all payments go through one processor, nothing on Stripe (Nov 24, after Stripe closed the CarmaCars account); Helcim declined (Nov 25)
- Rule: BuyBack Program takes cards through the processor chosen for the Almash businesses (still to be chosen; CarmaCars chose Airwallex). Until then the payment adapter stays behind a switch with a test mode; no new Stripe account.
- Asked (added, recorded Dec 4 from the chat audit): Dec 4 10:10
- Owner (Dec 4 audit): "Almash will use its own airwallex account"
- Added Rule (Dec 4 audit): Almash uses its own Airwallex account. The Almash businesses take card payments through their own Airwallex account, separate from the CarmaCars account (TokenRocket stays on crypto wallets).
- Done when: payments run through the chosen provider in production, with webhooks, refunds and tests.
- Added Done when (Dec 4 audit): each Almash build that takes cards is set up with the Almash Airwallex account and no CarmaCars keys.

### REQ-013 The master spec and this file hold everything; nothing lives only in chat
- Status: in progress
- Proof: docs/owner/master-spec.md, this file
- Test: GAP
- Asked: Nov 27, Dec 2
- Owner: "Nothing lives only in chat." / "Every instruction from this chat written into each repo's docs/owner/requirements.md ... committed and pushed." (Dec 2)
- Rule: Every new owner instruction for this business is added here (his words, date, Done when) before work starts, and docs/owner/master-spec.md is kept current.
- Asked (added, recorded Dec 4 from the chat audit): Dec 2
- Owner (Dec 4 audit): "I need an extremely, like, super thorough document, like a master spec doc about each business to be sent to it for reference as to memory."
- Added Rule (Dec 4 audit): A master spec per business. Each business has an extremely thorough master spec document, kept as its reference memory.
- Done when: every owner instruction about this business has a REQ here.
- Added Done when (Dec 4 audit): each business has a master spec in the shared Claude Code project.

### REQ-014 BuyBack tests the phones it buys
- Status: done (built and tested, not live)
- Proof: db/migrations/0056 and 0058, /test/<link>, /staff/sales/<id>/test/<device>, signature before payout app.deduction_acceptance
- Test: db/tests/39_device_tests.sql, db/tests/20_sales.sql, tests/e2e/self-test.mjs
- Asked: Nov 20
- Owner: "Buyback should have a way to test out phones that r being purchased." / "How about buttons? You missed that. ... And like a manual checklist for scratches and dents and damages. Be more thorough."
- Rule: A seller QR self-test page, a guided staff checklist (every button, biometrics, zone-by-zone damage, ports, liquid, parts history, photo set with scale), identity and lock checks, A/B/C/D grading that sets the offer with evidence per deduction, and seller e-sign before payout (platform REQ-028).
- Done when: a test phone goes through the self-test and the staff checklist, gets a grade and an offer with evidence per deduction, and cannot be paid out before the seller e-signs.

### REQ-015 BuyBack buys phones, not vehicles
- Status: in progress (true in the code; no check holds it)
- Proof: CLAUDE.md BuyBack facts
- Test: GAP (no test fails on car wording)
- Asked: Nov 20 10:52
- Owner: "BuyBack (buybackprogram) = PHONES buyback, not vehicles"
- Rule: No car features are ported here; BuyBack gets device grading evidence and the payout dispute kit.
- Done when: no vehicle wording or car feature exists in the app.

### REQ-016 Guide, academy and investor deck per business
- Status: in progress (closes with the content migration of Dec 25)
- Proof: docs/guides/src, docs/academy, src/content/deck.ts, src/content/investor-news.ts
- Test: npm run learn:check in CI (every button a guide names exists on a screen; new screens need a guide, a note and a release)
- Asked: Nov 14 (recorded Dec 4 from the chat audit)
- Owner: "Make an academy and guide and investor deck for each of those businesses"
- Rule: Every business has its own guide, academy and investor deck, kept accurate per release.
- Done when: each repo has all three and a check that every guide button exists.

### REQ-017 Mobile text fits; What's new and Report a bug on every build
- Status: done (built and tested, not live)
- Proof: the kit's What's new and Report a bug at the top of every portal page, src/features/whats-new, src/app/api/bug-report
- Test: scripts/smoke.mjs "What's new and Report a bug fit a phone" (360 and 1440, as Admin, Sales and Intake), db/tests/49_bug_reports.sql
- Asked: Nov 14 (recorded Dec 4 from the chat audit)
- Owner: "on mobile, there’s a bunch of things that don’t show up properly, like the what’s new and report a bug thing. The text is just going off on the sides. Make sure to implement all of these for all the Elmash builds."
- Rule: Each build has the What's new and Report a bug features, with no text off the screen on phones.
- Done when: an e2e test at 360 px shows both with no overflow on each build.

### REQ-018 Accounting on the sites, no Xero
- Status: done (built and tested, not live)
- Proof: the books at /staff/accounting, db/migrations/0052 and 0059; no Xero or QuickBooks connection in the code
- Test: db/tests/37_ledger.sql, scripts/ledger-pkg.test.mjs
- Asked: Nov 16 (recorded Dec 4 from the chat audit)
- Owner: "Fuck xero, do the accounting locally on the sites."
- Rule: No Xero or QuickBooks link; each site keeps its own books.
- Done when: no Xero code in any repo; each site has a books page.

### REQ-019 AI agents per VA role, supervised
- Status: in progress: see REQ-050
- Proof: docs/agents, src/features/agents
- Test: db/tests/99_role_agents.sql
- Asked: Nov 30 (recorded Dec 4 from the chat audit)
- Owner: "they should exist for every business. But for the Almash businesses, they can probably be shared, or they could be supervised by a Almash master agent maybe, or something."
- Rule: After the builds, VA-role agents exist for the Almash businesses, shared or under an Almash master agent, supervised by an Admin or a full-time VA.
- Done when: the setup is chosen with the owner and a test escalation is handled.

### REQ-020 Shared Almash admin and staff portal
- Status: in progress (this side is built; closes when the site is live in the hub)
- Proof: src/app/internal/v1, src/app/sso
- Test: db/tests/42_hub_bridge.sql, db/tests/03_internal_api.sql, the contract test in CI
- Asked: Nov 12 (recorded Dec 4 from the chat audit)
- Owner: "there was a shared admin portal and staff portal for Almash to use across all of my businesses. And it actually worked. So each of the businesses will have its own admin and staff access, but Almash will have one for all of them combined all together."
- Rule: Each business has its own Admin and staff access; Almash has one combined portal over all of them. PiggyBank stays separate; Zillions, CleanGuys, AdRunners, TokenRocket, Ajar and Boook sit together under Almash.
- Done when: an Almash admin sees every grouped business from one portal; PiggyBank is separate.

### REQ-021 Rewards, photo editor and other CarmaCars changes go to every site
- Status: done (built and tested, not live)
- Proof: rewards db/migrations/0045, photo touch-ups /staff/photo-edit
- Test: db/tests/34_staff_money_rewards.sql, db/tests/36_growth_ops.sql
- Asked: Nov 15 (recorded Dec 4 from the chat audit)
- Owner: "make sure these changes go across all of the websites too and all of those sites are ready to deploy" / "And did you build this photo editing stuff for all of the websites as well?"
- Rule: Rewards (tiers, birthday and holiday discounts) and the photo editor are ported to every site that sells to the public or shows products; every site stays deploy-ready.
- Done when: each repo has them and passes its checks.

### REQ-022 Read each brand's earlier build before rebuilding
- Status: done
- Proof: docs/handoff/EXISTING.md, docs/handoff/old-features.md
- Test: npm run check:old-features in CI
- Asked: Nov 15 (recorded Dec 4 from the chat audit)
- Owner: "for zillions and clean guys and buyback program and ad runners and book you looked at the previous things that were built before building and Token Rocket. Like you looked at the GitHub stuff, right?"
- Rule: Before rebuilding a brand, read its earlier GitHub build and keep its features.
- Done when: each repo has an inventory of old features, each marked kept or dropped.

### REQ-023 Add as its own business build
- Status: done
- Proof: its own repo, database, brand and hub entry (slug buyback); docs/handoff/BUILD_PLAN.md
- Test: the contract test in CI
- Asked: Nov 13 (recorded Dec 4 from the chat audit)
- Owner: "Include buyback program as another business / build"
- Rule: BuyBack Program is its own business build among the Almash builds.
- Done when: the BuyBack Program repo is part of the Almash builds with its catalog.

### REQ-024 Map every notification and email, then add the missing ones (platform REQ-030, REQ-035)
- Status: in progress (one candidate left: a text to the seller when a payout is sent)
- Proof: docs/notifications/registry.md (every email, who gets it, channel, wired or not, gaps against the CarmaCars standard)
- Test: emails/registry.test.mjs, npm run check:registry in CI, db/tests/51_notification_matrix.sql
- Asked: Dec 5 09:30 Toronto
- Owner: "Make sure all notifications and emails are mapped out for Almash businesses"
- Rule: every event in this business has a registry entry (recipient, channel, template, wired in code). Each Verified gap is built with this business's branding and sender; Candidate gaps are checked against the code first. Email goes through Amazon SES only.
- Done when: the registry has no Candidate left, every Verified gap is built with a test, and a check fails a build that adds an event with no registry entry.

### Better home hero, games and animations (platform REQ-069)
- Status: in progress
- Proof: src/features/home/HeroDevices.tsx, src/app/page.tsx and globals.css (hero), kit fx and games
- Test: this repo's suite (unit, e2e, Lighthouse where it runs) and the phone and desktop screenshots in the project thread
- Asked: Dec 5 14:27
- Owner: "The hero's on each Almash brand can be more interesting and better laid out and the games can be better built and so can the animations"
- Rule: the home hero has this brand's own look and works on phone and desktop; games are original, smooth, with sound and a mute switch; animations use transform and opacity, never shift the layout and stop with prefers-reduced-motion and the Pause animations control (design kit and style guide). The prize is still drawn by the database.
- Done when: the hero, games and animations are on the default branch, checked on phone and desktop, with the suite green.

### REQ-027 SEO pages for every business to the extent of CarmaCars
- Status: built, not live
- Proof: gap matrix in the project files (seo/almash-brand-gap-matrix.md); work on branch claude/seo-pages-dec5, one PR per brand
- Test: the brand's SEO audit (almash-seo-audit in CI) and a coverage test over its page list
- Asked: Dec 5 14:24
- Owner: "U haven't built all of the SEO pages for each business to the extent that we built them for CarmaCars, fix that"
- Rule: each brand gets every SEO page type CarmaCars has that fits its business (place pages, service by place pages, entity pages, guides, comparisons, reviews, price pages, languages where the market needs them, sitemaps by family, structured data, internal links, Search Console sync, IndexNow, the quality gate and the copy lint), built from the brand's own real data, with its own branding. No invented facts: a missing fact leaves its sentence out. Page text comes only from the server's own model. No Vercel, no Workers AI, no paid AI API. Nothing from CarmaCars or other brands appears in a brand's pages.
- Done when: the brand's gap matrix row shows every applicable page type built or an owner-input reason it is not, the brand's audit and tests pass, and the PR is merged.

### REQ-028 Billions of SEO pages: the full grid for every neighbourhood (platform REQ-071)
- Status: built, not live
- Proof: src/lib/seo/{grid,world}.ts, src/features/seo/GridPage.tsx, src/app/{offer,trade-in,cash-for,in}, /sitemap-grid.xml and /sitemaps/[file]; docs/owner/seo-plan.md section 11
- Test: src/lib/seo/grid.test.ts, the grid checks in scripts/smoke.mjs
- Asked: Dec 5 20:49 Toronto
- Owner: "How is it that few when I've told you that I want it for every single neighborhood? It doesn't make sense that it's that little. It should be like in the billions, if not trillions of pages." and "follow that same structure for a jar and for the other businesses as well."
- Rule: every model, storage and condition, for every use case and every way of asking (sell, trade in, cash for), in every place of the shared world place set (countries, regions, cities, neighbourhoods). Pages are built when asked, from the price table and the place set. Only offer pages with a current price in Canada (places with a position and a population), and model use-case pages, are indexable and in the sitemaps (files of 50,000). Other places say coming soon with no invented facts. No paid AI.
- Done when: the grid is live, the sitemap index is submitted in Search Console, and the real counts show in Admin, Search.
- Not built, and why: carrier lock as a page dimension (the price table has no locked price, so a page would have no fact to state); French pairs of the grid pages (the French site covers model value pages only).

### REQ-029 No business has more than 5 billion SEO pages (platform REQ-084)
- Status: built, not live
- Proof: src/lib/seo/world.ts (place selection); cap test in src/lib/seo/grid.test.ts; buy cap in src/lib/seo/buy.test.ts
- Test: grid.test.ts: 1,500 models x 25 bases stay between 1.5B and 5B; buy.test.ts: the /buy family under 5B
- Asked: Dec 6 07:48 Toronto (50 billion), 07:54 (1 billion), 07:55 (strategically), 08:14 (5 billion, supersedes 1 billion)
- Owner: "We need to reduce the SEO pages significantly. I think anything over the 50 billion range is too much. So let's cut it back." Then: "there's no point in having more than 1 billion pages per business". Then: "when you're doing these cuts, do it strategically." Then (08:14): "I think 1 billion pages is too little. Let's keep it at 5 billion pages. And make sure that you're not just wasting all the data that we have collected by having all of these pages. Just merge data, and all of this should actually just result in more thorough SEO pages rather than deleting all of that data and having a ton of thin pages. Compiling all this stuff should result in mega thorough, mega long pages."
- Folded (08:14 "merge data"): a device-in-place page lists the nearby Canadian neighbourhoods that have no page of their own, with distances.
- Rule (5B): places are every country, every state or province (coming soon outside Canada) and every Canadian city (about 6,300 places); 1,500 models fully populated is under 5B. Neighbourhoods are listed on their city's page, not served. Earlier cut rule: phones are mailed from anywhere in Canada, so Canada keeps the most places: every country, the Canadian provinces and the 986 largest Canadian cities by population (1,251 places; neighbourhoods and small towns drop). Every model, storage, condition, verb and use case stays. 3 verbs x about 20,000 bases x 7 x 1,252 is about 0.5B (the earlier 330B estimate used 265,613 places).
- Done when: the real count in Admin, Search is under 5B, and it is deployed.

### REQ-030 One notification pill replaces every toast (platform REQ-095, CarmaCars REQ-842)
- Status: in progress (built; no test in this repo and not seen on the live site)
- Proof: PR 55; package.json pins @almash/kit kit-v0.20.2; the root layout imports @almash/kit/ui/pill.css; the old .as-toast styles are removed. App alerts show in the pill.
- Test: GAP (layout and motion only; the kit's pill.test.ts covers the logic, checked by screenshots at 375 and 1440)
- Asked: Dec 7 02:55 Toronto, an Instagram reel link from the owner (a Dynamic Island style toast demo)
- Owner: (link only, no words)
- Rule: one pill at the top of the screen, never a stack; built once in the kit, the brand only imports its CSS.
- Done when: confirmations and app alerts show in the pill at 375 and 1440 on the live site and in the app.

### REQ-031 Every removed page redirects once to its closest live page (platform REQ-101, CarmaCars REQ-858)
- Status: built, not live
- Proof: src/lib/seo/retired.ts; redirect before notFound in src/features/seo/GridPage.tsx (/offer, /trade-in, /cash-for), src/features/buy/BuyPage.tsx (/buy), src/app/in/[...slug]/page.tsx (/in), src/features/seo/IndustryPage.tsx (/business); kit 0.32.1 removed-pages
- Test: src/lib/seo/retired.test.ts (a Canadian neighbourhood goes to a served place, a foreign town to its state or province, served and unknown slugs untouched, no chains)
- Asked: Dec 11 2026 (owner via the coordinator: "Make sure that's done every single time from now on")
- Owner: "Make sure that's done every single time from now on"
- Rule: a place the 5B cap cut (Canadian neighbourhoods, foreign cities and neighbourhoods, REQ-029) answers a permanent redirect (Next.js sends 308) to the same page on its nearest served place; a place with no served parent goes to Canada; redirected addresses are never in a sitemap (sitemaps list served places only); no chains. Any later cut ships with its redirect. Saved redirects (Admin > Search, redirect_for) stay for single pages.
- Done when: merged, deployed, and a cut place URL on live answers a permanent redirect.

### REQ-032 Fresh pages for Google's January 2027 core update (platform REQ-110, CarmaCars REQ-1229)
- Status: built, not live
- Proof: db/migrations/0092_content_freshness.sql (note_post date trigger, stale reason, content_dates in gsc_sync_begin); src/features/portal/SearchConsole.tsx (rewriteReasonText); kit 0.44.2
- Test: db/tests/99_content_freshness.sql
- Asked: Dec 21 2026 (owner via the coordinator: "Follow this everywhere")
- Owner: "Follow this everywhere". A date is the day the facts changed, never a stamp; find old pages that still win clicks, fix what changed, answer the next question, then the date moves.
- Rule: a note's updated_at moves only when its title, description or body changes. A note with 3 or more clicks in 28 days and no content change for 180 days is queued for a rewrite with reason stale.
- Done when: merged, deployed, and Admin > Search lists a stale note with the reason "Still clicked, content not changed for 180 days".

### REQ-033 A cookie jar guessing game (platform REQ-111, CarmaCars REQ-1250)
- Status: built, not live
- Proof: src/features/games/rules.ts and GameGate.tsx (jar in the rotation); kit 0.45.1 games/Jar
- Test: src/features/games/rules.test.ts
- Asked: Dec 16 2026 (owner, relayed Dec 21)
- Owner: "Add in a game about guessing how many cookies are in the cookie jar, and add it to all Almash businesses as well."
- Rule: the jar is one of the prize games; the database still draws the prize; every play wins.
- Done when: deployed and the jar can show on the live site.

### REQ-050 An agent for every staff role (platform REQ-050)
- Status: in progress (built; every agent is off)
- Proof: docs/agents (admin, sales, intake, finance); db/migrations/0097_role_agents.sql (guardrails, app._agent_work, own tools, agent accounts are not people); db/migrations/0099_agent_guards.sql (stricter rules: app._agent_guard, app._agent_people); src/app/api/agent/route.ts; src/features/agents/AgentsPage.tsx on /admin/agents and /staff/agents
- Test: db/tests/99_role_agents.sql, tests/e2e/agents.spec.ts, src/features/agents/agents.test.ts, agents-sql.mjs --check
- Asked: Dec 24 2026
- Owner: "Make sure you build the agents for every single type of staff, for every single build"
- Rule: one agent for each staff role, with only the tools listed for it. It previews each change before it makes it, reads our record before it states a fact, and never moves money, access or settings. The Admin agent only previews. Every agent starts off; an Admin switches it on after it passed its academy.
- Done when: merged, deployed, the keys made, and each agent passed its academy and finished real items with an Admin watching.

### REQ-051 Every site and app complete, tested and safe
- Status: in progress
- Proof: docs/security/AUDIT-2026-11-20.md (security audit), .github/workflows/ci.yml (every check), docs/releases/2026-12-25.md (what was added Dec 24 and 25). Open: nothing is live, a new security test of the code since Nov 20, and a press of every button in every role on the live site
- Test: scripts/smoke.mjs, tests/e2e (375 and 1440 wide, with axe), the kit checks float-overlap (no parts on top of each other) and page-width (no page scrolls sideways) in scripts/check-all.sh; GAP: no test presses every button of every page
- Asked: Dec 24 2026
- Owner: "You need to bring every single website and app to 100% completion ... It should be the best version of itself, not just an MVP, and they should all be 100% tested, pen tested as well, and very thoroughly audited in terms of every single button, click, everything working, no text overlapping"
- Rule: BuyBack Program is finished, not a first version. Every button and link works for every role, on the website and in the app. No text overlaps or runs off the screen. The code is tested for security holes, and what is found is fixed.
- Done when: every role's pages and app screens were walked with each button pressed, with no open fault; a security test of the current code has no open high or critical finding; the overlap and width checks pass at every size; and the site and the app are live.

### REQ-052 The app works on the iPhone Duo
- Status: in progress
- Proof: apps/buyback-native/src/layout.ts (one layout rule for phone, iPad, open iPhone Duo and landscape), .github/workflows/native-sim.yml (opens every screen of every role on an iPhone Duo closed, open and folded, an iPhone and an iPad); run 51704218776 passed on the iPhone Duo and run 51726879397 on the iPhone, Dec 25, both on code older than this release. The last five runs hold no passed iPad walk
- Test: apps/buyback-native/src/layout.test.ts; the native-sim walk, started by hand
- Asked: Dec 25 2026
- Owner: "Make sure that every single app is working for iPhone Duo"
- Rule: every screen works on the iPhone Duo closed, open, folded and turned on its side, and uses the wide screen: the list and the page side by side, nothing under the fold line.
- Done when: the walk passes on the iPhone Duo, the iPhone and the iPad for the build that goes to the store, its pictures were looked at with no fault left open, and the store listing shows the app on the iPhone Duo if the store has a place for it.

### REQ-132 A greeting on every holiday, with a small bonus code (platform REQ-132)
- Status: built, not live, switched off as shipped
- Proof: db/migrations/0143_text_stop.sql (a text STOP also stops marketing email); db/migrations/0133_holiday_greetings.sql (the holidays from kit 0.85.0, who is greeted, the percent bonus code, the day's limit); src/server/greetings.ts (the minute job); emails/src/emails/holiday_greeting.mjs; src/app/admin/growth/page.tsx, tab Holiday greetings
- Test: db/tests/99_zz_text_stop.sql; db/tests/27_growth.sql (off as shipped, the code's cap, once a person, given back after a return, kept when typed in time, never stacked, worth less when the device is, not after its last day, nothing without a mailing address or with marketing off, half the day's email limit)
- Asked: Dec 25 2026
- Owner: "Send an email blast on every holiday that says Merry Christmas or Happy New Year, stuff like that, and offers them a small discount, as well as points on their profile." Then: "Implement that across all businesses and for all holidays."
- Rule: we buy devices, so the gift is a bonus on what we pay: a percent of one offer with a cap, once a person, never beside another bonus code. Rewards here are tiers by devices sold, not points, so a greeting never names points. Only people who agreed to our marketing email get it, never without our mailing address and the one-click unsubscribe link, and greetings take at most half of the day's email limit.
- Done when: merged, deployed, a text STOP reaches this business, a later migration switches greetings on, the mailing address is set in Settings, and the first holiday after that shows its people as sent under Admin > Growth > Holiday greetings.

### REQ-053 Buy by kind: pick "iPhone", we pick the cheapest one (platform REQ-148)
- Status: built, not live (the site is not live yet)
- Proof: db/migrations/0159_buy_by_kind.sql (the kinds, the pick, the request, the To do); src/features/shop/pick.ts (the words); src/app/shop/page.tsx and src/app/shop/pick/[kind]/route.ts; src/features/mobile/modules/public-build.ts (the app)
- Test: db/tests/99_zzzz_buy_by_kind.sql; src/features/mobile/modules/public-doc.test.ts
- Asked: Dec 31 2026
- Owner: "we need a feature across all Almash builds and even Karma Cars to have a book or purchase by category. So, for example, for Zillions, it would be t-shirt, and you can just pick the cheapest t-shirt. We'll pick it for you."
- Rule: a buyer picks a kind (iPhone, Samsung phone, Google Pixel, Android phone, iPad, MacBook) and lands on the device of that kind with the lowest price that works and is free: never one sold as broken, never one that is reserved, never a case. The price shows on the kind and on the device before they ask. Their request says that another one of the kind at that price is fine, so if the device sells first, Sales offers the next one. A kind with nothing for sale says so, and Sales gets one To do that closes by itself. Selling to us is by kind already (the estimator).
- Done when: merged, deployed, and on the live site and in the app a kind opens the cheapest device of it, and a request from there shows "or any iPhone at that price" on the lead.

### REQ-159 The staff portal's first screen looks and works as well as the best one (platform REQ-159)
- Status: built, not live
- Proof: src/app/staff/page.tsx (the kit's Today head in this brand's navy and amber); src/app/portal.css; src/features/portal/Todos.tsx
- Test: tests/e2e/lists.spec.ts (a figure on Today is the list it opens); tests/e2e/pages.spec.ts (every role, 375 and 1440, axe)
- Asked: Jan 2 2027
- Owner: "Yes, roll it out" (the new Today screen on every staff portal, each brand in its own colours, then check each live).
- Rule: shared parts come from the kit, the brand keeps its own name, colours and voice.
- Done when: merged, deployed, and the live staff portal was looked at on a phone and a computer as each role.
