-- 0181: a new lead goes round Sales in turns, nobody takes or answers the lead of a colleague, and one message to everybody who waits.
select test.suite('lead waves');
select test.mk_staff('lw_ada', 'sales'); select test.mk_staff('lw_ben', 'sales'); select test.mk_staff('lw_cy', 'sales'); select test.mk_staff('lw_ivy', 'intake'); select test.mk_staff('lw_root', 'admin');
-- only these three take turns here; the test before this one left others
create temp table lw_off as select id from app.staff where role = 'sales' and active and id not in (test.id('staff:lw_ada'), test.id('staff:lw_ben'), test.id('staff:lw_cy')) and not app.staff_is_agent(id);
update app.staff set active = false where id in (select id from lw_off);
create function pg_temp.q(p_who text, p_name text, p jsonb) returns text language sql as $$ select format('select app.door(%L, ''aal2'', ''staff_do'', %L, %L)', test.id('staff:' || p_who), p_name, p) $$;
create function pg_temp.by(p_who text, p_call text, p_name text, p jsonb) returns jsonb language plpgsql as $$ declare v jsonb; begin v := app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p); perform set_config('app.staff_id', '', false), set_config('app.staff_role', '', false); return v; end $$;
create function pg_temp.seen(p_who text, p_at timestamptz) returns void language sql as $$ update app.staff set last_seen_at = p_at where id = test.id('staff:' || p_who) $$;
create function pg_temp.new(p_tag text, p_more jsonb default '{}') returns uuid language sql as $$
  select (app.lead_capture(jsonb_build_object('kind', 'contact', 'name', 'Lee Example', 'email', 'lw-' || p_tag || '@people.example', 'message', 'Do you buy this?') || p_more) ->> 'id')::uuid $$;
create function pg_temp.l(p uuid) returns app.lead language sql as $$ select * from app.lead where id = p $$;
create function pg_temp.told(p_lead uuid) returns text language sql as $$
  select string_agg(distinct substr(s.email, 1, strpos(s.email, '@') - 1), ',' order by substr(s.email, 1, strpos(s.email, '@') - 1)) from app.alert a join app.staff s on s.id = a.staff_id
   where a.url = '/staff/leads/' || p_lead and s.id in (test.id('staff:lw_ada'), test.id('staff:lw_ben'), test.id('staff:lw_cy'), test.id('staff:lw_root')) $$;
create function pg_temp.name(p_who text) returns text language sql as $$ select substr(email, 1, strpos(email, '@') - 1) from app.staff where id = test.id('staff:' || p_who) $$;
create function pg_temp.names(variadic p text[]) returns text language sql as $$ select string_agg(pg_temp.name(x), ',' order by pg_temp.name(x)) from unnest(p) x $$;
create temp table lw (tag text primary key, id uuid);
create function pg_temp.id(p text) returns uuid language sql as $$ select id from lw where tag = p $$;

-- who is at work
select pg_temp.seen('lw_ada', now() - interval '2 hours'), pg_temp.seen('lw_ben', now() - interval '2 hours'), pg_temp.seen('lw_cy', null);
insert into lw select 'none', pg_temp.new('none');
select test.eq('nobody at work: everybody hears at once, as before', pg_temp.told(pg_temp.id('none')), pg_temp.names('lw_ada', 'lw_ben', 'lw_cy', 'lw_root'));
select test.eq('and there is no turn', (pg_temp.l(pg_temp.id('none'))).wave, 0::smallint);
select pg_temp.seen('lw_ada', now() - interval '5 minutes');
select test.eq('seen a moment ago is at work', app.lead_working(test.id('staff:lw_ada')), true);
insert into app.staff_mode (staff_id, day, mode) values (test.id('staff:lw_ada'), app.today_toronto(), 'off');
select test.eq('off today is not at work', app.lead_working(test.id('staff:lw_ada')), false);
delete from app.staff_mode where staff_id = test.id('staff:lw_ada');
insert into app.call_off (staff_id, from_day, to_day) values (test.id('staff:lw_ada'), app.today_toronto(), app.today_toronto());
select test.eq('a day off is not at work', app.lead_working(test.id('staff:lw_ada')), false);
delete from app.call_off where staff_id = test.id('staff:lw_ada');
insert into app.call_hours (staff_id, weekday, from_min, to_min) values (test.id('staff:lw_cy'), 1, 540, 720);
select test.eq('their call hours count as at work', app.lead_working(test.id('staff:lw_cy'), '2027-03-15 10:00-04'), true);
select test.eq('until the last minute', app.lead_working(test.id('staff:lw_cy'), '2027-03-15 12:00-04'), false);
delete from app.call_hours where staff_id = test.id('staff:lw_cy');

