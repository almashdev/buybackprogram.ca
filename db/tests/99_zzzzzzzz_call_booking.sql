-- 0175: a call with Sales: hours, available times over a clock change, one call at a time, the link, the emails, staff, follow-up rules.
select test.suite('call booking');
select test.mk_staff('cb_ada', 'sales'); select test.mk_staff('cb_ben', 'sales'); select test.mk_staff('cb_ivy', 'intake'); select test.mk_staff('cb_root', 'admin');
create function pg_temp.by(p_who text, p_call text, p_name text, p jsonb) returns jsonb language plpgsql as $$ declare v jsonb; begin v := app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p); perform set_config('app.staff_id', '', false), set_config('app.staff_role', '', false); return v; end $$;
create function pg_temp.q(p_who text, p_name text, p jsonb) returns text language sql as $$ select format('select app.door(%L, ''aal2'', ''staff_do'', %L, %L)', test.id('staff:' || p_who), p_name, p) $$;
create function pg_temp.sent(p_code text, p_to text) returns bigint language sql as $$ select count(*) from app.notification_outbox where code = p_code and to_address = p_to $$;
create function pg_temp.me(p_who text) returns text language sql as $$ select email from app.staff where id = test.id('staff:' || p_who) $$;
create function pg_temp.free(p_n integer) returns text language sql as $$ select (app.call_page() -> 'slots') ->> p_n $$;
create function pg_temp.new(p_tag text, p_at text, p_company text default 'Example Fleet') returns text language sql as $$
  select app.call_book_new(jsonb_build_object('name', 'Lee Example', 'company', p_company, 'email', 'cb-' || p_tag || '@people.example', 'phone', '+1555010' || p_tag, 'at', p_at, 'device_count', '40')) ->> 'token' $$;
create function pg_temp.lead(p_token text) returns app.lead language sql as $$ select * from app.lead where token = p_token $$;
create function pg_temp.call(p_token text) returns app.call_booking language sql as $$ select b.* from app.call_booking b join app.lead l on l.id = b.lead_id where l.token = p_token order by b.created_at desc, b.starts_at desc limit 1 $$;
create function pg_temp.act(p jsonb) returns text language sql as $$ select format('select app.call_act(%L)', p) $$;
create function pg_temp.quiet() returns void language sql as $$ select set_config('app.staff_id', '', false), set_config('app.staff_role', '', false) $$;

-- hours
select pg_temp.quiet();
select test.eq('without hours nothing is open', app.call_page() -> 'slots', '[]'::jsonb);
select pg_temp.by('cb_ada', 'staff_do', 'call_hours_add', '{"days":"work","from":"09:00","to":"12:00"}');
select test.eq('Monday to Friday is five rows', (select count(*) from app.call_hours where staff_id = test.id('staff:cb_ada')), 5::bigint);
select test.throws('hours that overlap are refused', pg_temp.q('cb_ada', 'call_hours_add', '{"days":"3","from":"11:00","to":"14:00"}'), 'overlap hours');
select test.throws('the end comes after the start', pg_temp.q('cb_ada', 'call_hours_add', '{"days":"6","from":"12:00","to":"09:00"}'), 'end must be after');
select test.throws('hours hold one call at least', pg_temp.q('cb_ada', 'call_hours_add', '{"days":"6","from":"12:00","to":"12:10"}'), 'shorter than one call');
select test.throws('a time is a time', pg_temp.q('cb_ada', 'call_hours_add', '{"days":"6","from":"noon","to":"13:00"}'), 'Enter the time like');
select test.throws('a day is picked', pg_temp.q('cb_ada', 'call_hours_add', '{"days":"8","from":"12:00","to":"13:00"}'), 'Pick a day');
select test.throws('Sales set only their own hours', pg_temp.q('cb_ada', 'call_hours_add', jsonb_build_object('days', '6', 'from', '12:00', 'to', '13:00', 'staff_id', test.id('staff:cb_ben'))), 'your own hours');
select test.throws('Intake has no calls', pg_temp.q('cb_ivy', 'call_hours_add', '{"days":"6","from":"12:00","to":"13:00"}'), 'Sales and administrators');
select test.throws('an Admin does not give hours to Intake', pg_temp.q('cb_root', 'call_hours_add', jsonb_build_object('days', '6', 'from', '12:00', 'to', '13:00', 'staff_id', test.id('staff:cb_ivy'))), 'active Sales or Admin');
select test.throws('hours of a colleague are not removed', pg_temp.q('cb_ben', 'call_hours_remove', jsonb_build_object('id', (select id from app.call_hours where staff_id = test.id('staff:cb_ada') limit 1))), 'not found');
select pg_temp.quiet();

