# BuyBack web image (from the Almash infra/docker/app.Dockerfile). Built on GitHub's runner from the check job's
# `next build` (output: 'standalone'); nothing is built on the server.
#   docker build -f infra/Dockerfile -t almash/buyback-web:<commit> --build-arg VERSION=<commit> .
FROM node:22-bookworm-slim AS final
ARG VERSION=dev
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1 APP_VERSION=${VERSION}
WORKDIR /app
COPY --chown=node:node .next/standalone ./
COPY --chown=node:node .next/static ./.next/static
COPY --chown=node:node public ./public
COPY --chown=node:node server/entry.mjs server/page-store.mjs ./
RUN install -d -o node -g node /data/copies /data/files /data/page-cache
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# entry.mjs stands in front of server.js: the page store, render cap and crawler pace (SEO_PAGES.md section 2)
CMD ["node", "entry.mjs"]
