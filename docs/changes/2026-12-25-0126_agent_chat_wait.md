# Change record: 0126 a live chat before the agents are switched on (REQ-050, REQ-112)

- Kit 0.73.3: a visitor who asks for a person after an automatic answer waits again, also when they ask a second time (`app.reply_watch_row`, `app.chat_handoff`).
- Kit 0.73.6: an agent takes a chat nobody has after 2 minutes, one a colleague has after 10. New settings in `app.agent_setting`, new column `app.chat.seen_at` (a person of the team opened it). An agent working on a waiting chat writes nothing when somebody answered since, or a colleague still has time.
- Kit 0.74.1: a sentence refused for giving something away is left out, the rest is answered. `docs/agents` holds none of the refused words.
- Kit version 0.74.1 on the website and in the app, with its style lines: the Report a bug window has the brand's colours, and Lens figures are navy.
- Backward compatible: columns with a default, functions patched in place. The agents are still off.
- Tests: `db/tests/99_zz_chat_wait.sql`, `db/tests/99_role_agents.sql`.