-- the turn
select pg_temp.seen('lw_ben', now());
insert into lw select 'one', pg_temp.new('one');
insert into lw select 'two', pg_temp.new('two');
insert into lw select 'three', pg_temp.new('three');
select test.eq('two leads go to two people, and the third to the first again', (pg_temp.l(pg_temp.id('one'))).offered_to <> (pg_temp.l(pg_temp.id('two'))).offered_to and (pg_temp.l(pg_temp.id('three'))).offered_to = (pg_temp.l(pg_temp.id('one'))).offered_to and (select bool_and((pg_temp.l(id)).wave = 1) from lw where tag in ('one', 'two', 'three')), true);
select test.eq('nobody who is away gets a turn', (select count(*) from app.lead where offered_to = test.id('staff:lw_cy')), 0::bigint);
update app.lead set offered_to = test.id('staff:lw_ada') where id = pg_temp.id('one');
insert into lw select 'turn', pg_temp.new('turn');
update app.alert set staff_id = test.id('staff:lw_ada') where url = '/staff/leads/' || pg_temp.id('turn'); update app.lead set offered_to = test.id('staff:lw_ada') where id = pg_temp.id('turn');
select test.eq('only the person whose turn it is hears of it', pg_temp.told(pg_temp.id('turn')), pg_temp.names('lw_ada'));
select test.ok('the alert says so and opens the exact lead', exists (select 1 from app.alert where url = '/staff/leads/' || pg_temp.id('turn') and title like 'Your turn: %' and body like 'Yours to take until %'));
select test.throws('a colleague cannot claim it in the turn', pg_temp.q('lw_ben', 'lead_claim', jsonb_build_object('id', pg_temp.id('turn'))), 'is offered to');
select test.throws('nor answer it', pg_temp.q('lw_ben', 'lead_note_add', jsonb_build_object('id', pg_temp.id('turn'), 'kind', 'email', 'body', 'Hi')), 'is offered to');
select test.throws('nor hold it', pg_temp.q('lw_ben', 'lead_hold', jsonb_build_object('id', pg_temp.id('turn'))), 'is offered to');
select test.throws('nor answer it from the inbox', pg_temp.q('lw_ben', 'inbox', jsonb_build_object('do', 'take', 'c', 'lead:' || pg_temp.id('turn'))), 'is offered to');
select pg_temp.by('lw_ben', 'staff_do', 'lead_note_add', jsonb_build_object('id', pg_temp.id('turn'), 'kind', 'note', 'body', 'Saw this one before.'));
select test.ok('a plain note is fine', (pg_temp.l(pg_temp.id('turn'))).owner_id is null);
select test.throws('a colleague books no call on it either', pg_temp.q('lw_ben', 'call_book', jsonb_build_object('id', pg_temp.id('turn'), 'at', now() + interval '2 days')), 'offered to');
select test.ok('the list says who has the turn', pg_temp.by('lw_ben', 'staff_read', 'lead_get', jsonb_build_object('id', pg_temp.id('turn'))) ->> 'offered_name' is not null);
select app.leads_tick();
select test.eq('nothing happens before the turn is over', pg_temp.told(pg_temp.id('turn')), pg_temp.names('lw_ada'));