-- available times, the clocks, days off, notice, days ahead
create function pg_temp.free_at(p_now text, p_day text) returns text language sql as $$
  select string_agg(to_char(starts_at at time zone 'UTC', 'HH24:MI'), ',' order by starts_at) from app.call_free(array[test.id('staff:cb_ada')], null, p_now::timestamptz, 0) where (starts_at at time zone 'America/Toronto')::date = p_day::date $$;
select test.eq('nine to twelve in winter, in steps of one call', pg_temp.free_at('2027-03-11 12:00Z', '2027-03-12'), '14:00,14:20,14:40,15:00,15:20,15:40,16:00,16:20,16:40');
select test.eq('the same hours after the clocks change', pg_temp.free_at('2027-03-11 12:00Z', '2027-03-15'), '13:00,13:20,13:40,14:00,14:20,14:40,15:00,15:20,15:40');
select test.eq('no hours on Sunday, no time', pg_temp.free_at('2027-03-11 12:00Z', '2027-03-14'), null);
insert into app.call_hours (staff_id, weekday, from_min, to_min) values (test.id('staff:cb_ada'), 7, 60, 240);
select test.eq('the hour that does not exist is left out', pg_temp.free_at('2027-03-11 12:00Z', '2027-03-14'), '06:00,06:20,06:40,07:00,07:20,07:40');
select test.eq('the hour that comes twice is offered once', array_length(string_to_array(pg_temp.free_at('2027-11-04 12:00Z', '2027-11-07'), ','), 1), 9);
delete from app.call_hours where staff_id = test.id('staff:cb_ada') and weekday = 7;
select test.throws('staff cannot type an hour that does not exist', $$select app.call_time('2027-03-14T02:30')$$, 'does not exist');
select test.eq('a typed time is Toronto time', app.call_time('2027-07-01 14:30'), '2027-07-01 18:30Z'::timestamptz);
select test.throws('words are not a time', $$select app.call_time('soon')$$, 'Pick a time');
insert into app.call_off (staff_id, from_day, to_day) values (test.id('staff:cb_ada'), '2027-03-15', '2027-03-15'), (null, '2027-03-16', '2027-03-17');
select test.ok('a day off of the person and one of everybody are closed', pg_temp.free_at('2027-03-11 12:00Z', '2027-03-15') is null and pg_temp.free_at('2027-03-11 12:00Z', '2027-03-17') is null and pg_temp.free_at('2027-03-11 12:00Z', '2027-03-18') is not null);
delete from app.call_off where from_day >= '2027-03-15';
select test.eq('the notice is kept', (select min(starts_at) from app.call_free(array[test.id('staff:cb_ada')], null, '2027-03-12 14:05Z', 2)), '2027-03-12 16:20Z'::timestamptz);
select test.ok('not further ahead than the setting', (select max((starts_at at time zone 'America/Toronto')::date) from app.call_free(array[test.id('staff:cb_ada')], null, '2027-03-12 14:05Z', 2)) = '2027-03-26');

-- from here Ada and Ben are open day and night, so the hour of the test does not matter
delete from app.call_hours where true;
insert into app.call_hours (staff_id, weekday, from_min, to_min) select test.id('staff:cb_' || w), d, 0, 1440 from unnest(array['ada', 'ben']) w, generate_series(1, 7) d;

