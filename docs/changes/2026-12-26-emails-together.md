# Emails that come at the same moment arrive as one (kit 0.113.0)

- Before, one step in a sale could send a seller two or three emails in the same minute, and staff got one email for each thing that happened.
- Now the emails that are due to one person in the same run go as one: the newest on top, each with its own heading and button, one header and one footer. Nothing waits longer than before.
- Sign-in links, a new account, details to check, payouts, papers to sign, review requests, late notices, summaries and marketing always arrive on their own.
- An email that failed goes alone the next time. Every email keeps its own row and result in the outbox.
- No migration. The rules are in the kit (`email/combine`); this repository marks its layout and lists its own emails that go alone.