-- then everybody in Sales, then an Admin
update app.lead set offered_until = now() - interval '1 second', hold_until = now() + interval '5 minutes', hold_by = test.id('staff:lw_ada') where id = pg_temp.id('turn');
select app.leads_tick();
select test.eq('a call with the person keeps it closed', (pg_temp.l(pg_temp.id('turn'))).wave, 1::smallint);
select test.throws('and no colleague claims it', pg_temp.q('lw_ben', 'lead_claim', jsonb_build_object('id', pg_temp.id('turn'))), 'on a call');
update app.lead set hold_until = null, hold_by = null, created_at = now() - interval '20 minutes' where id = pg_temp.id('turn');
select app.leads_tick(); select app.leads_tick();
select test.eq('the turn is over: the others in Sales hear of it, no Admin yet', pg_temp.told(pg_temp.id('turn')), pg_temp.names('lw_ada', 'lw_ben', 'lw_cy'));
select test.eq('once each', (select count(*) from app.alert where url = '/staff/leads/' || pg_temp.id('turn')), 3::bigint);
update app.lead set wave_at = now() - interval '11 minutes' where id = pg_temp.id('turn');
select app.leads_tick(); select app.leads_tick();
select test.eq('still nobody: an Admin hears of it', pg_temp.told(pg_temp.id('turn')), pg_temp.names('lw_ada', 'lw_ben', 'lw_cy', 'lw_root'));
select test.eq('Sales are not told twice', (select count(*) from app.alert where url = '/staff/leads/' || pg_temp.id('turn') and staff_id = test.id('staff:lw_ben')), 1::bigint);
select pg_temp.by('lw_ben', 'staff_do', 'lead_claim', jsonb_build_object('id', pg_temp.id('turn')));
select test.eq('now a colleague takes it', (pg_temp.l(pg_temp.id('turn'))).owner_id, test.id('staff:lw_ben'));
select test.throws('and nobody else', pg_temp.q('lw_ada', 'lead_claim', jsonb_build_object('id', pg_temp.id('turn'))), 'already claimed');
select test.throws('and nobody else answers it', pg_temp.q('lw_ada', 'lead_note_add', jsonb_build_object('id', pg_temp.id('turn'), 'kind', 'email', 'body', 'Hi')), 'has this lead');
-- claimed in the turn: no second step. Given back: the others hear of it
update app.lead set offered_to = test.id('staff:lw_ada') where id = pg_temp.id('three');
select pg_temp.by('lw_ada', 'staff_do', 'lead_claim', jsonb_build_object('id', pg_temp.id('three')));
update app.lead set offered_until = now() - interval '1 minute' where id = pg_temp.id('three');
select app.leads_tick();
select test.eq('a lead that was taken is not offered again', (pg_temp.l(pg_temp.id('three'))).wave, 1::smallint);
update app.lead set offered_until = now() + interval '5 minutes' where id = pg_temp.id('three');
select pg_temp.by('lw_ada', 'staff_do', 'lead_release', jsonb_build_object('id', pg_temp.id('three')));
select app.leads_tick();
select test.eq('given back in the turn: everybody in Sales can take it', (pg_temp.l(pg_temp.id('three'))).wave, 2::smallint);
-- an Admin passes, a personal page has its owner, one person in Sales has no turns, and 0 switches it off
insert into lw select 'adm', pg_temp.new('adm');
select pg_temp.by('lw_root', 'staff_do', 'lead_claim', jsonb_build_object('id', pg_temp.id('adm')));
select test.eq('an Admin may take it in the turn', (pg_temp.l(pg_temp.id('adm'))).owner_id, test.id('staff:lw_root'));
update app.setting set value = '0' where key = 'lead_turn_minutes';
insert into lw select 'off', pg_temp.new('off');
select test.eq('switched off: everybody at once', (pg_temp.l(pg_temp.id('off'))).wave::text || pg_temp.told(pg_temp.id('off')), '0' || pg_temp.names('lw_ada', 'lw_ben', 'lw_cy', 'lw_root'));
update app.setting set value = '5' where key = 'lead_turn_minutes';
update app.staff set active = false where id in (test.id('staff:lw_ben'), test.id('staff:lw_cy'));
insert into lw select 'solo', pg_temp.new('solo');
select test.eq('one person in Sales: as before', (pg_temp.l(pg_temp.id('solo'))).wave::text || pg_temp.told(pg_temp.id('solo')), '0' || pg_temp.names('lw_ada', 'lw_root'));
update app.lead set created_at = now() - interval '11 minutes' where id = pg_temp.id('solo');
select app.leads_tick();
select test.eq('and the alert after ten minutes goes to both', (select count(*) from app.alert where url = '/staff/leads/' || pg_temp.id('solo') and code = 'staff_sell_request_waiting' and staff_id in (test.id('staff:lw_ada'), test.id('staff:lw_root'))), 2::bigint);
update app.staff set active = true where id in (test.id('staff:lw_ben'), test.id('staff:lw_cy'));