-- a new person books
select test.throws('a phone number is required', format($$select app.call_book_new(%L)$$, jsonb_build_object('name', 'Lee', 'email', 'cb-x@people.example', 'at', pg_temp.free(0))), 'phone number is required');
select test.throws('a time that is not open is refused', format($$select pg_temp.new('1000', %L)$$, now() + interval '90 minutes'), 'just taken');
select test.eq('and then no lead is kept', (select count(*) from app.lead where email = 'cb-1000@people.example'), 0::bigint);
create temp table t (k text primary key, token text, at text);
insert into t select 'one', pg_temp.new('1001', s), s from (select pg_temp.free(200) s) x;
select test.ok('a business lead with its call', (select l.kind = 'bulk' and l.form = 'book_call' and l.company = 'Example Fleet' and l.status = 'contacted' and l.first_reply_at is not null and l.owner_id = (pg_temp.call(l.token)).staff_id and l.next_step like 'Call on %' from t, pg_temp.lead(t.token) l where k = 'one'));
select test.eq('one email: booked, not also received', pg_temp.sent('call_booked', 'cb-1001@people.example') || '/' || pg_temp.sent('bulk_enquiry_received', 'cb-1001@people.example'), '1/0');
select test.eq('its person gets one alert and one email', (select (select count(*) from app.alert where code = 'staff_call_booked' and url = '/staff/leads/' || b.lead_id) || '/' || (select count(*) from app.notification_outbox where code = 'staff_call_booked' and vars ->> 'call_id' = b.id::text) from t, pg_temp.call(t.token) b where k = 'one'), '1/1');
select test.eq('nobody hears that a lead waits', (select count(*) from app.alert a, t where a.code = 'staff_bulk_enquiry_new' and a.url = '/staff/leads/' || (pg_temp.lead(t.token)).id), 0::bigint);
insert into t select 'two', pg_temp.new('1002', at), at from t where k = 'one';
select test.ok('the same time goes to the other person', (select (pg_temp.call(a.token)).staff_id <> (pg_temp.call(b.token)).staff_id from t a, t b where a.k = 'one' and b.k = 'two'));
select test.throws('and then it is full', format($$select pg_temp.new('1003', %L)$$, (select at from t where k = 'one')), 'just taken');
select test.throws('the database holds it, whoever writes', format($$insert into app.call_booking (lead_id, staff_id, starts_at, ends_at, booked_by) select lead_id, staff_id, starts_at + interval '5 minutes', ends_at + interval '5 minutes', 'staff' from app.call_booking where id = %L$$, (select (pg_temp.call(token)).id from t where k = 'one')), 'call_booking_one_at_a_time');
select test.throws('one call per person', format($$select pg_temp.new('1001', %L)$$, pg_temp.free(150)), 'already have a call booked');
select test.throws('also with the same phone and another address', format($$select app.call_book_new(%L)$$, jsonb_build_object('name', 'Lee', 'email', 'cb-other@people.example', 'phone', '(555) 010-1001', 'at', pg_temp.free(150))), 'already have a call booked');

-- the link: see, move, cancel, book again
select test.ok('the page shows the call and the end of the phone number only', (select p -> 'call' ->> 'when' = app.call_when(at::timestamptz) and p ->> 'phone_end' = '1001' and p::text not like '%5550101001%' and p::text not like '%people.example%' from t, app.call_page(t.token) p where k = 'one'));
select test.ok('a wrong link shows nothing', app.call_page(repeat('a', 64)) is null and app.call_page('short') is null);
select app.call_act(jsonb_build_object('do', 'move', 'token', token, 'at', pg_temp.free(210))) from t where k = 'one';
select test.ok('moved: the same person, a new time, told once each', (select b.starts_at > t.at::timestamptz and b.seq = 1 and pg_temp.sent('call_moved', 'cb-1001@people.example') = 1 and exists (select 1 from app.alert where staff_id = b.staff_id and code = 'staff_call_changed') from t, pg_temp.call(t.token) b where k = 'one'));
select test.throws('not to a time that is taken', (select pg_temp.act(jsonb_build_object('do', 'move', 'token', token, 'at', now() + interval '10 minutes')) from t where k = 'two'), 'just taken');
select app.call_act(jsonb_build_object('do', 'cancel', 'token', token, 'reason', 'Not now')) from t where k = 'one';
select test.ok('cancelled: the time is available again, the lead comes back as a To do', (select b.status = 'cancelled' and b.closed_by = 'lead' and pg_temp.sent('call_cancelled', 'cb-1001@people.example') = 1 and exists (select 1 from app.todo where source = 'lead_again:' || b.lead_id and done_at is null and title like 'They cancelled their call%')
  and exists (select 1 from app.call_free(array[b.staff_id]) f where f.starts_at = b.starts_at) from t, pg_temp.call(t.token) b where k = 'one'));
