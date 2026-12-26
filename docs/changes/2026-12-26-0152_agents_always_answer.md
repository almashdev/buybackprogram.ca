# An agent always answers, and never promises money (0152, REQ-050, 2026-12-26)

An agent could end a conversation without an answer, or hand it to a person while the seller heard nothing. A refund, a credit or free days in other words ("we take care of the fee") were not stopped.

Now:

- Nobody who writes is left without an answer. When the agent cannot answer, code sends one fixed text at once: we have your message and a person on our team will reply. It goes in the chat, on the sale page or by email. Once in 12 hours.
- That opens a To do for the role. It closes when a person answers, and it is told again after 4 hours, by day, three times at most.
- Somebody who writes again is answered at once, at most 8 times a day for one conversation.
- Staff, on Agents: "Decide, and let the agent answer" and "Only a person writes to them".
- No message gives money, days or a credit in any words, says that nobody is here, or tells anybody to wait with paying, booking or signing. The agent writes it again without that. Our own published rules may still be said. The checks on amounts are as they were.
- The monthly limit on what the agents may cost is as it was.
- The fixed text to a lead is no first reply. The lead stays new, so a person still calls first when a phone number is on file.

Shared part: `@almash/kit` 0.104.0, `sql/agents-always-answer`. No guide page changes: the Agents page explains itself. The agents of this site stay off until an Admin switches them on.

Test: `db/tests/99_zzzz_agents_always.sql`.
