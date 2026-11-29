## buybackprogram.ca

Patches: `buybackprogram.ca/0001-Security-sanitize-remote-blog-HTML.patch`, `buybackprogram.ca/0002-Hosting-build-as-a-standalone-Node-server-for-the-co.patch`

- **0001** blog HTML passes through the same `lib/sanitize-html.ts`; slug URL-encoded.
- **0002** standalone build, Dockerfile, health routes, `@vercel/analytics` removed.
- Type errors: 0 / 1. Build: pass. Probes: `/`, `/blog` 200.
- Env: none. Server needs: no cron, no storage.

---