select test.throws('there is nothing left to cancel', (select pg_temp.act(jsonb_build_object('do', 'cancel', 'token', token)) from t where k = 'one'), 'no call to change');
select app.call_act(jsonb_build_object('do', 'book', 'token', token, 'at', (app.call_page(token) -> 'slots') ->> 220)) from t where k = 'one';
select test.ok('they book again by the same link, with the same person, and the To do closes', (select b.status = 'booked' and b.staff_id = l.owner_id and not exists (select 1 from app.todo where source = 'lead_again:' || l.id and done_at is null) from t, pg_temp.call(t.token) b, pg_temp.lead(t.token) l where k = 'one'));
select test.throws('one at a time by the link as well', (select pg_temp.act(jsonb_build_object('do', 'book', 'token', token, 'at', (app.call_page(token) -> 'slots') ->> 100)) from t where k = 'one'), 'already a call');
update app.setting set value = 'false' where key = 'call_booking_on';
select test.ok('switched off: nothing open for a new person, a booked call can still move', app.call_page() -> 'slots' = '[]'::jsonb and (select jsonb_array_length(app.call_page(token) -> 'slots') > 0 from t where k = 'one'));
select test.throws('switched off: no new call', $$select pg_temp.new('1009', '2030-01-01T10:00')$$, 'cannot be booked online');
update app.setting set value = 'true' where key = 'call_booking_on';

-- the emails: before the call, never after
create function pg_temp.at_in(p_k text, p interval, p_timed interval) returns void language sql as $$ update app.call_booking set starts_at = now() + p, ends_at = now() + p + interval '20 minutes', timed_at = now() - p_timed where id = (select (pg_temp.call(token)).id from t where k = p_k) $$;
select pg_temp.at_in('one', interval '23 hours', interval '3 days'); select app.calls_tick(); select app.calls_tick();
select test.eq('the day before, once', pg_temp.sent('call_soon', 'cb-1001@people.example'), 1::bigint);
select pg_temp.at_in('one', interval '50 minutes', interval '3 days'); select app.calls_tick(); select app.calls_tick();
select test.eq('and an hour before, once', pg_temp.sent('call_soon', 'cb-1001@people.example'), 2::bigint);
select pg_temp.at_in('two', interval '50 minutes', interval '10 minutes'); select app.calls_tick();
select test.eq('not when it was booked a moment ago', pg_temp.sent('call_soon', 'cb-1002@people.example'), 0::bigint);
select pg_temp.at_in('two', interval '8 minutes', interval '10 minutes'); select app.calls_tick(); select app.calls_tick();
select test.eq('the person of the call is told ten minutes before, once', (select count(*) from app.alert a, t where a.code = 'staff_call_soon' and t.k = 'two' and a.url = '/staff/leads/' || (pg_temp.lead(t.token)).id), 1::bigint);
select pg_temp.at_in('one', interval '-1 minute', interval '3 days'); select app.outbox_drop_late();
select test.eq('after the start no email about the call goes', (select count(*) from app.notification_outbox where vars ->> 'call_id' = (select (pg_temp.call(token)).id::text from t where k = 'one') and code like 'call\_%' and status = 'queued'), 0::bigint);
select test.eq('the one still to come keeps its email', (select count(*) from app.notification_outbox where to_address = 'cb-1002@people.example' and code = 'call_booked' and status = 'queued'), 1::bigint);
update app.call_booking set seq = 4 where id = (select (pg_temp.call(token)).id from t where k = 'two'); select app.outbox_drop_late();
select test.eq('an email with an old time does not go', (select count(*) from app.notification_outbox where to_address = 'cb-1002@people.example' and status = 'queued'), 0::bigint);
select test.throws('a call that started is not moved by the link', (select pg_temp.act(jsonb_build_object('do', 'move', 'token', token, 'at', pg_temp.free(3))) from t where k = 'one'), 'already started');
insert into t select 'inv', pg_temp.new('1004', s), s from (select pg_temp.free(230) s) x;
update app.notification_outbox set rendered_at = now(), subject = 's', html = 'h', body_text = 'b' where code = 'call_booked' and to_address = 'cb-1004@people.example';
select test.ok('the invite travels with the email', (select r -> 'call' ->> 'seq' = '0' and (r -> 'call' ->> 'starts')::timestamptz = t.at::timestamptz and r -> 'call' ->> 'cancel' = 'false' from t, jsonb_array_elements(app.outbox_due(100) -> 'rows') r where t.k = 'inv' and r ->> 'to' = 'cb-1004@people.example'));