-- 2. everybody who waits. By day whatever the clock says now
create temp table lw_hours as select key, value from app.setting where key like 'text_quiet_%';
update app.setting set value = '0' where key like 'text_quiet_%';
-- everybody else of the tests before: not in the list
update app.lead set status = 'spam' where status in ('new', 'contacted', 'qualified', 'quoted');
create function pg_temp.old(p_tag text, p_more jsonb default '{}') returns uuid language plpgsql as $$ declare v uuid; begin
  insert into app.lead (name, email, message, kind, form, status, created_at, first_reply_due_at, device, phone) values ('Lee Example', 'lw-' || p_tag || '@people.example', 'Hello', coalesce(p_more ->> 'kind', 'sell'), 'sell', 'new', now() - interval '3 days', now() - interval '2 days', '{"model_name": "iPhone 13"}', p_more ->> 'phone') returning id into v;
  insert into lw values (p_tag, v); return v; end $$;
create function pg_temp.look(p_who text default 'lw_ada') returns jsonb language sql as $$ select pg_temp.by(p_who, 'staff_read', 'waits_write_look', '{}') $$;
create function pg_temp.why(p_tag text, p_who text default 'lw_root') returns text language sql as $$
  select coalesce((select x ->> 'why' from jsonb_array_elements(pg_temp.look(p_who) -> 'out') x where x ->> 'id' = pg_temp.id(p_tag)::text), (select 'yes' from jsonb_array_elements(pg_temp.look(p_who) -> 'rows') x where x ->> 'id' = pg_temp.id(p_tag)::text), 'not there') $$;
create function pg_temp.mails(p_tag text) returns bigint language sql as $$ select count(*) from app.notification_outbox where code = 'lead_still_waiting' and to_address = 'lw-' || p_tag || '@people.example' $$;
select pg_temp.old('w1'), pg_temp.old('w2'), pg_temp.old('stop'), pg_temp.old('today'), pg_temp.old('mine'), pg_temp.old('held'), pg_temp.old('agent'), pg_temp.old('follow'), pg_temp.old('sale'), pg_temp.old('leave'), pg_temp.old('phone', '{"phone": "+15550100177"}');
update app.lead set email = null where id = pg_temp.id('phone');
insert into app.contact_consent (email, brand_id, channel, status, basis) values ('lw-stop@people.example', 'buyback', 'email', 'withdrawn', 'express');
insert into app.notification_outbox (to_address, subject, html, body_text, category, status) values ('lw-today@people.example', 'x', 'x', 'x', 'transactional', 'sent');
update app.lead set owner_id = test.id('staff:lw_ben'), claimed_at = now() where id = pg_temp.id('mine');
update app.lead set hold_until = now() + interval '5 minutes', hold_by = test.id('staff:lw_ben') where id = pg_temp.id('held');
insert into app.agent_item (role, source, source_ref, kind, title) values ('sales', 'inbox', pg_temp.id('agent') || '@1', 'lead', 'Answer a lead');
select pg_temp.old('two1', '{"phone": "+15550100188"}'), pg_temp.old('two2', '{"phone": "+15550100188"}');
update app.lead set created_at = created_at - interval '1 hour' where id = pg_temp.id('two1');
select test.eq('one phone number under two addresses is one message', pg_temp.why('two2') || ', ' || left(pg_temp.why('two1'), 21), 'yes, The same phone number');
update app.lead set status = 'spam' where id in (pg_temp.id('two1'), pg_temp.id('two2'));
select test.eq('a person who waits is in', pg_temp.why('w1'), 'yes');
select test.eq('who asked for no email is out', pg_temp.why('stop'), 'They asked for no email.');
select test.eq('who was written to today is out', pg_temp.why('today'), 'We wrote to them today.');
select test.ok('who has a person is out', pg_temp.why('mine') like '% works on it.' and pg_temp.why('held') like '% works on it.');
select test.eq('Sales do not see the lead of a colleague', pg_temp.why('mine', 'lw_ada'), 'not there');
select test.eq('who an agent answers is out', pg_temp.why('agent'), 'An agent is on it.');
select test.eq('who left no email is for a call', pg_temp.why('phone'), 'No email address. Call them.');
-- a follow-up of an agent that is due today: they wrote again after our answer and an older follow-up is on its way
update app.lead set status = 'contacted', first_reply_at = now() - interval '2 days', last_contact_at = now() - interval '2 days' where id = pg_temp.id('follow');
select test.eq('a follow-up is due today', (select due_at < now() + interval '1 day' from app._agent_follow_ups() where lead_id = pg_temp.id('follow')), true);
insert into lw select 'follow2', (pg_temp.old('f2'));
update app.lead set email = 'LW-Follow@people.example', created_at = now() - interval '4 days' where id = pg_temp.id('f2');
select test.eq('who an agent writes to today is out', pg_temp.why('f2'), 'An agent writes to them today.');
select pg_temp.old('fresh'); update app.lead set created_at = now() - interval '5 minutes' where id = pg_temp.id('fresh');
select test.ok('who wrote a moment ago is out', pg_temp.why('fresh') like 'They wrote a short while ago%');
select test.ok('the preview has the exact words', exists (select 1 from jsonb_array_elements(pg_temp.look() -> 'rows') x where x ->> 'id' = pg_temp.id('w1')::text and x ->> 'text' like E'Hello Lee,\n\nYou wrote to us about selling your iPhone 13, and %'));
select test.ok('the address is hidden from Sales', not exists (select 1 from jsonb_array_elements(pg_temp.look() -> 'rows') x where x ->> 'email' not like '%•%'));
select test.eq('the preview sends nothing', pg_temp.mails('w1'), 0::bigint);

