-- 0180: each person chooses their emails and texts, the database refuses to switch off what must come, and the evening and weekly digests.
select test.suite('email choices');
select test.mk_staff('ec_sal', 'sales'); select test.mk_staff('ec_ivy', 'intake'); select test.mk_staff('ec_fin', 'finance'); select test.mk_staff('ec_root', 'admin');
create temp table keep_ec as select key, value from app.setting where key in ('company_address', 'shop_news_hour', 'digest_evening_on', 'digest_evening_hour', 'digest_weekly_on', 'digest_weekly_hour', 'digest_rows', 'notify_text_urgent', 'notify_texts_per_day');
update app.setting set value = '"1 Example Street, Toronto"' where key = 'company_address';
update app.setting set value = 'true' where key in ('digest_evening_on', 'digest_weekly_on', 'notify_text_urgent'); update app.setting set value = '18' where key = 'digest_evening_hour'; update app.setting set value = '8' where key = 'digest_weekly_hour'; update app.setting set value = '5' where key = 'digest_rows';
create function pg_temp.at(p_day date, p_time text) returns timestamptz language sql as $$ select (p_day::text || ' ' || p_time)::timestamp at time zone 'America/Toronto' $$;
create function pg_temp.by(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.save(p_tag text, p jsonb) returns jsonb language sql as $$ select app.mail_choices_save(p_tag || '@people.example', null, p, 'link') $$;
create function pg_temp.is_on(p_email text, p_code text, p_ch text default 'email') returns text language sql as $$ select r ->> p_ch from jsonb_array_elements(app.mail_choices(p_email) -> 'groups') g, jsonb_array_elements(g -> 'rows') r where r ->> 'code' = p_code limit 1 $$;
create function pg_temp.kinds(p_email text) returns text language sql as $$ select string_agg(r ->> 'code', ',' order by n, m) from jsonb_array_elements(app.mail_choices(p_email) -> 'groups') with ordinality g(g, n), jsonb_array_elements(g -> 'rows') with ordinality r(r, m) $$;
create function pg_temp.put(p_code text, p_to text, p_dedupe text default null) returns text language plpgsql as $$ declare v uuid := app.notify(p_code, p_to, '{"first_name":"Ann","device":"iPhone 13"}', p_dedupe); begin return (select status from app.notification_outbox where id = v); end $$;

-- 1. every email belongs to a kind; what is about security, the law, a sale or money always comes
select test.eq('every email has its kind', (select string_agg(code, ',') from app.notification_type where choice is null), null::text);
select test.eq('marketing is never a plain switch', (select string_agg(t.code, ',') from app.notification_type t join app.mail_choice c on c.code = t.choice where t.category = 'marketing' and c.rule <> 'consent' and t.code not in ('review_request', 'review_reminder')), null::text);
select test.eq('urgent notices and money always come', (select string_agg(t.code, ',') from app.notification_type t join app.mail_choice c on c.code = t.choice where c.rule <> 'always' and t.code ~ '^(payout_|bill_of_sale|final_offer|offer_ready|account_|document_|staff_payout_|staff_approval)'), null::text);
insert into app.seller (id, email, name, email_verified_at, phone) values (test.id('ec:ann'), 'ec-ann@people.example', 'Ann Example', now(), '+16475550181');
select test.throws('money cannot be switched off', $$select pg_temp.save('ec-ann', '{"money":{"email":false}}')$$, 'always come');
select test.throws('nor a text about the sale', $$select pg_temp.save('ec-ann', '{"sale":{"text":false}}')$$, 'always come');
select test.throws('nor by writing in the table', $$insert into app.mail_off (address, choice, channel) values ('ec-ann@people.example', 'security', 'email')$$, 'foreign key');
select test.throws('whatever rule is written', $$insert into app.mail_off (address, choice, rule, channel) values ('ec-ann@people.example', 'security', 'always', 'email')$$, 'check');
select test.throws('a kind that is not on the page is refused', $$select pg_temp.save('ec-ann', '{"staff_leads":{"email":false}}')$$, 'from the list');
select test.throws('and a channel it does not have', $$select pg_temp.save('ec-ann', '{"chats":{"text":false}}')$$, 'from the list');
select test.throws('and an answer that is no switch', $$select pg_temp.save('ec-ann', '{"chats":{"email":"no"}}')$$, 'from the list');
select test.throws('no address, no change', $$select app.mail_choices_save('', null, '{}', 'link')$$, 'not valid');

-- 2. held where mail is queued
select test.eq('it waits to go', pg_temp.put('offer_reminder', 'ec-ann@people.example', 'ec:1'), 'queued');
select test.eq('the page answers with the new choice', pg_temp.save('ec-ann', '{"reminders":{"email":false}}') #>> '{groups,0,audience}', 'seller');
select test.eq('what waited is stopped', (select status || ': ' || last_error from app.notification_outbox where dedupe_key = 'ec:1'), 'suppressed: switched off by the person');
select test.eq('the next one is not sent', pg_temp.put('offer_reminder', 'EC-Ann@people.example'), 'suppressed');
select test.eq('the other kinds still come', pg_temp.put('offer_ready', 'ec-ann@people.example') || ' ' || pg_temp.put('chat_transcript', 'ec-ann@people.example'), 'queued queued');
select test.eq('another person is not touched', pg_temp.put('offer_reminder', 'ec-other@people.example'), 'queued');
select test.eq('the page shows it off for email, on for texts', pg_temp.is_on('ec-ann@people.example', 'reminders') || ' ' || pg_temp.is_on('ec-ann@people.example', 'reminders', 'text'), 'false true');
select pg_temp.save('ec-ann', '{"reminders":{"email":true}}');
select test.eq('on again, it comes again', pg_temp.put('offer_reminder', 'ec-ann@people.example'), 'queued');
-- texts
update app.setting set value = '50' where key = 'notify_texts_per_day'; delete from app.text_outbox where to_phone = '+16475550181';
create function pg_temp.texts() returns bigint language sql as $$ select count(*) from app.text_outbox where to_phone = '+16475550181' and status = 'queued' $$;
select pg_temp.put('offer_reminder', 'ec-ann@people.example');
select test.eq('a reminder is texted too', pg_temp.texts(), 1::bigint);
select pg_temp.save('ec-ann', '{"reminders":{"text":false}}');
select test.eq('switched off, the waiting text is dropped', pg_temp.texts(), 0::bigint);
select test.eq('the email still goes', pg_temp.put('offer_reminder', 'ec-ann@people.example'), 'queued');
select test.eq('with no text', pg_temp.texts(), 0::bigint);
select test.ok('each change is in the log by id, without the address', (select count(*) >= 3 and bool_and(subject = test.id('ec:ann')::text and detail::text not like '%@%') from app.audit_log where action = 'email_choices' and subject = test.id('ec:ann')::text));

-- 3. offers need consent, and the old unsubscribe says the same
select test.eq('off until they agree', pg_temp.is_on('ec-ann@people.example', 'offers'), 'false');
select pg_temp.save('ec-ann', '{"offers":{"email":true}}');
select test.ok('agreed', app.may_market_email('ec-ann@people.example') and pg_temp.is_on('ec-ann@people.example', 'offers') = 'true');
select app.email_suppress('ec-ann@people.example', 'unsubscribe');
select test.eq('the unsubscribe link switches it off here too', pg_temp.is_on('ec-ann@people.example', 'offers'), 'false');
select pg_temp.save('ec-ann', '{"offers":{"email":true}}'), pg_temp.save('ec-ann', '{"offers":{"email":false}}');
select test.ok('and this page does what the link does', not app.may_market_email('ec-ann@people.example') and exists (select 1 from app.email_suppression where address = 'ec-ann@people.example' and reason = 'unsubscribe'));
select app.email_suppress('ec-back@people.example', 'bounce');
select test.throws('an address that came back is not started again here', $$select pg_temp.save('ec-back', '{"offers":{"email":true}}')$$, 'came back');

-- 4. shop news in the same page
select test.ok('no shop row for a person who never asked', pg_temp.is_on('ec-ann@people.example', 'shop') is null);
select app.shop_news_add('{"email":"ec-ned@people.example","kinds":["ipad"],"consent_text":"Email me when new devices are in the shop.","ip_key":"k"}');
select app.shop_news_confirm((select token from app.shop_news where email = 'ec-ned@people.example'));
select test.eq('somebody who only follows the shop sees only what concerns them', pg_temp.kinds('ec-ned@people.example'), 'legal,money,shop');
select pg_temp.save('ec-ned', '{"shop":{"email":false}}');
select test.ok('off ends it', pg_temp.is_on('ec-ned@people.example', 'shop') = 'false' and not exists (select 1 from app.shop_news where email = 'ec-ned@people.example' and ended_at is null));
select pg_temp.save('ec-ned', '{"shop":{"email":true}}');
select test.eq('on again keeps the kinds they chose', (select kinds::text from app.shop_news where email = 'ec-ned@people.example' and ended_at is null and confirmed_at is not null), '{ipad}');
select app.shop_news_end('ec-ned@people.example', 'stopped');
select test.eq('the stop link of the shop email still works', pg_temp.is_on('ec-ned@people.example', 'shop'), 'false');

-- 5. investors and staff
insert into app.investor (name, email) values ('Ina Example', 'ec-ina@people.example');
select test.eq('an investor sees their own', pg_temp.kinds('ec-ina@people.example'), 'security,legal,investor_docs');
create function pg_temp.doc(p_subject text) returns bigint language plpgsql as $$ begin
  perform app.investor('mail', jsonb_build_object('staff', test.id('staff:ec_root'), 'rows', jsonb_build_array(jsonb_build_object('investor', (select id from app.investor where email = 'ec-ina@people.example'), 'subject', p_subject, 'html', '<p>x</p>', 'text', 'x'))));
  return (select count(*) from app.notification_outbox where to_address = 'ec-ina@people.example' and subject = p_subject); end $$;
select test.eq('a new document is emailed', pg_temp.doc('One'), 1::bigint);
select pg_temp.save('ec-ina', '{"investor_docs":{"email":false}}');
select test.eq('until they switch it off', pg_temp.doc('Two'), 0::bigint);
select test.ok('Sales sees leads and not the services of the site', pg_temp.by('ec_sal', 'staff_read', 'my_emails')::text like '%staff_leads%' and pg_temp.by('ec_sal', 'staff_read', 'my_emails')::text not like '%staff_site%');
select test.ok('an Admin sees every kind for staff', (select count(*) from app.mail_choice where 'staff' = any (audience)) = (select count(*) from app.mail_choice_rows('ec_root@example.test', 'staff')));
select pg_temp.by('ec_sal', 'staff_do', 'my_emails_save', '{"choices":{"staff_leads":{"email":false}}}');
select test.eq('staff switch off for themselves only', pg_temp.put('staff_contact_new', 'ec_sal@example.test') || ' ' || coalesce((select string_agg(distinct address, ',') from app.mail_off where choice = 'staff_leads'), ''), 'suppressed ec_sal@example.test');
select test.throws('and not what is about payouts', $$select pg_temp.by('ec_fin', 'staff_do', 'my_emails_save', '{"choices":{"staff_money":{"email":false}}}')$$, 'always come');
select test.throws('Sales does not read how many switched what off', $$select pg_temp.by('ec_sal', 'admin_read', 'mail_choices')$$, '');
select test.eq('an Admin does', (select r ->> 'email_off' from jsonb_array_elements(pg_temp.by('ec_root', 'admin_read', 'mail_choices')) r where r ->> 'code' = 'staff_leads'), '1');
select pg_temp.save('ec-ann', '{"chats":{"email":false}}');
select app.seller_delete(test.id('ec:ann'));
select test.eq('deleting the account deletes the switches', (select count(*) from app.mail_off where address = 'ec-ann@people.example'), 0::bigint);

-- 6. the digests, on a day of their own (Monday January 7, 2030) with nothing else in the books
create function pg_temp.lines(p_kind text, p_who text, p_at timestamptz) returns text language sql as $$ select string_agg((r ->> 'label') || ' / ' || (r ->> 'count') || ' / ' || replace(r ->> 'url', 'https://buybackprogram.ca', ''), E'\n' order by n) from jsonb_array_elements(app.digest_lines(p_kind, (select role from app.staff where id = test.id('staff:' || p_who)), test.id('staff:' || p_who), p_at)) with ordinality x(r, n) $$;
create function pg_temp.got(p_who text, p_kind text) returns bigint language sql as $$ select count(*) from app.notification_outbox where code = 'staff_digest_' || p_kind and to_address = p_who || '@example.test' $$;
create function pg_temp.digests() returns jsonb language plpgsql as $$
declare r jsonb := '{}'; d date := '2030-01-07'; s uuid := test.id('ec:sale'); y uuid := test.id('ec:pay'); l uuid := test.id('ec:lead'); n integer; eve timestamptz := pg_temp.at('2030-01-07', '18:20'); mon timestamptz := pg_temp.at('2030-01-14', '08:10');
begin
  begin
    perform set_config('session_replication_role', 'replica', true);
    delete from app.payout where true; delete from app.identity_check where true; delete from app.dispute where true; delete from app.call_booking where true; delete from app.sale where true; delete from app.lead where true; update app.site_check set ok = true where true;
    perform set_config('session_replication_role', 'origin', true);
    r := r || jsonb_build_object('empty', app.digests_tick(eve) + app.digests_tick(mon));
    insert into app.lead (id, name, email, kind, source, status, created_at, message) values (l, 'Lee Example', 'ec-lee@people.example', 'contact', 'contact', 'new', pg_temp.at(d, '09:00'), 'Hello');
    insert into app.sale (id, code, title, status, contact, offer_cents, token, accepted_at, received_at) values (s, 'BB-ECTEST', 'iPhone 13', 'received', '{"email":"ec-lee@people.example","name":"Lee Example"}', 30000, md5('ec') || md5('ec2'), pg_temp.at(d, '10:00'), pg_temp.at(d, '15:00'));
    insert into app.payout (id, sale_id, kind, amount_cents, method, status, due_at) values (y, s, 'payout', 30000, 'etransfer', 'due', pg_temp.at(d + 1, '12:00'));
    r := r || jsonb_build_object('sales', pg_temp.lines('evening', 'ec_sal', eve), 'intake', pg_temp.lines('evening', 'ec_ivy', eve), 'finance', pg_temp.lines('evening', 'ec_fin', eve), 'admin', pg_temp.lines('evening', 'ec_root', eve));
    r := r || jsonb_build_object('early', app.digests_tick(pg_temp.at(d, '17:59')), 'late', app.digests_tick(pg_temp.at(d, '20:00')));
    perform app.mail_choices_save('ec_ivy@example.test', array['staff'], '{"digest_evening":{"email":false}}', 'staff');
    perform app.digests_tick(eve); n := app.digests_tick(eve + interval '15 minutes');
    r := r || jsonb_build_object('again', n, 'got', pg_temp.got('ec_sal', 'evening') || ' ' || pg_temp.got('ec_fin', 'evening') || ' ' || pg_temp.got('ec_root', 'evening') || ' ' || pg_temp.got('ec_ivy', 'evening'), 'status', (select status from app.notification_outbox where code = 'staff_digest_evening' and to_address = 'ec_sal@example.test'),
      'no_weekly_at_night', pg_temp.got('ec_sal', 'weekly'));
    r := r || jsonb_build_object('tuesday', app.digests_tick(mon + interval '1 day'), 'w_sales', pg_temp.lines('weekly', 'ec_sal', mon), 'w_fin', pg_temp.lines('weekly', 'ec_fin', mon), 'w_ivy', pg_temp.lines('weekly', 'ec_ivy', mon));
    perform app.digests_tick(mon); n := app.digests_tick(mon + interval '40 minutes');
    r := r || jsonb_build_object('w_again', n, 'w_got', pg_temp.got('ec_sal', 'weekly') || ' ' || pg_temp.got('ec_ivy', 'weekly'), 'w_day', (select vars ->> 'day' from app.notification_outbox where code = 'staff_digest_weekly' and to_address = 'ec_sal@example.test'));
    update app.setting set value = 'false' where key = 'digest_evening_on';
    r := r || jsonb_build_object('off', app.digests_tick(eve + interval '1 day'));
    insert into app.lead (name, email, kind, source, status, created_at, message) select 'Lee Example', 'ec-l' || g || '@people.example', 'contact', 'contact', 'new', pg_temp.at(d, '11:00'), 'Hello' from generate_series(1, 7) g;
    r := r || jsonb_build_object('many', (select string_agg(x, '|') from regexp_split_to_table(pg_temp.lines('evening', 'ec_sal', eve), E'\n') x where x like '% more %'));
    raise exception using errcode = 'ZZ999';
  exception when sqlstate 'ZZ999' then null; end;
  return r;
end $$;
create temp table dg as select pg_temp.digests() r;
create function pg_temp.fill(t text) returns text language sql as $$ select replace(replace(replace(t, '{s}', test.id('ec:sale')::text), '{y}', test.id('ec:pay')::text), '{l}', test.id('ec:lead')::text) $$;
select test.eq('nothing to say, nothing is sent', r ->> 'empty', '0') from dg;
select test.eq('Sales in the evening: what was accepted, and the lead that waits', r ->> 'sales', pg_temp.fill(E'BB-ECTEST, iPhone 13 / Accepted today, $300 / /staff/sales/{s}\nLee / Nobody took this lead. Came in January 7, 9:00 am / /staff/leads/{l}')) from dg;
select test.eq('Intake: the bench', r ->> 'intake', pg_temp.fill('BB-ECTEST, iPhone 13 / On the bench since January 7 / /staff/sales/{s}')) from dg;
select test.eq('Finance: the payout to send', r ->> 'finance', pg_temp.fill('BB-ECTEST, iPhone 13 / $300, to send / /staff/payouts?on={y}')) from dg;
select test.eq('Admin: the day across the desks', r ->> 'admin', pg_temp.fill(E'BB-ECTEST, iPhone 13 / Accepted today, $300 / /staff/sales/{s}\nBB-ECTEST, iPhone 13 / Arrived today / /staff/sales/{s}\nLee / Nobody took this lead. Came in January 7, 9:00 am / /staff/leads/{l}')) from dg;
select test.eq('not before its hour, nor two hours after', (r ->> 'early') || (r ->> 'late'), '00') from dg;
select test.eq('once each, and not to who switched it off', (r ->> 'got') || ', ' || (r ->> 'again') || ' ' || (r ->> 'status'), '1 1 1 0, 0 queued') from dg;
select test.eq('the weekly one only on Monday morning, once', (r ->> 'no_weekly_at_night') || (r ->> 'tuesday') || ' ' || (r ->> 'w_got') || ' ' || (r ->> 'w_again'), '00 1 1 0') from dg;
select test.eq('for the week before', r ->> 'w_day', 'January 7 to January 13') from dg;
select test.eq('last week for Sales', r ->> 'w_sales', pg_temp.fill(E'1 new lead / 0 the week before / /staff/leads\n1 offer accepted / 0 the week before / /staff/sales\nLee / No reply since January 7 / /staff/leads/{l}')) from dg;
select test.eq('last week for Intake', r ->> 'w_ivy', pg_temp.fill(E'1 sale arrived / 0 the week before / /staff/intake\nBB-ECTEST, iPhone 13 / On the bench since January 7 / /staff/sales/{s}')) from dg;
select test.eq('no line for money that did not move', coalesce(r ->> 'w_fin', ''), '') from dg;
select test.eq('an Admin can switch it off for everybody', r ->> 'off', '0') from dg;
select test.eq('a long list ends with the rest and its page', r ->> 'many', '3 more leads wait / Open the list / /staff/leads') from dg;
select test.ok('the settings are on the settings page', (select count(*) from app.setting where key in ('digest_enabled', 'digest_evening_on', 'digest_evening_hour', 'digest_weekly_on', 'digest_weekly_hour', 'digest_rows') and grp = 'email') = 6);

delete from app.seller_notice where seller_id = test.id('ec:ann');
delete from app.mail_off where address like 'ec%';
update app.setting s set value = k.value from keep_ec k where k.key = s.key;
