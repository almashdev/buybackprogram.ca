# 0131 Holiday greetings (REQ-132)

- From the shared kit (0.83.0): 25 holidays with their words and days to the end of 2036, one greeting a person and holiday, on the day between 10 am and 6 pm Toronto time. A day of remembrance has the words only.
- The gift is a bonus on what we pay. `app.bonus_code` has a new column `bps`: the code adds that percent of the devices' price, `cents` is the most it adds, and each person (email address or phone number) uses it once. One code an offer, as before. An offer sent again after it ended loses the code when the code is over or was used on another offer. After the inspection the bonus is the same percent of what was found. Start: 5%, at most $50, 14 days.
- No points: rewards here are tiers by devices sold.
- Who: the people a campaign to everyone reaches, without staff, open disputes, money owed to us or a device flagged on its IMEI check.
- Nothing is sent and no run is opened while the mailing address is empty or marketing email is off (Settings). Greetings take at most half of the day's email limit and stay inside `marketing_per_day` (90 at the start): with more people than that, the rest of that day are skipped. Raise it in Settings before a holiday if the list is longer.
- A full day no longer loses a "still have that device?" email: it goes the next day.
- Bonus codes may be 24 characters long (they were 16).
- Switch off: Admin > Growth > Holiday greetings > Change the gift, or one holiday under Edit.
- Test: `db/tests/27_growth.sql`.
- Rollback: put the previous site version back; the table and functions may stay. A percent code then still follows the rules, as they are in the database.
- Migration `0132` brings the guide content that goes with it.
