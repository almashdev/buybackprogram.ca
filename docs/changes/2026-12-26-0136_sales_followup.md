# 0136: a form left unfinished is a lead, the result of a call in one tap and chat answers by email (almash REQ-112)

- **Unfinished forms.** A person who types an email address or a phone number in one of our forms and leaves is a lead after ten minutes, with one To do for Sales. Kit `sql/leads.sql.tmpl` and `leads` (0.88.2). The contact is kept for 90 days at most, nothing is kept after "Decline" on the cookie notice, and the form sent later becomes the one open lead.
- Nobody and nothing writes to such a lead by itself: no email, no text, no agent. A person reaches out once. The privacy policy says what is kept and for how long.
- Nothing is kept until the new version of the privacy policy is the one on the site (`app.unsent_told`).
- Switch: setting `unfinished_forms_on` (1 on, 0 off).
- **The result of a call, in one tap** on the lead: talked, no answer, left a message, call later, not interested. It writes the note, moves the status and opens a To do when it is time to call again (`app.lead_outcome`).
- **Why now**: the lead page says what makes the lead hot.
- **Chat answers by email.** A person who left the chat gets the answer by email, once for each answer, with a link back. Somebody who still has the chat open gets none (`chat_reply`).
- Tests: `db/tests/99_zz_unfinished_forms.sql`.
- Rollback: put the previous site version back; the table and the functions may stay.
