# 0190: the newest message of a waiting chat always shows

almash REQ-141.

- The To do for a chat that waits says the person's last three messages. They were cut together at 400 characters, so two long older ones pushed the newest one off the end. Each is now cut at 120 by itself.
- Test: `db/tests/99_zz_reply_words.sql`, two messages of 400 letters and a short one after them.
