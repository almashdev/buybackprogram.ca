# 0164_follow_ups: every lead is followed up, and an emailed reply is answered (platform REQ-142, REQ-145)

Before: an email from somebody who already had a request went on that request as a note, and only an alert told Sales. A question with a phone number waited for a call, however long nobody called. An open offer got one look by the agent, and a lead that did not answer got none.

Now:

- An email on an open request waits for an answer like a chat does, and the Sales agent answers it after ten minutes. When a colleague holds the request, the email is theirs for an hour, and a To do on their own list says so. Then the agent answers, and the colleague has the request again. When no agent took it in three hours, that To do stays open. An answer on another request of the same person counts.
- What waited for more than a week stays with a person, so switching the agents on writes to nobody about a question of long ago.
- A person still calls first when somebody left a phone number. When nobody called for three hours, or they wrote an email, the agent answers by email. That call stays open for a person, and an offer still waits for it.
- When somebody does not answer, the Sales agent writes again about 1, 2 and 4 days after our last message, between 9 am and 8 pm in Toronto. With the first answer that makes four messages. The count starts again when they write to us. An open offer is part of it: the message says its last day, and the emails about the offer that the site sends count too.

It stops when they answer by email, form, chat or on their sale page, when a sale of theirs goes on, when they say no or unsubscribe, when a colleague holds one of their requests, while an open To do about them waits for a person, and for two days after an email that a person of ours wrote. A question to the privacy desk, a game and a form that was never sent get no follow-up.

When more than three are late by a day, or one by two days, one To do tells it. It closes itself when none is late. Each message is a new one: the rules are in `docs/agents/sales.md`.

Email only. Guide: none, no step of a staff page changed.

Test: `db/tests/99_zzzzz_follow_ups.sql`.