-- a result for every call
update app.call_booking set starts_at = now() - interval '2 hours', ends_at = now() - interval '100 minutes' where id = (select (pg_temp.call(token)).id from t where k = 'one');
select app.calls_tick(); select app.calls_tick();
select test.eq('a call with no result is a To do of its person, once', (select count(*) from app.todo d, t, pg_temp.call(t.token) b where t.k = 'one' and d.source = 'call_result:' || b.id and d.assignee = b.staff_id and d.done_at is null), 1::bigint);
select test.ok('Today shows it, to its person and to an Admin', (select jsonb_path_exists(pg_temp.by('cb_root', 'staff_read', 'today', '{}'), '$.calls[*] ? (@.over == true)')));
select pg_temp.by('cb_root', 'staff_do', 'lead_outcome', jsonb_build_object('id', (pg_temp.lead(token)).id, 'result', 'reached')) from t where k = 'one';
select test.ok('the result on the lead closes the call and its To do', (select b.status = 'done' and not exists (select 1 from app.todo where source = 'call_result:' || b.id and done_at is null) from t, pg_temp.call(t.token) b where k = 'one'));
select pg_temp.at_in('two', interval '-40 minutes', interval '1 day');
select pg_temp.by('cb_root', 'staff_do', 'call_outcome', jsonb_build_object('id', (pg_temp.call(token)).id, 'result', 'no_answer')) from t where k = 'two';
select test.ok('no answer: the lead is called again in two hours', (select b.status = 'no_answer' and l.follow_up_at between now() + interval '110 minutes' and now() + interval '130 minutes' from t, pg_temp.call(t.token) b, pg_temp.lead(t.token) l where k = 'two'));
select test.throws('no result before the call', pg_temp.q('cb_root', 'call_outcome', (select jsonb_build_object('id', (pg_temp.call(token)).id, 'result', 'reached') from t where k = 'inv')), 'still to come');
select pg_temp.quiet();

-- staff book, move, cancel, send the link
create function pg_temp.mk(p_tag text, p_owner text default null, p_email boolean default true) returns uuid language sql as $$
  insert into app.lead (id, name, email, phone, kind, form, owner_id, status, claimed_at) values (test.id('cb:' || p_tag), 'Kim ' || p_tag, case when p_email then 'cb-' || p_tag || '@people.example' end, '+15550102' || lpad((ascii(p_tag) % 100)::text || length(p_tag), 3, '0'), 'bulk', 'bulk', test.id('staff:' || p_owner), 'new', now()) returning id $$;
