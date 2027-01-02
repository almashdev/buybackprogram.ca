# BuyBack Program app: publish steps

The app is `apps/buyback-native` (Expo, React Native), bundle and package id `ca.buybackprogram.app`. It signs people in to the site's mobile API (`/api/m/v1`) and receives phone alerts. CI type-checks it and runs its API client tests on every run (`native` job).
It replaces the older Capacitor shell in `apps/buyback` and its workflow `apps.yml`: do not build those for the stores. Delete them after the first Expo build is approved (owner's yes), but keep `apps/buyback/assets`: the app's icons are read from there.

## What Claude has built

- The app, its API client tests, the mobile API and phone alert registration.
- Phone alerts: each in-app notice is also a phone alert on every phone that turned alerts on, unless the person turned phones off for that topic. The words are the notice title only. Turning alerts on sends a test alert. Alerts leave the server from the minute tick through Firebase (`FCM_SERVICE_ACCOUNT`); without it the queue waits.
- Widgets (Home Screen and Lock Screen), the live card of a sale (Lock Screen and Dynamic Island, sellers only) and the icon menu, from app version 1.1.0. The server starts and updates the card from the minute tick through the same Firebase key, so a card that starts with the app closed needs step 5 (the Apple push key).
- On iPhone the widget is a second target, `ca.buybackprogram.app.ExpoWidgetsTarget`. It needs its own provisioning profile; EAS makes it with the app's when the first build signs in to Apple.
- `docs/notifications/map.json` says which page each alert opens. `npm run check:notifications` fails for an event with no page.
- Universal links and app links: `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` answer 404 until the two values below are set, then serve the file.
- The manual EAS build workflow `.github/workflows/apps-native.yml`. Store listing words: `docs/apps/store-listing.md`.
- `node node_modules/@almash/kit/bin/native-app-check.mjs` lists any gap in all of the above (CI runs it).

## What the owner does (accounts and keys)

Everything here is under Almash Inc., never another brand's account. Claude never types a password, a key or a code; paste secrets yourself. The company-wide steps (1, 2 and the Expo account) are done once for all brands; the Firebase and store records are per app.

1. **D-U-N-S number** for Almash Inc. (free, about 5 business days). Skip if it exists.
2. **Apple Developer Program**, organisation, 99 USD a year (once for all brands). Then App Store Connect: make the app record `BuyBack Program`, bundle id `ca.buybackprogram.app`. Tell Claude the 10 character Team ID and the app's Apple ID (App Information, a number): Claude puts that number in `apps/buyback-native/eas.json` (`ascAppId`), which holds a placeholder today. Until then a run with Submit ticked stops before it builds and says so (`scripts/check-submit.mjs`).
3. **Google Play Console**, organisation, 25 USD once (all brands). Make the app `BuyBack Program`, package `ca.buybackprogram.app`. After the first signed build, copy the app signing SHA-256 fingerprint (Play Console, Setup, App signing).
4. **Expo account** (free, once): make an access token (expo.dev, Account settings, Access tokens) and add it as the GitHub secret `EXPO_TOKEN` on this repository.
5. **Firebase** (console.firebase.google.com): make the project `buyback` with the Android app `ca.buybackprogram.app` and the iPhone app `ca.buybackprogram.app`. Upload the Apple push key (Apple Developer, Keys, Apple Push Notifications) to Firebase, Project settings, Cloud Messaging. Download `google-services.json`, `GoogleService-Info.plist` and the service account JSON (Project settings, Service accounts, Generate new private key).
6. **Server keys**: add these lines to the GitHub secret `APP_SECRETS` of this repository (environment `production`): `FCM_SERVICE_ACCOUNT` (the service account JSON on one line), `APP_APPLE_TEAM_ID` (step 2), `APP_ANDROID_CERT_SHA256` (step 3, comma separated if several), `MOBILE_ELEVATE_SECRET` (any random text of 32 characters or more; without it money cannot be sent from the app). For the Google button in the app, also `GOOGLE_IOS_CLIENT_ID` and `GOOGLE_ANDROID_CLIENT_ID` (Google Cloud, Credentials). The next deploy picks them up. To check: `https://buybackprogram.ca/.well-known/apple-app-site-association` opens a file, not a 404.
7. **GitHub secrets** for the build: the two Firebase files as `GOOGLE_SERVICES_JSON` and `GOOGLE_SERVICE_INFO_PLIST` (base64 of each file).
8. **Store keys for submitting** (each store makes the key; paste them yourself as GitHub secrets, base64 of the file): App Store Connect, Users and Access, Integrations, App Store Connect API, make a key with the App Manager role: `APP_STORE_CONNECT_API_KEY` (the .p8 file), `ASC_KEY_ID`, `ASC_ISSUER_ID`. Google Play Console, Setup, API access: make a service account with the Release manager role: `PLAY_SERVICE_ACCOUNT_JSON`.

## Before the first build

- The site must be live: the app talks only to buybackprogram.ca.
- Staff: each person makes their own phone key on the site (Help, My account), and types it in the app once.
- Walk every screen on the Simulators: workflow `native-sim` with `screens` ticked. It opens the app on an iPhone, an iPad and an iPhone Duo (closed, open and folded) and keeps the pictures.

## Build and submit (Claude, once the steps above are done)

1. Replace the icon files (`apps/buyback/assets/icon-only.png`, `apps/buyback/assets/splash.png`, `apps/buyback/assets/icon-foreground.png`, `apps/buyback/assets/icon-background.png`) with the final artwork if it changed (icon 1024 pixels square, splash 2732).
2. Run the workflow `apps-native` (Actions, Run workflow, platform `all`). It runs `eas build --profile production`.
3. Store pack: the listing text, graphics, review notes and the screenshot list are in `apps/buyback-native/store` (checked by `node node_modules/@almash/kit/bin/native-store-check.mjs`). Screenshots for the iPhone, the iPad, the iPhone Duo, an Android phone and an Android tablet are in `store/screenshots/<device>/`; take them again from the first test build with `scripts/store-shots.mjs` (see `docs/apps/store-listing.md`). Run the workflow again with Submit ticked: it sends the build to App Store Connect (TestFlight) and the Google Play internal track. Moving it to review and production release stays a click in each console. Review notes: give the review team a demo seller account (it goes in the stores' sign-in fields).
4. After approval, check on a real phone: sign in, turn alerts on (the test alert arrives), tap a link from an email (it opens the app), delete the account from Settings.
