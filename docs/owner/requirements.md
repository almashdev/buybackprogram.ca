# Owner requirements

Every owner instruction is written here (his words, the date, a Done when) before work on it starts.

## Nov 28

### Port the CarmaCars Nov 28 hotfixes
- Status: not started
- Proof: none yet
- Test: GAP
- Asked: Nov 28 14:01
- Owner: "Apply every single one of these changes to the Almash builds as well, and make sure you haven't left any changes hanging."
- Source: carmacars/carmacars, commits on origin/r50-hotfix2 since 2026-11-28T00:00 Toronto and branch origin/hotfix-design (REQ-139 to REQ-164 in its docs/owner/requirements.md). The CarmaCars repo is read-only here. Port each item as new code in this repo's own style, with its own tests; do not copy CarmaCars text, names or car wording.
- Checklist (each: CarmaCars commit, what, why):
  - [ ] 40f1160f: Process: fixes to the live site ship as hotfixes on the live branch, deployed as soon as the full checks pass; never a new release name or number (CarmaCars REQ-160). Why: the owner does not want a release per fix.
- Not applicable here: everything else: a static marketing site with no admin portal, database, email sender or deploy scripts.
- Done when: every box above is ticked with a Proof (file and line) and a Test, or struck out with a one-line reason, the change is on the default branch, and CarmaCars items that were still pending (kit guard, usage notices) are re-checked against CarmaCars once they ship.
