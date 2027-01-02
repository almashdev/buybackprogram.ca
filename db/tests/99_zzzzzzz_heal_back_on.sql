-- heal-back-on.sql.tmpl: repairs come back, failures of a day, last month's plan (REQ-158)
select test.suite('kit repairs come back');
select id as pb from app.heal_playbook where key = 'queue.mail' or action is not null order by key limit 1 \gset
update app.heal_playbook set enabled = true, consecutive_failures = 4 where id = :'pb';
select app.heal_breaker(:'pb', '2027-01-01 12:00+00');
select app.heal_tidy('2027-01-07 12:00+00');
select test.eq('a repair that failed four times is off, with its To do', (select enabled::text from app.heal_playbook where id = :'pb') || '/' || (select count(*) from app.todo where source = 'heal_breaker:' || :'pb' and done_at is null), 'false/1');
select app.heal_tidy('2027-01-08 12:01+00');
select test.eq('after seven days it is on again and the To do is closed', (select enabled::text from app.heal_playbook where id = :'pb') || '/' || (select count(*) from app.todo where source = 'heal_breaker:' || :'pb' and done_at is null), 'true/0');
update app.heal_playbook set consecutive_failures = consecutive_failures + 1 where id = :'pb';
select test.eq('one more failure switches it off again', app.heal_breaker(:'pb', '2027-01-08 13:00+00'), true);
update app.heal_playbook set disabled_reason = 'Switched off by an Admin' where id = :'pb';
select app.heal_tidy('2027-02-08 12:00+00');
select test.eq('what an Admin switched off stays off', (select enabled from app.heal_playbook where id = :'pb'), false);
update app.heal_playbook set enabled = true, consecutive_failures = 0, disabled_at = null, disabled_reason = null where id = :'pb';
select test.eq('an Admin who switches it on closes the To do', (select count(*) from app.todo where source = 'heal_breaker:' || :'pb' and done_at is null), 0::bigint);
-- failures of 24 hours
select app.heal_tick_report('[{"name": "job_often", "ok": false}]', '2027-01-05 10:00+00'), app.heal_tick_report('[{"name": "job_often", "ok": false}]', '2027-01-05 10:01+00');
select app.heal_tick_report('[{"name": "job_often", "ok": true}]', '2027-01-05 10:02+00');
select test.eq('failures are counted, each once', (select fails_24h from app.heal_tick_run where job = 'job_often'), 2);
select app.heal_tick_report('[{"name": "job_often", "ok": true}]', '2027-01-06 09:00+00'), app.heal_tick_report('[{"name": "job_often", "ok": true}]', '2027-01-06 11:00+00');
select test.eq('and are gone a day later, though the job ran all the time', (select fails_24h from app.heal_tick_run where job = 'job_often'), 0);
select app.heal_tick_report('[{"name": "job_first", "ok": false}]', '2027-01-06 11:00+00'), app.heal_tick_report('[{"name": "job_first", "ok": false}]', '2027-01-06 11:01+00');
select test.eq('the very first run counts too', (select fails_24h from app.heal_tick_run where job = 'job_first'), 2);
delete from app.heal_tick_run where job in ('job_often', 'job_first');
-- the plan of a month
insert into app.todo (title, source, role) values ('plan dec', 'social:2026-12-01', 'sales'), ('plan jan', 'social:2027-01-01', 'sales');
select app.heal_tidy('2027-01-08 12:00+00');
select test.eq('last month''s plan is over, this month''s stays', (select string_agg(title, ',') from app.todo where title like 'plan %' and done_at is null), 'plan jan');
-- the build after a return to the previous one
insert into app.heal_incident (fingerprint, source, key, title, state, status, keep_open, escalated_at, first_seen, last_seen, next_try_at)
values ('hb:build', 'server', 'hb_build', 'Errors after the deploy', 'spike', 'escalated', true, '2027-01-01 12:00+00', '2027-01-01 11:00+00', '2027-01-01 12:00+00', '2027-01-01 12:00+00');
create function pg_temp.hb(p_deployed timestamptz, p_now timestamptz) returns boolean language plpgsql as $$ begin
  update app.heal_server_state set deployed_at = p_deployed; perform app.heal_tidy(p_now);
  return (select keep_open from app.heal_incident where fingerprint = 'hb:build'); end $$;
select test.eq('the old build that came back settles nothing', pg_temp.hb('2027-01-01 11:58+00', '2027-01-09 12:00+00'), true);
select test.eq('a later build settles nothing in its first hour', pg_temp.hb('2027-01-09 11:30+00', '2027-01-09 12:00+00'), true);
select test.eq('after an hour it does', pg_temp.hb('2027-01-09 10:30+00', '2027-01-09 12:00+00'), false);
delete from app.heal_incident where fingerprint = 'hb:build';
update app.heal_server_state set deployed_at = null;
