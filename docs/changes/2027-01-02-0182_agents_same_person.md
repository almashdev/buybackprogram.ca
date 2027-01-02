# 0182: an agent sends what the team asks, and a lead with only a phone number is followed up

Platform REQ-150, REQ-145. 0166 already let a message the team asks for pass the "a colleague wrote within two hours" rule, and took unfinished follow-ups off the list at 8 in the evening. This adds what was missing.

**What the team asks an agent to send goes out.**

- It may go to a lead with a phone number that nobody called yet, after four messages of the agent, and when the agent's items for the hour are used up. These limits are for the agent's own work.
- A colleague may ask about the lead they hold, an Admin about any lead. The lead of somebody else stays closed.
- Still refused: a person who said STOP or unsubscribed, an address that sends our mail back, "Only a person writes to this seller", and the checks on money and promises. "Preview only" and the monthly budget also stay.

**No follow-up in the evening or at night.** `app._agent_by_day` is the one place for the hours: 9 am to 8 pm in Toronto. Before, a follow-up that an agent took at 7:59 pm could leave after 8, and a reminder about one offer could leave at any hour. Now the runner hands none out, the send itself is refused, and the morning makes the item again.

**A lead with only a phone number is followed up to the end.** The first step is the call of the first reply, as before. Then `app.lead_phone_follow` (part of the `lead_follow` job, every 5 minutes) makes the steps 2, 3 and 4, 20, 44 and 92 hours after the last contact, as the emails of 0164.

- A text goes through the text door that the site has (`app.text_outbox`, the hub's shared line), signed, without the business name. It goes only when: texts are on and not paused, the number is in Canada or the United States, the newest text consent is given (the form gives an implied one for six months), the number is not on the STOP list and that list is less than a day old, nobody said that only a person writes to them, and they got no text in 20 hours. 100 a day at most.
- Otherwise Sales get a To do, "Call this lead again, step 2 of 4". It is due that day, opens the exact lead and is on the list of the person who has the lead. A text that did not go becomes this To do.
- Never two texts in a row. Answers to a text land on the shared line in the hub, and this site does not read them, so the next step is a person who looks there first.
- A To do older than a day says "Late" and goes to the top, the first call too.
- It ends when they answer, when a person talked with them, when the lead is closed, when a sale goes on, when a person chose the day to call again or a call is booked, or after a week.

New: table `app.lead_step`, settings `lead_phone_steps` and `lead_phone_text`. No agent is switched on, and no agent instruction changed.

Guide: staff (Work a new lead, Agents), admin (the settings table). What's new: `p2027-01-02-phone-leads`. Undo: set `lead_phone_steps` to 1.

Test: `db/tests/99_zzzzzzzzz_agents_same_person.sql`.
