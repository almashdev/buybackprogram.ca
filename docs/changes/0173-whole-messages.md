# Short whole texts, and no answer twice in the chat (platform REQ-150, 0173)

- **Texts**: the text of an urgent notice was cut at 300 letters, in the middle of a word, and the name came on top. Now it is at most 300 letters with the name, in whole sentences (`app.text_fit`). When it does not fit, no text goes; the email and the notice in the account still do.
- **Live chat**: a seller who asked again got the same price or the same ready answer again. Now the next step takes it: the website's AI, then a person. Opening words ("Good question.") do not make it a new answer. Needs the kit tag that has `saidAlready`.
- **Late follow-ups**: the To do "follow-ups to leads are late" comes from the site's own minute tick when the agents have been silent for 15 minutes. Before, only the agents' round counted them.

Looked at and fine already: a label or a pickup needs the address (0015). The text about a booked time names the slot the seller chose (0162).

Test: `db/tests/23_channels.sql`, `db/tests/28_chat_ai.sql`, `db/tests/99_zzzzz_follow_ups.sql`, `src/features/chat/again.test.ts`

Migration: 0173_whole_messages
Guide: none, no screen changed
