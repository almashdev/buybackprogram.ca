-- 0071 Kit 0.3.0: every email goes through Amazon SES (owner, Dec 5 2026). Marketing may now be recorded as sent by SES.
-- 'resend' stays a legal provider value for old rows. From the kit's upgrade-email-ses-only.sql.tmpl.
alter table app.notification_outbox drop constraint if exists notification_outbox_marketing_not_ses;
update app.schema_marker set version = 71, applied_at = now();