create function pg_temp.send(p_ids uuid[], p_version text default null) returns jsonb language sql as $$ select jsonb_build_object('ids', to_jsonb(p_ids), 'version', coalesce(p_version, app._waits_version())) $$;
select test.throws('nobody ticked is refused', pg_temp.q('lw_ada', 'waits_write', pg_temp.send('{}')), 'Nobody has a tick');
select test.throws('other words than were read are refused', pg_temp.q('lw_ada', 'waits_write', pg_temp.send(array[pg_temp.id('w1')], 'old')), 'words changed');
select test.throws('Intake has no part in it', pg_temp.q('lw_ivy', 'waits_write', pg_temp.send(array[pg_temp.id('w1')])), 'Sales and administrators');
select test.eq('two are written to; who we may not write to is left out also when asked', pg_temp.by('lw_ada', 'staff_do', 'waits_write', pg_temp.send(array[pg_temp.id('w1'), pg_temp.id('w2'), pg_temp.id('stop'), pg_temp.id('today'), pg_temp.id('held'), pg_temp.id('agent'), pg_temp.id('mine')])), '{"ok": true, "sent": 2, "left": 5}'::jsonb);
select test.eq('one email each', pg_temp.mails('w1') + pg_temp.mails('w2'), 2::bigint);
select test.eq('and none to the others', pg_temp.mails('stop') + pg_temp.mails('today') + pg_temp.mails('held') + pg_temp.mails('agent') + pg_temp.mails('mine') + pg_temp.mails('leave'), 0::bigint);
select test.ok('the lead has it in its history, with who sent it', exists (select 1 from app.lead_note where lead_id = pg_temp.id('w1') and author = test.id('staff:lw_ada') and kind = 'note' and body like 'Emailed with everybody who waits: %You wrote to us%'));
select test.ok('the lead still waits for its answer', (select status = 'new' and first_reply_at is null and owner_id is null from app.lead where id = pg_temp.id('w1')));
select test.eq('a second press sends nothing', pg_temp.by('lw_ben', 'staff_do', 'waits_write', pg_temp.send(array[pg_temp.id('w1'), pg_temp.id('w2')])) ->> 'sent', '0');
update app.notification_outbox set created_at = now() - interval '2 days' where code = 'lead_still_waiting';
select test.eq('nor does one on another day', pg_temp.why('w1'), 'They have this message already.');
select test.eq('who was left out with the tick can still be written to', pg_temp.why('leave'), 'yes');
update app.setting set value = to_jsonb(extract(hour from now() at time zone 'America/Toronto')::integer) where key = 'text_quiet_from_hour';
update app.setting set value = to_jsonb(((extract(hour from now() at time zone 'America/Toronto')::integer + 2) % 24)) where key = 'text_quiet_until_hour';
select test.throws('not at night', pg_temp.q('lw_ada', 'waits_write', pg_temp.send(array[pg_temp.id('leave')])), 'It is night');

update app.setting s set value = h.value from lw_hours h where h.key = s.key;
update app.staff set active = true where id in (select id from lw_off);
update app.staff set active = false where id in (test.id('staff:lw_ada'), test.id('staff:lw_ben'), test.id('staff:lw_cy'), test.id('staff:lw_ivy'), test.id('staff:lw_root'));
