-- 0148: email nobody selling writes, a chat that waits, nights, what a job did, a write that keeps failing, only a person writes.
select test.suite('answered');
select test.mk_staff('an_ada', 'sales');
create function pg_temp.set(p_key text, p_value text) returns void language sql as $$ update app.setting set value = p_value::jsonb where key = p_key $$;

-- 1. email
create function pg_temp.mail(p_id text, p_from text, p_more jsonb default '{}') returns jsonb language sql as $$
  select app.inbound_email_take(jsonb_build_object('from', p_from, 'to', 'hello@example.test', 'subject', 'Hello', 'text', 'Words of the email.', 'message_id', p_id) || p_more) $$;
create function pg_temp.leads(p_from text) returns bigint language sql as $$ select count(*) from app.lead where email = p_from $$;
select test.eq('a sales pitch is set aside', pg_temp.mail('an-1', 'pitch@people.example', '{"why":"pitch"}') ->> 'matched', 'set_aside');
select test.eq('and is no lead', pg_temp.leads('pitch@people.example'), 0::bigint);
select test.eq('and gets no answer', (select count(*) from app.notification_outbox where to_address = 'pitch@people.example'), 0::bigint);
select test.eq('an automatic email is set aside', pg_temp.mail('an-2', 'robot@people.example', '{"auto":true}') ->> 'why', 'automatic');
select pg_temp.mail('an-3', 'codes@people.example', '{"why":"code","subject":"482913 is your code","text":"Your code is 482913"}');
select test.eq('the words of a code are not kept', (select count(*) from app.inbound_email where message_id = 'an-3' and concat(subject, body) ~ '482913'), 0::bigint);
select test.eq('anything unclear is a lead', pg_temp.mail('an-4', 'maybe@people.example') ->> 'matched', 'new_lead');
select test.eq('a person with an open lead is heard whatever the words say', pg_temp.mail('an-5', 'maybe@people.example', '{"why":"pitch"}') ->> 'matched', 'lead');
update app.lead set status = 'spam' where email = 'maybe@people.example';
select test.eq('an address marked spam makes no new lead', pg_temp.mail('an-6', 'maybe@people.example') ->> 'why', 'spam');
select test.eq('Sales see what was set aside', jsonb_array_length(app.door(test.id('staff:an_ada'), 'aal2', 'staff_read', 'emails_set_aside', '{}')) >= 4, true);
select app.door(test.id('staff:an_ada'), 'aal2', 'staff_do', 'email_to_lead', jsonb_build_object('id', (select id from app.inbound_email where message_id = 'an-1')));
select test.eq('This is a customer: the lead is made', pg_temp.leads('pitch@people.example'), 1::bigint);
select test.eq('and the person gets the usual answer', (select count(*) from app.notification_outbox where to_address = 'pitch@people.example' and code = 'contact_received'), 1::bigint);
select test.throws('a second press is refused', format('select app.email_to_lead(%L)', jsonb_build_object('id', (select id from app.inbound_email where message_id = 'an-1'))));
select test.throws('a code is never a lead', format('select app.email_to_lead(%L)', jsonb_build_object('id', (select id from app.inbound_email where message_id = 'an-3'))));
select test.eq('one address makes one lead', (select count(*) from app.inbound_email where from_address = 'pitch@people.example'), 1::bigint);

-- 2. a chat that waits. Noon and 3 am of one day in Toronto.
update app.chat set status = 'closed', closed_at = now() where status = 'waiting';
insert into app.chat (id, token, status, email, waiting_since, created_at, last_at) values
  (test.id('an:chat'), repeat('a1', 32), 'waiting', 'chatty@people.example', '2026-03-02 11:20-05', '2026-03-02 11:20-05', '2026-03-02 11:20-05'),
  (test.id('an:gone'), repeat('b2', 32), 'waiting', null, '2026-03-02 11:20-05', '2026-03-02 11:20-05', '2026-03-02 11:20-05');
