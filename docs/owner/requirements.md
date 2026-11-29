# Owner requirements

Every owner instruction is written here (his words, the date, a Done when) before work on it starts.

## Nov 28

### Port the CarmaCars Nov 28 hotfixes
- Status: in progress (the one box is ticked; the portal, database and email items are still to be re-checked, see below)
- Proof: README.md:45 (hotfix rule)
- Test: GAP (process rule)
- Asked: Nov 28 14:01
- Owner: "Apply every single one of these changes to the Almash builds as well, and make sure you haven't left any changes hanging."
- Source: carmacars/carmacars, commits on origin/r50-hotfix2 since 2026-11-28T00:00 Toronto and branch origin/hotfix-design (REQ-139 to REQ-164 in its docs/owner/requirements.md). The CarmaCars repo is read-only here. Owner, Nov 28 18:52: "For the Almash builds, just copy the relevant code. Don't build from scratch." So copy each item's CarmaCars code (and its tests) and adapt only what must differ here: names, branding, the business's words and data. No CarmaCars name or car wording stays in anything a user sees.
- Checklist (each: CarmaCars commit, what, why):
  - [x] 40f1160f: Process: fixes to the live site ship as hotfixes on the live branch, deployed as soon as the full checks pass; never a new release name or number (CarmaCars REQ-160). Why: the owner does not want a release per fix. Proof: README.md:45. Test: GAP (process rule).
- Not applicable yet: the portal, database and email items wait for the requirement below; once it is built, each is re-checked here.
- Done when: every box above is ticked with a Proof (file and line) and a Test, or struck out with a one-line reason, the change is on the default branch, and CarmaCars items that were still pending (kit guard, usage notices) are re-checked against CarmaCars once they ship.

### Admin portal, database and email
- Status: in progress (built and tested on branch admin-db-email; waits on the security review, the merge, and the owner's Supabase and SES setup for the live send-and-receive check)
- Proof: form to database: app/api/contact/route.ts:15 (device quote, business sale and contact forms, now posting to this site instead of almash.ca: components/sections/lead-form.tsx, business-sales.tsx, contact.tsx), lib/forms.ts (server-side validation), lib/leads.ts:51; Admin behind sign-in and the Admin role: middleware.ts:34, app/admin/(portal)/layout.tsx:13, app/admin/actions.ts:17 and :32, RLS supabase/migrations/001_leads_admin_email.sql:96-102; Admin list and update: app/admin/(portal)/page.tsx:18, app/admin/(portal)/leads/[id]/page.tsx, app/admin/actions.ts:43; email through SES: lib/email/send.ts:34, lib/leads.ts:91 (confirmation to the sender, notice to the business, both in email_log). Copied from the almash build (contact route and payload, contacts and email_log schema, Admin pages, the BuyBack Program email words and colours) and the cleanguys build (Supabase SSR clients and middleware).
- Test: tests/leads.test.ts, tests/email.test.ts, tests/admin.test.ts (pnpm test, 14 pass); supabase/tests/01_rls.sql (pnpm test:db on a fresh database, pass). Received in an inbox: GAP until the owner sets up SES (no live service touched here).
- Asked: Nov 28 16:15
- Owner: "Wdym by simple sites with no admin database or email. Those sites should definitely have all of that."
- Rule: this site gets what the other Almash builds have: a database for its leads and records, an Admin portal to see and work them, and email (sending through Amazon SES, receiving on its domain). The site's forms write to the database and notify by email. Same standards as the other builds (tests, no secrets in the repo).
- Done when: a form on the site creates a record in the database; Admin sees and updates it behind a sign-in; a confirmation email is sent through SES and received; each has a test; the Port checklist above is re-checked for the items that now apply.

### Form abuse protection
- Status: done
- Proof: honeypot lib/honeypot.ts, components/honeypot.tsx (in every public form), checked first in lib/forms.ts; per-IP limit of 5 leads an hour lib/leads.ts:70, hash lib/client-ip.ts, app/api/contact/route.ts:19, column supabase/migrations/002_lead_ip_hash.sql; confirmation no longer quotes the visitor's text (lib/leads.ts, lib/forms.ts words); control characters stripped from single-line fields lib/text.ts, lib/forms.ts `line`, and from the notice subject lib/leads.ts:107. Set LEAD_IP_SALT in Vercel (until set, the service role key is the salt).
- Test: tests/leads.test.ts (honeypot, 429 limit, IP hash, no quoting, CR/LF; pnpm test, 20 pass); supabase/tests/01_rls.sql (pnpm run test:db, pass).
- Asked: Nov 28, security review finding (medium: no rate limit or honeypot, the confirmation email relays visitor text from the brand's SES domain; low: CR/LF in name reaches the email subject)
- Done when: a filled honeypot saves and sends nothing; the sixth lead in an hour from one IP gets 429; the visitor confirmation holds no visitor text; no control character reaches a single-line field or a subject; each has a test.
