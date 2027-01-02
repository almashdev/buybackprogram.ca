# A bill of sale to sign again is chased by itself (platform REQ-150, 0194)

- A seller who was asked to sign again gets the same email after 3 and 7 days (settings `sign_again_remind_days`, `sign_again_remind_again_days`), by day only and never within 2 days of another one.
- Three days after the last reminder Sales gets a To do to call, on the sale. It closes by itself when the seller signs or the sale ends.
- A seller who talks to a person only gets no reminder; the To do still comes.
- A first bill of sale needs no reminder of its own: the seller signs it in the same step as accepting, and an open offer has its own reminders.

Also in this release: the app's page for a broken device opens the quote with "broken" chosen, as the site does.

Test: `db/tests/99_zzzzzzz_loose_ends.sql`, `apps/buyback-native/src/screens/public/pub.test.ts`

Migration: 0194_sign_again_reminders, 0195_learn_content

Small faults seen in the iPhone Duo pictures, fixed in the app:

- The page of one record has no search of its own, so a list and its record side by side show one search field.
- The count on a tab hangs beside its icon, not over it.
- The title of the devices page stands above "Find your model".
- Times read "1:47 a.m." everywhere, and a state such as "Late" starts with a capital, on the website too.
- "Write to everybody who waits" says why nobody is on the list. A partner without an agreed amount no longer reads "$0". An investor's page of emails does not speak of texts.
