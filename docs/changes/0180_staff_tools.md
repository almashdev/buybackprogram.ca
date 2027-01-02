# 0180: the database part of the staff tools

almash REQ-046 and REQ-141.

- The hub's feeds of leads and sales get `message`: what the person wrote, on one line, at most 500 characters. Without a message it says what they asked for (model, storage, condition, how many). A lead also gets `heat`, its intent score, and 0 once it is won or lost.
- `app.leads_list` is hottest first in the database, where the list is cut at 200. It was newest first, so an old hot lead could fall off. Closed leads stay newest first. The same rule in the page and in the app's pages is gone.
- The To do for a chat that waits says the person's last three messages of a day, oldest first. "hello?" hid the question before it (kit `reply-words-all`).
- An agent's To do about a lead, a sale or a chat opens that record. It had no address at all. The open ones get it too.
- `app.money()` keeps cents when there are any: 28499 is $284.99 and 28500 is $285. It cut them off, so the email "you are paid" and the payout alerts could say a dollar too little after a tip. Every email, text, alert and bill of sale that names an amount uses it. `app.money_exact` was the same rule a second time and now calls it. A bill of sale that is already signed keeps its own text.
- Pages and both apps show an offer, a payout, a tip, a commission and every other amount paid or due to the cent (`exact()` in `src/lib/cad.ts`). They rounded to the dollar: $284.99 read as $285. Price tables, search pages and the forecast stay in whole dollars.
- Leads from the prize game, the chat, a call back, a partner and the shop have a name in words.

"Take the next lead": this business has no such button.

Order: this lands after `claude/finish-jan2` (0172 to 0179), never before it. This branch has that one merged in and follows it with 0180 and the guide text in 0181. Its 0173 patches the address in `app.reply_todo_words`; this patches the words.

Guide: staff.md, Leads. What's new: p2027-01-02-staff-tools.

Test: `db/tests/99_zz_staff_tools.sql`, `db/tests/99_zz_reply_words.sql`, `db/tests/03_internal_api.sql`, `tests/e2e/staff-tools.spec.ts`.
