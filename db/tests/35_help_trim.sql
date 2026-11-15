-- Release 4, part 3: the stuck help thresholds and nightly storage trimming.
select test.suite('help and trimming');
select test.mk_staff('ht_intake', 'intake');
select test.ok('every role reads the stuck help thresholds', (app.door(test.id('staff:ht_intake'), 'aal2', 'staff_read', 'stuck_settings', '{}') ->> 'idle_minutes')::integer = 4);
insert into app.notification_outbox (to_address, subject, html, body_text, category, status, created_at) values ('old@example.test', 'Old', '<p>old</p>', 'old', 'transactional', 'sent', now() - interval '14 months');
insert into app.client_error (message, sig, at) values ('old error', 'old-error-sig', now() - interval '100 days');
select test.ok('the nightly trim clears old email bodies and old errors', (app.trim_storage() ->> 'email_bodies')::integer >= 1);
select test.ok('the record of the email stays, without its text', exists (select 1 from app.notification_outbox where to_address = 'old@example.test' and html = '' and subject = 'Old'));
select test.ok('old client errors are gone', not exists (select 1 from app.client_error where message = 'old error'));
select test.ok('the run is in the audit log', exists (select 1 from app.audit_log where action = 'trim_storage'));
