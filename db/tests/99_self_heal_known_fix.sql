-- REQ-049: the site applies a known fix to a matching test error by itself (kit self-heal.sql.tmpl, playbook queue.outbox).
-- A test email fails on a passing provider error; the minute tick's engine (app.job_heal) opens an incident, matches the
-- playbook, sends the email again and checks that the error is gone. No person acts. The clock is moved 4 days ahead so the
-- rows earlier test files left do not count.
select test.suite('self heal known fix');
select now() + interval '4 days' as heal_now \gset
update app.heal_setting set enabled = true where id;
update app.heal_playbook set enabled = true, consecutive_failures = 0 where key = 'queue.outbox';
insert into app.notification_outbox (to_address, subject, html, body_text, category, status, attempts, send_after, last_error, created_at)
values ('heal-probe@example.test', 'Heal probe', '<p>x</p>', 'x', 'transactional', 'failed', 5, :'heal_now'::timestamptz - interval '40 minutes',
        'SES 503 Service Unavailable', :'heal_now'::timestamptz - interval '30 minutes')
returning id as heal_mail \gset
set role service_role;
select app.job_heal(:'heal_now') as heal_run \gset
reset role;
select test.eq('the engine sees the failed email as a problem', (select status from app.heal_incident where fingerprint = 'queue:outbox_failed' and last_seen = :'heal_now'), 'healing');
select test.eq('it picks the known fix by itself', (select p.key || ' ' || a.action || ' ' || a.result from app.heal_attempt a join app.heal_incident i on i.id = a.incident_id
  join app.heal_playbook p on p.id = a.playbook_id where i.fingerprint = 'queue:outbox_failed' and a.started_at = :'heal_now'), 'queue.outbox requeue_outbox ok');
select test.eq('the fix sends the email again', (select status || ' ' || (send_after = :'heal_now'::timestamptz)::text from app.notification_outbox where id = :'heal_mail'), 'queued true');
set role service_role;
select app.job_heal(:'heal_now'::timestamptz + interval '11 minutes') as heal_check \gset
reset role;
select test.eq('the check after the fix: healed by the playbook', (select status || ' ' || healed_by from app.heal_incident where fingerprint = 'queue:outbox_failed' and first_seen = :'heal_now'), 'healed playbook');
select test.eq('the attempt is verified', (select verified from app.heal_attempt a join app.heal_incident i on i.id = a.incident_id where i.fingerprint = 'queue:outbox_failed' and a.started_at = :'heal_now'), true);
select test.eq('no person was asked: no escalation', (select escalated_at from app.heal_incident where fingerprint = 'queue:outbox_failed' and first_seen = :'heal_now'), null::timestamptz);

-- almash REQ-158: a repair the circuit breaker switched off comes back after seven days; failures are counted for 24 hours
select test.suite('repairs come back');
update app.heal_setting set enabled = true where id;
select id as back_pb from app.heal_playbook where action is not null order by key limit 1 \gset
select id as off_pb from app.heal_playbook where action is not null order by key offset 1 limit 1 \gset
update app.heal_playbook set enabled = true, consecutive_failures = 4 where id in (:'back_pb', :'off_pb');
select app.heal_breaker(:'back_pb', now() - interval '8 days');
select app.heal_breaker(:'off_pb', now() - interval '8 days');
update app.heal_playbook set disabled_reason = 'Switched off by an Admin' where id = :'off_pb';
set role service_role;
select app.job_heal(now()) as back_run \gset
reset role;
select test.eq('after seven days it is on again and its To do is done', (select enabled::text from app.heal_playbook where id = :'back_pb') || '/' || (select count(*) from app.todo where source = 'heal_breaker:' || :'back_pb' and done_at is null), 'true/0');
select test.eq('what an Admin switched off stays off', (select enabled from app.heal_playbook where id = :'off_pb'), false);
update app.heal_playbook set enabled = true, consecutive_failures = 0, disabled_at = null, disabled_reason = null where id in (:'back_pb', :'off_pb');
select app.heal_tick_report('[{"name": "job_req158", "ok": false}]', now() - interval '30 hours');
select app.heal_tick_report('[{"name": "job_req158", "ok": false}]', now() - interval '1 hour');
select test.eq('only the failures of the last 24 hours are counted', (select fails_24h from app.heal_tick_run where job = 'job_req158'), 1);
delete from app.heal_tick_run where job = 'job_req158';
delete from app.heal_tick_fail where job = 'job_req158';
