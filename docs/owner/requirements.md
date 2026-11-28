# Owner requirements

Every owner instruction is written here (his words, the date, a Done when) before work on it starts.

## Nov 28

### Port the CarmaCars Nov 28 hotfixes
- Status: not started
- Proof: none yet
- Test: GAP
- Asked: Nov 28 14:01
- Owner: "Apply every single one of these changes to the Almash builds as well, and make sure you haven't left any changes hanging."
- Source: carmacars/carmacars, commits on origin/r50-hotfix2 since 2026-11-28T00:00 Toronto and branch origin/hotfix-design (REQ-139 to REQ-164 in its docs/owner/requirements.md). The CarmaCars repo is read-only here. Owner, Nov 28 18:52: "For the Almash builds, just copy the relevant code. Don't build from scratch." So copy each item's CarmaCars code (and its tests) and adapt only what must differ here: names, branding, the business's words and data. No CarmaCars name or car wording stays in anything a user sees.
- Checklist (each: CarmaCars commit, what, why):
  - [ ] 40f1160f: Process: fixes to the live site ship as hotfixes on the live branch, deployed as soon as the full checks pass; never a new release name or number (CarmaCars REQ-160). Why: the owner does not want a release per fix.
- Not applicable yet: the portal, database and email items wait for the requirement below; once it is built, each is re-checked here.
- Done when: every box above is ticked with a Proof (file and line) and a Test, or struck out with a one-line reason, the change is on the default branch, and CarmaCars items that were still pending (kit guard, usage notices) are re-checked against CarmaCars once they ship.

### Admin portal, database and email
- Status: not started
- Proof: none yet
- Test: GAP
- Asked: Nov 28 16:15
- Owner: "Wdym by simple sites with no admin database or email. Those sites should definitely have all of that."
- Rule: this site gets what the other Almash builds have: a database for its leads and records, an Admin portal to see and work them, and email (sending through Amazon SES, receiving on its domain). The site's forms write to the database and notify by email. Same standards as the other builds (tests, no secrets in the repo).
- Done when: a form on the site creates a record in the database; Admin sees and updates it behind a sign-in; a confirmation email is sent through SES and received; each has a test; the Port checklist above is re-checked for the items that now apply.
