# BuyBack setup

What runs where. The steps are in `docs/handoff/GO_LIVE.md`; this page explains the parts.

| Part | How it works | Where to look |
|---|---|---|
| Domain and proxy | Cloudflare, free plan. Records for `@`, `www` and `api` point at the Almash server | Platform repo: `infra/server/dns.conf`, workflow `server-dns` |
| Server | One Almash server. The site is the container `buyback-web` behind Caddy | `infra/Dockerfile`, `infra/site.caddy` |
| Deploy | `ci.yml` runs every check, then calls the platform's `deploy-brand` workflow. It starts by hand on `main`, or from a tag `rNN` | `.github/workflows/ci.yml` |
| Settings and keys | The server makes its own secrets. Keys of outside services come from the GitHub secret `APP_SECRETS`. Every name is in `.env.example` | `src/lib/env.ts` |
| Database | Postgres on the same server, database `buyback`. A deploy takes a copy, checks for changes made by hand, then migrates | `db/migrations`, `db/tests` |
| Files | The folder `/data/files` (`STORAGE_DIR`), kept between deploys and in the nightly backup | `src/server/files.ts` |
| Email out | Amazon SES only | `src/server/mail.ts` |
| Email in | Cloudflare Email Routing, to one mailbox. The email worker also puts replies on the sale or the lead | `infra/cloudflare/email-forwarder` |
| Phone and texts | The shared line belongs to the hub. This site holds no phone key | `src/server/texts.ts` |
| Staff sign-in | The Almash hub, with two-step sign-in. If the hub is down, or the authenticator is lost: GO_LIVE.md, "Lost authenticator" | `src/app/sso` |
| Seller sign-in | Almash account, Google, password, a link by email or a code by text | `src/app/account/sign-in` |
| Payouts | Interac e-Transfer, sent by hand and recorded. Airwallex for direct deposit once its keys are set. The site takes no card payments | `src/integrations/payouts` |
| AI | One paid API (`AI_API_KEY`) for the agents, the staff assistant, page drafts and photo reading. The chat, the FAQ and lead intent are plain code | `src/integrations/llm` |
| Jobs | The server calls `/api/tick` every minute | `src/server/tick.ts` |
| Phone app | Expo, one app for sellers and staff | `apps/buyback-native`, `docs/apps/native-publish.md` |
