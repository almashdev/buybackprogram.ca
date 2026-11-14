-- Last: the suites leave the database as the smoke run (scripts/check-all.sh) expects a fresh install, apart from the
-- seed data it reads. Every setting a test changed goes back to the value it had before the first change (from the
-- audit log), and the test email no one will send (example.test addresses) is cleared, so a payout limit or a
-- payout method switched on by a test never shows on the smoke run's pages.
select test.suite('leave clean');
update app.setting s set value = f.old from (
  select distinct on (subject) subject, detail -> 'old' old from app.audit_log where action = 'setting_set' and detail ? 'old' order by subject, id
) f where s.key = f.subject and f.old is not null and f.old <> 'null'::jsonb;
delete from app.notification_outbox where status = 'queued' and to_address like '%@example.test';
select test.ok('settings changed by the suites are back to their defaults', (select value from app.setting where key = 'payout_finance_limit_cents') = '100000'
  and (select value from app.setting where key = 'payout_cheque_enabled') = 'false' and (select value from app.setting where key = 'payout_crypto_enabled') = 'false');
select test.ok('no test email waits in the outbox', not exists (select 1 from app.notification_outbox where status = 'queued' and to_address like '%@example.test'));