select pg_temp.mk('phone', 'cb_ada', false), pg_temp.mk('ben', 'cb_ben'), pg_temp.mk('zfree'), pg_temp.mk('mail', 'cb_ada');
select pg_temp.quiet();
select test.throws('not in the past', pg_temp.q('cb_ada', 'call_book', jsonb_build_object('id', test.id('cb:phone'), 'at', '2020-01-01T10:00')), 'time is over');
select test.throws('a lead of a colleague is out of reach', pg_temp.q('cb_ada', 'call_book', jsonb_build_object('id', test.id('cb:ben'), 'at', '2020-01-01T10:00')), 'not found');
select pg_temp.quiet();
delete from app.call_hours where staff_id = test.id('staff:cb_ada');
create function pg_temp.local(p interval) returns text language sql as $$ select to_char(now() at time zone 'America/Toronto' + p, 'YYYY-MM-DD"T"HH24:MI') $$;
select test.ok('by phone: any time, also without hours, and no email address says no invite', pg_temp.by('cb_ada', 'staff_do', 'call_book', jsonb_build_object('id', test.id('cb:phone'), 'at', pg_temp.local('30 days'))) ->> 'message' like '%no invite goes out.');
select test.eq('their own booking gives no alert to themselves', (select count(*) from app.alert where staff_id = test.id('staff:cb_ada') and url = '/staff/leads/' || test.id('cb:phone')), 0::bigint);
select test.throws('a second call at that time is refused for staff too', pg_temp.q('cb_ada', 'call_book', jsonb_build_object('id', test.id('cb:mail'), 'at', pg_temp.local('30 days 10 minutes'))), 'just taken');
select pg_temp.by('cb_ada', 'staff_do', 'call_book', jsonb_build_object('id', test.id('cb:zfree'), 'at', pg_temp.local('31 days')));
select test.eq('a lead nobody holds becomes theirs', (select owner_id from app.lead where id = test.id('cb:zfree')), test.id('staff:cb_ada'));
select test.throws('no link without available times', pg_temp.q('cb_root', 'call_link_send', jsonb_build_object('id', test.id('cb:mail'))), 'no available time to pick');
insert into app.call_hours (staff_id, weekday, from_min, to_min) select test.id('staff:cb_ada'), d, 0, 1440 from generate_series(1, 7) d;
select test.throws('a lead with a phone number is called first', pg_temp.q('cb_ada', 'call_link_send', jsonb_build_object('id', test.id('cb:mail'))), 'Call this seller first');
select pg_temp.by('cb_ada', 'staff_do', 'lead_outcome', jsonb_build_object('id', test.id('cb:mail'), 'result', 'no_answer'));
select pg_temp.by('cb_ada', 'staff_do', 'call_link_send', jsonb_build_object('id', test.id('cb:mail')));
select test.ok('the link goes out, and the lead comes back when they do not book', pg_temp.sent('call_link', 'cb-mail@people.example') = 1 and (select follow_up_at > now() + interval '1 day' from app.lead where id = test.id('cb:mail')));
select test.throws('not twice in ten minutes', pg_temp.q('cb_ada', 'call_link_send', jsonb_build_object('id', test.id('cb:mail'))), 'a few minutes ago');
select pg_temp.quiet();
select test.ok('a colleague sees none of it, an Admin all', not jsonb_path_exists(pg_temp.by('cb_ben', 'staff_read', 'calls_list', '{}'), ('$.next[*] ? (@.lead_id == "' || test.id('cb:phone') || '")')::jsonpath) and jsonb_path_exists(pg_temp.by('cb_root', 'staff_read', 'calls_list', '{}'), ('$.next[*] ? (@.lead_id == "' || test.id('cb:phone') || '")')::jsonpath));
select test.throws('nor can they cancel it', pg_temp.q('cb_ben', 'call_cancel', (select jsonb_build_object('id', id) from app.call_booking where lead_id = test.id('cb:phone'))), 'not found');
select test.ok('the page of the lead has the call and the available times', (select (g -> 'calls' -> 'next' ->> 'mine')::boolean and jsonb_array_length(g -> 'calls' -> 'slots') > 10 from pg_temp.by('cb_ada', 'staff_read', 'lead_get', jsonb_build_object('id', test.id('cb:phone'))) g));
select pg_temp.by('cb_ada', 'staff_do', 'call_move', jsonb_build_object('id', (select id from app.call_booking where lead_id = test.id('cb:phone')), 'at', pg_temp.local('32 days')));
select test.ok('staff move it', (select starts_at > now() + interval '31 days' and seq = 1 from app.call_booking where lead_id = test.id('cb:phone')));
select test.ok('a day off says how many calls it meets', pg_temp.by('cb_ada', 'staff_do', 'call_off_add', jsonb_build_object('from_day', (now() at time zone 'America/Toronto' + interval '32 days')::date)) ->> 'message' like 'One call%');
select test.throws('only an Admin closes a day for everybody', pg_temp.q('cb_ada', 'call_off_add', jsonb_build_object('staff_id', 'all', 'from_day', current_date + 9)), 'Only an Admin');
select pg_temp.quiet();