insert into app.chat_message (chat_id, sender, body) values (test.id('an:chat'), 'visitor', 'Do you buy a cracked phone?'), (test.id('an:gone'), 'visitor', 'Hello?');
create function pg_temp.told(p_tag text) returns bigint language sql as $$ select count(*) from app.chat_message where chat_id = test.id('an:' || p_tag) and source = 'rule' and body like 'Sorry for the wait%' $$;
create function pg_temp.rung() returns bigint language sql as $$ select count(*) from app.notification_outbox where code = 'staff_chat_waiting' and vars ->> 'chat_id' = test.id('an:chat')::text $$;
create function pg_temp.alerts() returns bigint language sql as $$ select count(*) from app.alert where staff_id = test.id('staff:an_ada') and url = '/staff/inbox?c=chat:' || test.id('an:chat') $$;
select app.chats_waiting_tick('2026-03-02 11:30-05');
select test.eq('ten minutes: nothing yet', pg_temp.told('chat') + pg_temp.alerts(), 0::bigint);
select app.chats_waiting_tick('2026-03-02 11:55-05');
select test.eq('after half an hour the chat says we still have the question', pg_temp.told('chat'), 1::bigint);
select test.eq('by email too', (select count(*) from app.notification_outbox where to_address = 'chatty@people.example' and code = 'chat_still_waiting'), 1::bigint);
select test.eq('a visitor with no address is asked for it', (select count(*) from app.chat_message where chat_id = test.id('an:gone') and body like '%Leave your email address%'), 1::bigint);
select app.chats_waiting_tick('2026-03-02 12:30-05');
select test.eq('after an hour Sales are told again', pg_temp.alerts(), 1::bigint);
select app.chats_waiting_tick('2026-03-02 12:45-05');
select test.eq('not every time', pg_temp.alerts(), 1::bigint);
select app.chats_waiting_tick('2026-03-02 13:40-05');
select test.eq('and an hour later again', pg_temp.alerts(), 2::bigint);
select app.chats_waiting_tick('2026-03-03 03:00-05');
select test.eq('not in the night', pg_temp.alerts(), 2::bigint);
select test.eq('the visitor is told once', pg_temp.told('chat'), 1::bigint);
select app.chats_waiting_tick('2026-03-05 12:00-05');
select test.eq('three days with no address: the chat closes', (select status from app.chat where id = test.id('an:gone')), 'closed');
select test.eq('with an address it stays open for a person', (select status from app.chat where id = test.id('an:chat')), 'waiting');
select app.chat_close_one(test.id('an:chat'));

-- 3. nights (Toronto)
select pg_temp.set('text_quiet_from_hour', '22'), pg_temp.set('text_quiet_until_hour', '8');
select test.eq('noon: now', app.not_at_night('2026-03-02 12:00-05'), '2026-03-02 12:00-05'::timestamptz);
select test.eq('11 pm: the next morning', app.not_at_night('2026-03-02 23:00-05'), '2026-03-03 08:00-05'::timestamptz);
select test.eq('3 am: this morning', app.not_at_night('2026-03-02 03:00-05'), '2026-03-02 08:00-05'::timestamptz);
select test.eq('the night the clocks change: still 8 am', app.not_at_night('2026-03-07 23:00-05'), '2026-03-08 08:00-04'::timestamptz);
select pg_temp.set('text_quiet_from_hour', '0'), pg_temp.set('text_quiet_until_hour', '7');
select test.eq('midnight to 7: 2 am waits', app.not_at_night('2026-03-02 02:00-05'), '2026-03-02 07:00-05'::timestamptz);
select test.eq('midnight to 7: 11 pm goes', app.not_at_night('2026-03-02 23:00-05'), '2026-03-02 23:00-05'::timestamptz);
insert into app.text_outbox (id, to_phone, body, staff_name, created_at, send_after) values
  (test.id('an:held'), '+15550170001', 'held', 'Ada', now() - interval '5 hours', now() + interval '3 hours'),
  (test.id('an:morning'), '+15550170002', 'morning', 'Ada', now() - interval '9 hours', now() - interval '1 minute');
