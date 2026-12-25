# Native app parity (REQ-094)

The app is fully native (no web view, no website link in place of a screen) and shows every page and portal of the site.

## How it fits together

- Routing table: `apps/buyback-native/parity.json`, built by `node scripts/merge-parity.mjs` (inside the app folder) from `parity/<part>.json`. Key = a site route pattern (Next.js folder names, for example `/sell/[model]/[place]`). Value = a screen file name in `src/screens/**` (without `.tsx`), or `none: <reason>` for a route that only redirects. The check is `node node_modules/@almash/kit/bin/native-parity-check.mjs buyback` run from the repo root.
- Opening a link: every link is a site path. `useNav().open(path)` and `<Route path />` (src/nav.tsx) resolve it through `parity.json` (src/routes.ts) and draw that screen. A screen receives `{ path, params, query }`.
- Screens are registered by name in `src/screens/<part>/index.ts` (or `staff/sales.ts`, `staff/ops.ts`). The tabs and the grouped More menu of each role are data in `src/portals/menu.ts` (at most five tabs and seven groups; a test holds that) and are drawn by `src/Shell.tsx`: tabs at the bottom on a phone, a rail at the side on an iPad, an open iPhone Duo and in landscape, where a list and its page show side by side (`src/layout.ts`). Roles: public, seller, investor, sales, intake, finance, admin. Two screens have no website page: `/app/settings` and `/app/chat` (the live chat, a bubble on the website).
- Components: only `src/ui.tsx` (re-exports the kit). Lists use `PullActionsList` (search, new, filter). Brand colours: `src/theme.ts`.
- Pages made of words and pictures are server documents (`src/features/mobile/doc.ts` blocks) built from the same data as the website page and drawn by one block renderer. Pages with forms, lists and actions are typed screens on typed endpoints.
- Server: `src/features/mobile/modules/<part>.ts` exports `Handler[]` (registry.ts). Auth is `public`, `seller` (Bearer `bbs_...` session token) or `staff` (Bearer `bbk_...` phone key). Staff writes go through the database door, so roles are enforced in the database as on the site. `GET /seller/me` and `GET /staff/me` (returns `{ name, roles }`) decide the portals.
- Money out (Finance: mark a payout sent or failed, send through Airwallex; Admin: pay a partner, send a campaign) is in the app, but a phone key alone never moves money. The app asks for Face ID or a fingerprint, then the person's authenticator code (`POST /staff/elevate`, checked against `app.money_totp`, migration 0079), and gets a token for five minutes (header `x-buyback-elevate`, kept in memory only). Money acts carry `money: true` in the page model and run on `POST /staff/ops/money/do` and `POST /admin/money/do`, which call the same database actions as the website forms (role checks, the Finance limit and a second approver stay in the database). The plain `/staff/ops/do` and `/admin/do` lists never hold a money action. `MOBILE_ELEVATE_SECRET` must be set; owner steps in `docs/handoff/OWNER_STEPS.md`, The phone app.
- The device checks: the rules are in `src/screens/check.ts` (the same as `app.checklist_missing` in migration 0056), Intake's checklist is `Checklist.tsx` (typed values, photos, the ruler tick, a second test when the seller's own test differs, a reason for every skip) and the seller's own test is `Walk.tsx` with the checks the phone runs itself in `DeviceTests.tsx`.
- A phone key that is over the calls limit for the minute answers `rate`, never `auth`: only `auth` signs a phone out (`keyRefusal` in `contract.ts`).
- Both sides change together (APP+WEB): a new site page or action needs its endpoint and screen in the same PR.

## Checks

`npm test` (root, includes the mobile contract and registry tests), `npm test` and `npx tsc --noEmit` in `apps/buyback-native`, the parity check above, `node scripts/merge-parity.mjs --check`.
