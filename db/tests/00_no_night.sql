-- Texts and phone alerts to sellers wait for the morning (0148). The suite runs at any hour, so the tests have no night;
-- 99_zz_answered.sql sets its own hours.
update app.setting set value = '0' where key in ('text_quiet_from_hour', 'text_quiet_until_hour');