create function pg_temp.due() returns text language sql as $$ select string_agg(x ->> 'body', ',') from jsonb_array_elements(app.texts_due(50)) x where x ->> 'body' in ('held', 'morning') $$;
select test.eq('a held text waits, the one of the morning goes', pg_temp.due(), 'morning');
select test.eq('and neither was dropped as late', (select count(*) from app.text_outbox where id in (test.id('an:held'), test.id('an:morning')) and status = 'queued'), 2::bigint);
delete from app.text_outbox where id in (test.id('an:held'), test.id('an:morning'));
-- every hour is quiet but one that is not now: a real notice is held, a staff alert is not
do $$ declare h integer := extract(hour from now() at time zone 'America/Toronto')::integer; begin
  perform pg_temp.set('text_quiet_from_hour', h::text), pg_temp.set('text_quiet_until_hour', ((h + 2) % 24)::text);
end $$;
insert into app.seller (id, email, name, phone, address, payout_method, payout_detail) values (test.id('an:sam'), 'sam@people.example', 'Sam Tester', '+15550170003', '{"line1":"1 Test St","city":"Toronto","province":"ON","postal":"M5V 1A1"}', 'etransfer', 'pay@people.example');
insert into app.push_device (seller_id, token, platform) values (test.id('an:sam'), repeat('s', 40), 'ios');
insert into app.push_device (staff_id, token, platform) values (test.id('staff:an_ada'), repeat('t', 40), 'ios');
select app.notify('payout_failed', 'sam@people.example', '{"amount":"$100","device_name":"iPhone 13"}', 'an:night');
select test.eq('an urgent text of the night waits', (select send_after > now() from app.text_outbox where to_phone = '+15550170003'), true);
select test.eq('its phone alert waits', (select bool_and(o.send_after > now()) from app.push_outbox o join app.push_device d on d.id = o.device_id where d.seller_id = test.id('an:sam')), true);
select test.eq('its email goes at once', (select send_after <= now() from app.notification_outbox where dedupe_key = 'an:night'), true);
select app.push_notify(null, test.id('staff:an_ada'), 'alerts', 'Now', 'Now', '/staff');
select test.eq('a staff alert goes at once', (select bool_and(o.send_after <= now()) from app.push_outbox o join app.push_device d on d.id = o.device_id where d.staff_id = test.id('staff:an_ada') and o.payload ->> 'title' = 'Now'), true);
select pg_temp.set('text_quiet_from_hour', '0'), pg_temp.set('text_quiet_until_hour', '0');

-- 4. what a job did
select app.job_report('[{"name":"an_job","ok":true,"ms":5,"done":3}]');
select app.job_report('[{"name":"an_job","ok":true,"ms":5,"done":0,"note":"Not set up","idle":true}]');
select test.eq('the last run did nothing and says why', (select concat_ws('|', done, note, idle) from app.job_run where name = 'an_job'), '0|Not set up|t');
select test.eq('when it last did something stays', (select last_work_at is not null from app.job_run where name = 'an_job'), true);
delete from app.job_run where name = 'an_job';

-- 5. a write that keeps failing
select app.ai_tried('an:item', false), app.ai_tried('an:item', false);
select test.eq('two failures: tried again', app.ai_resting('an:item'), false);
select test.eq('the third: it rests', app.ai_tried('an:item', false), true);
update app.ai_failure set last_at = now() - interval '31 days' where item = 'an:item';
select test.eq('30 days later it is tried again', app.ai_resting('an:item'), false);
select test.eq('and counts from one', app.ai_tried('an:item', false), false);
select app.ai_tried('an:item', true);
select test.eq('a good one clears it', (select count(*) from app.ai_failure where item = 'an:item'), 0::bigint);

