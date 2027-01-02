-- 0195: nobody gets two marketing emails within two days.
select test.suite('99 marketing gap');
create function pg_temp.mail(p_to text, p_subject text, p_template text default null, p_category text default 'marketing') returns void language sql as $$
  insert into app.notification_outbox (to_address, subject, html, body_text, category, template, unsubscribe_url, rendered_at, created_at, send_after)
  values (p_to, p_subject, 'x', 'x', p_category, p_template, 'https://buybackprogram.ca/unsubscribe/gap', now(), now() - interval '1 hour', now() - interval '1 hour' + case when p_subject = 'b' then interval '1 minute' else interval '0' end) $$;
create function pg_temp.look(p_to text) returns text language sql as $$
  select string_agg(subject || ' ' || status || case when send_after > now() then ' waits ' || round(extract(epoch from send_after - now()) / 86400.0, 1) else '' end, ', ' order by subject) from app.notification_outbox where to_address = p_to $$;
select pg_temp.mail('gap1@people.example', 'a'), pg_temp.mail('Gap1@people.example', 'b'), pg_temp.mail('gap1@people.example', 'c', null, 'transactional');
select app.marketing_gap();
select test.eq('of two at once one goes, a sale email always', pg_temp.look('gap1@people.example') || ' / ' || pg_temp.look('Gap1@people.example'), 'a queued, c queued / b queued waits 2.0');
update app.notification_outbox set status = 'sent', sent_at = now() - interval '12 hours' where to_address = 'gap1@people.example' and subject = 'a';
update app.notification_outbox set send_after = now() - interval '1 minute' where to_address = 'Gap1@people.example';
select app.marketing_gap();
select test.eq('two days from the one that went', pg_temp.look('Gap1@people.example'), 'b queued waits 1.5');
update app.notification_outbox set sent_at = now() - interval '49 hours' where to_address = 'gap1@people.example' and subject = 'a';
update app.notification_outbox set send_after = now() - interval '1 minute' where to_address = 'Gap1@people.example';
select app.marketing_gap();
select test.eq('after two days it goes', pg_temp.look('Gap1@people.example'), 'b queued');
select pg_temp.mail('gap2@people.example', 'a news'), pg_temp.mail('gap2@people.example', 'greeting', 'holiday_greeting');
select app.marketing_gap();
select test.eq('a greeting goes on its day, the other one waits', pg_temp.look('gap2@people.example'), 'a news queued waits 2.0, greeting queued');
select pg_temp.mail('gap3@people.example', 'a news'), pg_temp.mail('gap3@people.example', 'greeting', 'holiday_greeting');
update app.notification_outbox set status = 'sent', sent_at = now() - interval '1 day' where to_address = 'gap3@people.example' and subject = 'a news';
select app.marketing_gap();
select test.eq('somebody who just had one gets no greeting', pg_temp.look('gap3@people.example'), 'a news sent, greeting suppressed');
update app.notification_outbox set status = 'queued', template = null, code = 'game_code_reminder', last_error = null where to_address = 'gap3@people.example' and subject = 'greeting';
select app.marketing_gap();
select test.eq('nor the reminder of a code, which would come after its last day', pg_temp.look('gap3@people.example'), 'a news sent, greeting suppressed');
select pg_temp.mail('gap4@people.example', 'a'), pg_temp.mail('gap4@people.example', 'b');
update app.notification_outbox set claimed_at = now() where to_address = 'gap4@people.example' and subject = 'a';
select app.marketing_gap();
select test.eq('one that is on its way right now counts', pg_temp.look('gap4@people.example'), 'a queued, b queued waits 2.0');
select test.mk_staff('gap_adm', 'admin');
select pg_temp.mail('gap_adm@example.test', 'a'), pg_temp.mail('gap_adm@example.test', 'b');
select pg_temp.mail('gap5@people.example', 'a'), pg_temp.mail('gap5@people.example', 'b');
select app.outbox_due(0);
select test.eq('the sender asks it; a test to staff does not wait', pg_temp.look('gap5@people.example') || ' / ' || pg_temp.look('gap_adm@example.test'), 'a queued, b queued waits 2.0 / a queued, b queued');
update app.setting set value = '0' where key = 'marketing_gap_days';
update app.notification_outbox set send_after = now() - interval '1 minute' where to_address like 'gap5@%';
select app.marketing_gap();
select test.eq('0 in Settings switches it off', pg_temp.look('gap5@people.example'), 'a queued, b queued');
update app.setting set value = '2' where key = 'marketing_gap_days';
delete from app.notification_outbox where to_address ilike 'gap%@%';
