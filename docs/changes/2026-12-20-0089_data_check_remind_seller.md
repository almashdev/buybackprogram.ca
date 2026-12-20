# 0089 Data check reminders: one a day per seller, Sales and Finance only

REQ-029, review fixes on 0088.

- `app.data_check_remind` kept the 20 hour limit per record kind, so a seller could get a reminder for a sale and another for their account on the same day. The limit is now on the seller, whichever path staff use.
- The door routes `staff_do:data_check_answer` and `staff_do:data_check_remind` were open to every staff role, so Intake could email a seller. They are now for Sales and Finance (and Admin, who passes every route). Every role still reads the list (`staff_read:data_checks`) and the checks on the sale page; Intake inspects devices and sees what is open.

Test: `db/tests/50_data_checks.sql` (Intake is refused both actions, the sale path waits a day after the seller path and the other way round, one email only).