-- 6 and 7. only a person writes; what the seller saved
insert into app.sale (id, code, title, status, seller_id, contact, offer_cents, expires_at, token) select test.id('an:sale'), 'BB-AN0147', 'iPhone 13', 'offered', test.id('an:sam'), '{"email":"sam@people.example"}', 10000, now() + interval '3 days', repeat('c3', 32);
select test.eq('the signed-in seller gets the saved address', app.seller_sale(test.id('an:sam'), test.id('an:sale')) #>> '{saved,address,line1}', '1 Test St');
select test.eq('the private link does not', app.sale_public(repeat('c3', 32)) ? 'saved', false);
select app.door(test.id('staff:an_ada'), 'aal2', 'staff_do', 'seller_person_only', jsonb_build_object('id', test.id('an:sale'), 'on', true));
delete from app.text_outbox where to_phone = '+15550170003';
select test.eq('a reminder does not go', app.notify('offer_reminder', 'sam@people.example', jsonb_build_object('sale_id', test.id('an:sale'), 'offer_price', '$400.00', 'device_name', 'iPhone 13', 'offer_valid_until', 'January 20, 2027'), 'an:rem') is null, true);
select test.eq('the notice of a step does, by email', app.notify('payout_failed', 'sam@people.example', '{"amount":"$100","device_name":"iPhone 13"}', 'an:step') is not null, true);
select test.eq('with no text', (select count(*) from app.text_outbox where to_phone = '+15550170003'), 0::bigint);
insert into app.email_suppression (address, reason) values ('sam@people.example', 'bounce');
select test.throws('an email to an address that sends mail back is not saved as sent', format('select app.sale_message_send(%L)', jsonb_build_object('id', test.id('an:sale'), 'body', 'Hello Sam')));
delete from app.email_suppression where address = 'sam@people.example';
select set_config('app.staff_id', test.id('staff:an_ada')::text, false);
select test.eq('what a colleague sends by hand goes', app.notify('offer_reminder', 'sam@people.example', jsonb_build_object('sale_id', test.id('an:sale'), 'offer_price', '$400.00', 'device_name', 'iPhone 13', 'offer_valid_until', 'January 20, 2027'), 'an:hand') is not null, true);
select set_config('app.staff_id', '', false);
update app.sale set status = 'declined' where id = test.id('an:sale');
select test.eq('someone we know is heard whatever the words say', pg_temp.mail('an-7', 'sam@people.example', '{"why":"bank"}') ->> 'matched', 'new_lead');
select test.eq('an automatic reply of theirs is not', pg_temp.mail('an-8', 'sam@people.example', '{"why":"automatic"}') ->> 'why', 'automatic');
select test.eq('two emails with no message id are two', (pg_temp.mail('', 'x1@people.example') ->> 'matched') || (pg_temp.mail('', 'x2@people.example') ->> 'matched'), 'new_leadnew_lead');
select test.eq('the staff page of the sale shows the switch', app.door(test.id('staff:an_ada'), 'aal2', 'staff_read', 'sale_get', jsonb_build_object('id', test.id('an:sale'))) ->> 'person_only', 'true');
-- 9. two runs at once never take the same email
select app.notify('payout_failed', 'once@people.example', '{"amount":"$100","device_name":"iPhone 13","sale_code":"BB-AN0148"}', 'an:once');
update app.notification_outbox set rendered_at = now(), subject = 's', html = 'h', body_text = 't', send_after = now() - interval '900 days' where to_address = 'once@people.example';
create function pg_temp.takes() returns bigint language sql as $$ select count(*) from jsonb_array_elements(app.outbox_due(100) -> 'rows') r where r ->> 'to' = 'once@people.example' $$;
select test.eq('the first run takes it', pg_temp.takes(), 1::bigint);
select test.eq('the second does not', pg_temp.takes(), 0::bigint);
select app.outbox_result(jsonb_build_array(jsonb_build_object('id', (select id from app.notification_outbox where to_address = 'once@people.example'), 'status', 'held')));
select test.eq('one that was held is free again', pg_temp.takes(), 1::bigint);
update app.notification_outbox set claimed_at = now() - interval '6 minutes' where to_address = 'once@people.example';
select test.eq('and one whose run died', pg_temp.takes(), 1::bigint);
-- nothing of these made-up people is left to send (the browser checks run on this database after the suite)
update app.notification_outbox set status = 'suppressed' where status = 'queued' and to_address like '%@people.example';
