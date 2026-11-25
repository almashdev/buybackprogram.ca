# 0063 Guide me

- What: the kit's `sql/guide-me.sql.tmpl` as it is (staff table `app.staff`, Admin `s.owner or s.role = 'admin'`), with no table grant to the web role; sellers are person kind `seller`. The three Guide me functions join the pinned list in `db/tests/02_security.sql`.
- Screens: Guide me in the staff menu (every role) and on the seller's account page; `/api/guide-me` (staff, or `?as=seller`), as the Almash site has it.
- Step files: `src/features/guide-me/flows/*.json`, checked by `src/features/guide-me/flows.test.ts` (kit `checkFlows`); coverage in `docs/guide-me-coverage.md`.
- Tests: `db/tests/98_guide_me.sql` (the kit's test, browser roles checked by their grants). `scripts/test-db.sh` grants the test helpers to the browser and server roles, so tests that switch roles run.