-- the call goes with the lead
select pg_temp.by('cb_root', 'admin_do', 'lead_assign', jsonb_build_object('id', test.id('cb:zfree'), 'staff_id', test.id('staff:cb_ben')));
select test.ok('a new holder gets the call and hears it', (select staff_id from app.call_booking where lead_id = test.id('cb:zfree')) = test.id('staff:cb_ben') and exists (select 1 from app.alert where staff_id = test.id('staff:cb_ben') and title like 'A call is yours now%'));
insert into app.call_booking (lead_id, staff_id, starts_at, ends_at, booked_by) select test.id('cb:ben'), test.id('staff:cb_ben'), starts_at, ends_at, 'staff' from app.call_booking where lead_id = test.id('cb:phone');
select test.throws('not when they are in another call then', format($$update app.lead set owner_id = %L where id = %L$$, test.id('staff:cb_ben'), test.id('cb:phone')), 'already has a call at that time');
select test.throws('a lead with a call is not put back in the pool', pg_temp.q('cb_ben', 'lead_release', jsonb_build_object('id', test.id('cb:ben'))), 'A call is booked with this lead');
select pg_temp.quiet();
select test.throws('two leads that both have a call are not merged', format($$select app.lead_merge(%L)$$, jsonb_build_object('keep', test.id('cb:phone'), 'drop', test.id('cb:ben'))), 'Both leads have a call');
select set_config('app.staff_id', test.id('staff:cb_root')::text, false), set_config('app.staff_role', 'admin', false);
select test.throws('a merge never makes two calls at one time', format($$select app.lead_merge(%L)$$, jsonb_build_object('keep', test.id('cb:mail'), 'drop', test.id('cb:ben'))), 'already has a call at that time');
update app.call_booking set starts_at = starts_at + interval '1 day', ends_at = ends_at + interval '1 day' where lead_id = test.id('cb:ben');
select app.lead_merge(jsonb_build_object('keep', test.id('cb:mail'), 'drop', test.id('cb:ben')));
select pg_temp.quiet();
select test.ok('a merge keeps the call, its link and no cancel email', (select b.status = 'booked' and b.staff_id = test.id('staff:cb_ada') from app.call_booking b where b.lead_id = test.id('cb:mail') and b.status = 'booked') and pg_temp.sent('call_cancelled', 'cb-ben@people.example') = 0 and app.call_page((select token from app.lead where id = test.id('cb:ben'))) -> 'call' is not null);
update app.staff set suspended_at = now() where id = test.id('staff:cb_ben');
update app.call_booking set starts_at = (app.call_page() -> 'slots' ->> 60)::timestamptz, ends_at = (app.call_page() -> 'slots' ->> 60)::timestamptz + interval '20 minutes' where lead_id = test.id('cb:zfree');
select app.calls_tick();
select test.eq('a person leaves: the lead and its call go to somebody who is available', (select b.staff_id = l.owner_id and b.staff_id <> test.id('staff:cb_ben') and b.status = 'booked' from app.call_booking b join app.lead l on l.id = b.lead_id where l.id = test.id('cb:zfree')), true);
update app.staff set suspended_at = now() where id = test.id('staff:cb_ada'); select app.calls_tick(); select app.calls_tick();
select test.eq('nobody is available: one To do for an Admin', (select count(*) from app.todo t join app.call_booking b on t.source = 'call_nobody:' || b.id where b.lead_id = test.id('cb:zfree') and t.role = 'admin' and t.done_at is null), 1::bigint);
update app.staff set suspended_at = null where id in (test.id('staff:cb_ada'), test.id('staff:cb_ben')); select app.calls_tick();
select test.eq('which closes when the person is back', (select count(*) from app.todo where source like 'call_nobody:%' and done_at is null), 0::bigint);
update app.lead set status = 'lost', outcome_reason = 'x' where id = test.id('cb:zfree');
select test.ok('a lost lead takes its call off the calendar and tells the person', (select status from app.call_booking where lead_id = test.id('cb:zfree')) = 'cancelled' and pg_temp.sent('call_cancelled', 'cb-zfree@people.example') = 1);

-- no rule writes to a person with a call coming
select test.ok('waiting: by address or by phone', app.call_waits('CB-1004@people.example') and app.call_waits(null, '555 010 1004') and not app.call_waits('cb-1001@people.example') and not app.call_waits(null, null) and not app.call_waits('', ''));
select test.ok('the agents leave them alone', (select not app._agent_follow_ok(l) from t, pg_temp.lead(t.token) l where k = 'inv'));
insert into app.quote (id, model_id, storage, condition, quantity, unit_price_cents, price_set_on, valid_until, contact_email, created_at)
  select test.id('cb:q' || e), q.model_id, q.storage, q.condition, 1, 10000, current_date, now() + interval '5 days', 'cb-' || e || '@people.example', now() - interval '2 hours' from (select m.id as model_id, '128 GB' as storage, (select id from app.condition_grade limit 1) as condition from app.device_model m limit 1) q, unnest(array['1004', '1001']) e;
select app.leads_tick();
select test.eq('the "continue your request" email waits for the call', pg_temp.sent('sell_continue_request', 'cb-1004@people.example') || '/' || pg_temp.sent('sell_continue_request', 'cb-1001@people.example'), '0/1');
select test.ok('the claim of a booked lead does not lapse and no unanswered To do comes', (select l.owner_id is not null and not exists (select 1 from app.todo where source = 'lead_unanswered:' || l.id) from t, pg_temp.lead(t.token) l where k = 'inv'));
