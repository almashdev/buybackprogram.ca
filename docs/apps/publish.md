# The old app shell, and the Apple Wallet pass

The app for the stores is `apps/buyback-native`. Its steps are in `docs/apps/native-publish.md`.

The older shell in `apps/buyback` and its workflow `apps.yml` are not used. Do not build them: both apps have the same id, so only one can be in the stores. Keep `apps/buyback/assets`, because the app reads its icons from there.

## Apple Wallet pass (owner steps)

An accepted sale can show "Add to Apple Wallet" on its page in the seller account (device, status and drop-off day, no price). The button stays hidden until these steps are done.

1. In the Apple Developer account, Identifiers: add a Pass Type ID (for example `pass.ca.buybackprogram.sale`) and create its certificate.
2. Export the certificate and key as PEM (key as PKCS#8), and download Apple's WWDR intermediate certificate as PEM.
3. Put five values on the server: `WALLET_PASS_CERT`, `WALLET_PASS_KEY`, `WALLET_WWDR_CERT`, `WALLET_PASS_TYPE_ID`, `WALLET_TEAM_ID`. Deploy again.
4. To check: open a signed test sale in the seller account. The button shows, and the pass opens in Wallet.
