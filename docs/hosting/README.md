# Hosting

Owner rule (2026-11-13, final): no Vercel and no Cloudflare Workers. BuyBack runs on the Almash server.

| Part | How |
|---|---|
| Website | Next.js standalone Node server in the `buyback-web` container, behind Caddy (`infra/Dockerfile`, `infra/site.caddy`), deployed with `almash deploy buyback` |
| Database | Self-hosted Postgres on the same server, database `buyback`, numbered migrations in `db/migrations/`, schema marker, row-level security |
| Files | The server's storage through the kit `Store` shape: the mounted folder `/data/buyback/files` (`STORAGE_DIR`), or an S3-compatible bucket when `STORAGE_S3_*` is set. Served only by `/files/<id>` after a permission check in the database. ID images are deleted on schedule |
| Scheduled work | The server's scheduler calls `POST /api/tick` every minute with `TICK_SECRET` |
| Email | Amazon SES (transactional and staff), Resend (marketing). Never Cloudflare Email |
| DNS and proxy | Cloudflare free plan: DNS, proxy and cache only |
| Analytics | The site's own beacon. No Vercel Analytics, no third-party tracker |
| CI and deploy | GitHub Actions `ci.yml`: checks, then deploy to the server over SSH with the deploy key. GitHub is the source of truth |

## Cutover from the old Vercel site

The old site had no database and no stored data, so the cutover is: deploy here, check `/api/health`, point the DNS records at the server, then remove the Vercel project. Every old address answers 200 here.

## History of this decision

The same day carried an earlier note to host on Cloudflare Workers with OpenNext. It was withdrawn within the hour and nothing of it remains in the repository.
