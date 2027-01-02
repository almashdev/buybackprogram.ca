-- 0183: what the team asks an agent to send goes out, nothing that nobody asked for leaves in the evening, and a lead with only a phone number
-- is followed up to the fourth step.
select test.suite('agents same person');
-- the clock of this file: "day" or "evening", so that it says the same at any hour
create function pg_temp.clock(p_day boolean) returns void language plpgsql as $$ begin
  execute format('create or replace function app._agent_by_day(p_now timestamptz default now()) returns boolean language sql stable set search_path = pg_catalog, pg_temp as $f$ select %L::boolean $f$', p_day); end $$;
select pg_get_functiondef('app._agent_by_day(timestamptz)'::regprocedure) as real_clock \gset
select test.eq('from 9 in the morning to 8 in the evening, Toronto time, in winter and in summer', (select string_agg(app._agent_by_day(t::timestamp at time zone 'America/Toronto')::text, ' ' order by t)
  from unnest(array['2027-01-11 08:59', '2027-01-11 09:00', '2027-01-11 19:59', '2027-01-11 20:00', '2027-07-11 08:59', '2027-07-11 09:00', '2027-07-11 19:59', '2027-07-11 20:00']) t), 'false true true false false true true false');

select coalesce(string_agg(role, ',' order by role), 'none') as were_on from app.agent_role where enabled and role <> 'sales' \gset
-- ---- 1. the team asks
select app._agent_setup_make((select jsonb_object_agg(role, md5(role) || md5(role)) from app.agent_role));
insert into app.academy_attempt (staff_id, section_id, correct, total, score_bps, passed, answers)
  select distinct r.staff_id, ps.section_id, 1, 1, 10000, true, '[]'::jsonb from app.agent_role r join app.academy_path p on r.role = any (p.roles) join app.academy_path_section ps on ps.path_code = p.code;
select app._agent_switch('sales', true);
update app.agent_role set max_per_day = 500, max_per_hour = 120 where role = 'sales';
insert into app.staff (id, email, name, role) values (test.id('sp:adm'), 'sp-admin@example.test', 'Ada Admin', 'admin'), (test.id('sp:own'), 'sp-own@example.test', 'Olly Owner', 'sales'), (test.id('sp:other'), 'sp-other@example.test', 'Otto Other', 'sales');
create function pg_temp.op(p_op text, p_args jsonb default '{}') returns jsonb language sql as $$ select app.agent_op(md5('sales') || md5('sales'), p_op, p_args) $$;
create function pg_temp.lead(p_key text, p_owner uuid default null, p_phone text default null) returns uuid language plpgsql as $$ begin
  insert into app.lead (id, name, email, phone, message, kind, form, created_at) values (test.id('sp:' || p_key), 'Sam Person', 'sp-' || p_key || '@same-person.example', p_phone, 'Do you buy tablets?', 'contact', 'contact', now() - interval '1 hour');
  update app.lead set status = 'contacted', owner_id = p_owner, claimed_at = now() where id = test.id('sp:' || p_key);
  return test.id('sp:' || p_key); end $$;
-- the whole way of one item: take it, open the lead, preview, confirm. Says 'sent' or why not
create function pg_temp.send(p_item uuid, p_key text) returns text language plpgsql as $$
declare r jsonb; k jsonb := jsonb_build_object('id', p_item, 'tool', 'lead_email', 'args', jsonb_build_object('lead_id', test.id('sp:' || p_key), 'body', 'Yes, we do that. Your sale page shows each step.')); begin
  update app.agent_item set status = 'running', claimed_at = now() where id = p_item;
  r := pg_temp.op('call', jsonb_build_object('id', p_item, 'tool', 'facts', 'args', '{}'::jsonb));
  r := pg_temp.op('call', jsonb_build_object('id', p_item, 'tool', 'lead_get', 'args', jsonb_build_object('id', test.id('sp:' || p_key))));
  if r ? 'refused' then return 'not opened: ' || (r ->> 'message'); end if;
  r := pg_temp.op('call', k);
  if not r ? 'refused' then r := pg_temp.op('call', k || '{"confirm": true}'); end if;
  return coalesce(r ->> 'message', case when r ? 'result' then 'sent' else r::text end); end $$;
create function pg_temp.ask(p_by text, p_key text) returns text language plpgsql as $$ begin
  return pg_temp.send((app.agent_desk_do(test.id('sp:' || p_by), 'ask', jsonb_build_object('role', 'sales', 'title', 'Write to this lead', 'detail', 'Lead id ' || test.id('sp:' || p_key) || ': tell them yes.')) ->> 'id')::uuid, p_key); end $$;
create function pg_temp.own(p_key text, p_ref text) returns uuid language sql as $$ insert into app.agent_item (role, source, source_ref, title, detail) values ('sales', 'routine', p_ref, 'Follow-up', 'Open it with lead_get, id ' || test.id('sp:' || p_key)) returning id $$;
create function pg_temp.mails(p_key text) returns bigint language sql as $$ select count(*) from app.notification_outbox where code = 'lead_staff_message' and to_address = 'sp-' || p_key || '@same-person.example' $$;
create function pg_temp.four(p_key text) returns void language sql as $$
  insert into app.agent_call (item_id, tool, hash, target, state, at) select (select id from app.agent_item where role = 'sales' order by created_at limit 1), 'lead_email', md5(n::text), test.id('sp:' || p_key)::text, 'done', now() - make_interval(mins => 50 - n) from generate_series(1, 4) n $$;

select pg_temp.clock(false);   -- the evening: what the team asks goes at any hour
select pg_temp.lead('just'), pg_temp.lead('four'), pg_temp.lead('mine', test.id('sp:own')), pg_temp.lead('call', null, '+14165550141'), pg_temp.lead('stop', null, '+14165550142'), pg_temp.lead('bounce'), pg_temp.lead('only');
insert into app.lead_note (lead_id, body, kind, author, at) values (test.id('sp:just'), 'Emailed them a minute ago.', 'email', test.id('sp:other'), now() - interval '5 minutes');
select test.eq('a colleague wrote five minutes ago: the message the team asks for still goes, in the evening too', pg_temp.ask('own', 'just') || ' ' || pg_temp.mails('just'), 'sent 1');
select pg_temp.four('four');
select test.eq('after four messages of the agent as well', pg_temp.ask('own', 'four') || ' ' || pg_temp.mails('four'), 'sent 1');
select test.eq('a colleague asks about the lead they have', pg_temp.ask('own', 'mine') || ' ' || pg_temp.mails('mine') || ' ' || (select owner_id = test.id('sp:own') from app.lead where id = test.id('sp:mine')), 'sent 1 true');
select test.ok('the lead of somebody else stays closed to them', pg_temp.ask('other', 'mine') like 'Check our records first%' and pg_temp.mails('mine') = 1);
select test.eq('an Admin may ask about any lead', pg_temp.ask('adm', 'mine') || ' ' || pg_temp.mails('mine'), 'sent 2');
select test.eq('a lead with a phone number that nobody called: the team decided to write', pg_temp.ask('own', 'call') || ' ' || pg_temp.mails('call'), 'sent 1');
select test.ok('and the call stays open', (select first_reply_at is null from app.lead where id = test.id('sp:call')));
insert into app.contact_consent (phone, brand_id, channel, status, basis) values ('+14165550142', 'buyback', 'text', 'withdrawn', 'express');
select test.ok('STOP holds, also when the team asks', pg_temp.ask('adm', 'stop') like 'This person asked us not to write%' and pg_temp.mails('stop') = 0);
insert into app.email_suppression (address, reason) values ('sp-bounce@same-person.example', 'bounce');
select test.ok('so does an address that sends our mail back', pg_temp.ask('adm', 'bounce') not like 'sent%' and pg_temp.mails('bounce') = 0);
insert into app.seller (email, name, person_only) values ('sp-only@same-person.example', 'Sam Person', true);
select test.ok('and "only a person writes to this seller"', pg_temp.ask('adm', 'only') like 'Only a person writes to this seller%' and pg_temp.mails('only') = 0);

-- the same lead, from the agent's own work
select pg_temp.lead('late'), pg_temp.lead('held', test.id('sp:own')), pg_temp.lead('four2');
select pg_temp.own('late', 'lead:' || test.id('sp:late') || '@follow-1-77') as late \gset
select test.eq('in the evening no follow-up leaves, also one that was begun by day', pg_temp.send(:'late', 'late') || ' ' || pg_temp.mails('late'), 'It is evening in Toronto. Send nothing and finish with done: this comes back in the morning. 0');
select pg_temp.op('finish', jsonb_build_object('id', :'late', 'result', 'done', 'summary', 'Evening.'));
select app._agent_follow_watch(now());
select test.ok('it is off the list under another name, so the morning makes it again', (select source_ref like '%@follow-1-77@evening-%' from app.agent_item where id = :'late'));
update app.agent_item set status = 'done', finished_at = now() where status in ('queued', 'running') and role = 'sales';
select pg_temp.own('late', 'lead:' || test.id('sp:late') || '@follow-1-78') as night \gset
select test.ok('nor is one handed out', pg_temp.op('next') -> 'item' = 'null'::jsonb and (select status from app.agent_item where id = :'night') = 'queued');
select pg_temp.clock(true);
select test.eq('by day it is', pg_temp.op('next') -> 'item' ->> 'id', :'night');
select test.eq('and it goes', pg_temp.send(:'night', 'late') || ' ' || pg_temp.mails('late'), 'sent 1');
select test.ok('the agent itself still keeps to the lead of a colleague', pg_temp.send(pg_temp.own('held', 'lead:' || test.id('sp:held') || '@follow-1-79'), 'held') like 'Check our records first%' and pg_temp.mails('held') = 0);
select pg_temp.four('four2');
select test.ok('and to four messages', pg_temp.send(pg_temp.own('four2', 'lead:' || test.id('sp:four2') || '@follow-4-80'), 'four2') like 'We wrote to this person four times%');
-- the number of items an hour
update app.agent_item set status = 'done', finished_at = now() where status in ('queued', 'running') and role = 'sales';
update app.agent_role set max_per_hour = 1 where role = 'sales';
select pg_temp.own('late', 'lead:' || test.id('sp:late') || '@follow-1-81') as more \gset
select test.eq('the hour is full for the agent''s own work', pg_temp.op('next') ->> 'why', 'hourly cap reached');
select app.agent_desk_do(test.id('sp:own'), 'ask', '{"role":"sales","title":"Look at this"}') ->> 'id' as asked \gset
select test.eq('not for what the team asks', pg_temp.op('next') -> 'item' ->> 'id', :'asked');
update app.agent_item set status = 'done', finished_at = now() where status in ('queued', 'running') and role = 'sales';
select app._agent_switch('sales', false);
update app.lead set status = 'lost' where email like '%@same-person.example';

-- ---- 2. only a phone number
:real_clock;
select ((now() at time zone 'America/Toronto')::date + time '12:00') at time zone 'America/Toronto' as noon \gset
create function pg_temp.noon() returns timestamptz language sql as $$ select ((now() at time zone 'America/Toronto')::date + time '12:00') at time zone 'America/Toronto' $$;
update app.lead set status = 'lost' where status in ('new', 'contacted', 'qualified', 'quoted');   -- the leads of the files before this one
create function pg_temp.ph(p_key text, p_phone text, p_ago interval, p_said text default 'No answer.') returns uuid language plpgsql as $$
declare v uuid := (app.lead_capture(jsonb_build_object('kind', 'contact', 'name', 'Pia Phone', 'phone', p_phone, 'message', 'Do you buy tablets?')) ->> 'id')::uuid; begin
  update app.text_outbox set created_at = created_at - interval '10 days', status = 'sent', sent_at = now() where to_phone = p_phone;   -- the text that confirms the form
  update app.lead set created_at = pg_temp.noon() - interval '12 days' where id = v;
  if p_ago is not null then
    insert into app.lead_note (lead_id, body, kind, author, at) values (v, p_said, 'call', test.id('sp:own'), pg_temp.noon() - p_ago);
    update app.lead set status = 'contacted', first_reply_at = pg_temp.noon() - p_ago, last_contact_at = pg_temp.noon() - p_ago where id = v;
  end if;
  return v; end $$;
create function pg_temp.due(p uuid) returns text language sql as $$ select coalesce((select sent || case when due_at <= pg_temp.noon() then ' due' else ' later' end from app._lead_phone_due(pg_temp.noon()) where lead_id = p), 'none') $$;
create function pg_temp.todo(p uuid) returns text language sql as $$ select coalesce((select title || ' | ' || priority || ' | ' || url from app.todo where source = 'lead_step:' || p and done_at is null), 'none') $$;

select pg_temp.ph('new', '+14165550150', null) as new, pg_temp.ph('one', '+14165550151', '21 hours') as one, pg_temp.ph('early', '+14165550152', '10 hours') as early, pg_temp.ph('talk', '+14165550153', '30 hours', 'We talked.') as talk,
  pg_temp.ph('old', '+14165550154', '8 days') as old, pg_temp.ph('text', '+14165550155', '21 hours') as text \gset
select test.eq('a day after the first call the second step is due, not before, not after a talk, not after a week', concat_ws(', ', pg_temp.due(:'new'), pg_temp.due(:'one'), pg_temp.due(:'early'), pg_temp.due(:'talk'), pg_temp.due(:'old')), 'none, 1 due, 1 later, none, none');
select test.eq('the form kept what they agreed to', (select status || ' ' || basis from app.contact_consent where phone = '+14165550151' and channel = 'text'), 'granted implied');

-- no list of who said STOP: no text, a To do to call
delete from app.text_stop_sync where true;
update app.lead set owner_id = test.id('sp:own') where id = :'one';
select app.lead_phone_follow(:'noon'::timestamptz + interval '9 hours');
select test.eq('in the evening nothing is made', pg_temp.todo(:'one'), 'none');
update app.lead set status = 'lost' where id = :'text';
select app.lead_phone_follow(:'noon');
select app.lead_phone_follow(:'noon'::timestamptz + interval '5 minutes');
select test.eq('Sales get one To do that opens this lead', pg_temp.todo(:'one'), 'Call this lead again, step 2 of 4: Pia Phone | 2 | /staff/leads/' || :'one');
select test.ok('due that day, for the person who has the lead, and for Sales', (select due = (:'noon'::timestamptz at time zone 'America/Toronto')::date and assignee = test.id('sp:own') and role = 'sales' from app.todo where source = 'lead_step:' || :'one'));
select test.eq('nothing was sent', (select count(*) from app.text_outbox where to_phone = '+14165550151' and code is null), 0::bigint);
-- a day later it is late
select app.lead_phone_follow(:'noon'::timestamptz + interval '23 hours');
select test.ok('not late within the day', pg_temp.todo(:'one') like 'Call%');
select app.lead_phone_follow(:'noon'::timestamptz + interval '25 hours'), app.lead_phone_follow(:'noon'::timestamptz + interval '26 hours');
select test.eq('late: at the top, and it says so once', pg_temp.todo(:'one'), 'Late: Call this lead again, step 2 of 4: Pia Phone | 1 | /staff/leads/' || :'one');
-- a call closes it, and the next step is due two days later; the fourth is the last
select set_config('app.staff_id', test.id('sp:own')::text, false), set_config('app.staff_role', 'sales', false);
select app.lead_outcome(jsonb_build_object('id', :'one', 'result', 'no_answer'));
select test.eq('a call that is logged closes it at once', pg_temp.todo(:'one'), 'none');
select sent || ' ' || (due_at - last_at) as third from app._lead_phone_due(:'noon'::timestamptz + interval '1 day') where lead_id = :'one' \gset
select test.eq('two contacts, then 44 hours', :'third', '2 1 day 20:00:00');
select set_config('app.staff_id', '', false), set_config('app.staff_role', '', false);
insert into app.lead_note (lead_id, body, kind, author, at) values (:'one', 'No answer.', 'call', test.id('sp:own'), now() + interval '2 days');
select test.eq('three contacts, then 92 hours', (select sent || ' ' || (due_at - last_at) from app._lead_phone_due(now() + interval '3 days') where lead_id = :'one'), '3 3 days 20:00:00');
insert into app.lead_note (lead_id, body, kind, author, at) values (:'one', 'Left a message.', 'call', test.id('sp:own'), now() + interval '6 days');
select test.eq('four are the end', (select count(*) from app._lead_phone_due(now() + interval '6 days 1 hour') where lead_id = :'one'), 0::bigint);

-- a text where it may go
insert into app.text_stop_sync (synced_at) values (now()) on conflict (singleton) do update set synced_at = now();
update app.lead set status = 'contacted', last_contact_at = :'noon'::timestamptz - interval '21 hours' where id = :'text';
select app.lead_phone_follow(:'noon');
select test.eq('the second step is one text through the line, signed, without the name of the business', (select count(*) || ' ' || bool_and(body like '%Reply STOP%' and body like '% - Sales team' and body !~* 'buyback') from app.text_outbox where to_phone = '+14165550155' and code is null), '1 true');
select test.eq('and no To do', pg_temp.todo(:'text'), 'none');
update app.text_outbox set status = 'sent', sent_at = :'noon' where to_phone = '+14165550155' and code is null;
select app.lead_phone_follow(:'noon'::timestamptz + interval '5 minutes');
select test.ok('it stands on the lead as a contact', exists (select 1 from app.lead_note where lead_id = :'text' and kind = 'text' and body like 'Texted: You wrote to us%') and (select last_contact_at = :'noon'::timestamptz from app.lead where id = :'text'));
select app.lead_phone_follow(:'noon'::timestamptz + interval '2 days');
select test.ok('the third step is a call, and it says to look for their answer first', pg_temp.todo(:'text') like 'Call this lead again, step 3 of 4%' and (select detail like '%We texted them on %' from app.todo where source = 'lead_step:' || :'text' and done_at is null));
-- they wrote again: nobody has to call, and the steps start again after the next contact
update app.todo set created_at = now() - interval '1 hour' where source = 'lead_step:' || :'text';
insert into app.phone_thread (phone) values ('+14165550155') returning id as th \gset
insert into app.phone_message (id, thread_id, direction, at, body) values ('sp-1', :'th', 'in', :'noon'::timestamptz + interval '2 days', 'Yes please');
select app.lead_phone_follow(:'noon'::timestamptz + interval '2 days 5 minutes');
select test.eq('they answered: the To do closes and no step is due', pg_temp.todo(:'text') || ' ' || (select count(*) from app._lead_phone_due(:'noon'::timestamptz + interval '4 days') where lead_id = :'text'), 'none 0');

-- a text that may not go, or did not
select pg_temp.ph('st', '+14165550156', '21 hours') as st, pg_temp.ph('wd', '+14165550157', '21 hours') as wd, pg_temp.ph('ab', '+442079460958', '21 hours') as ab, pg_temp.ph('no', '+14165550158', '21 hours') as no, pg_temp.ph('fa', '+14165550159', '21 hours') as fa, pg_temp.ph('po', '+14165550161', '21 hours') as po \gset
insert into app.seller (email, name, phone, person_only) values ('sp-po@same-person.example', 'Pia Phone', '+14165550161', true);
insert into app.text_stop (phone_key) values (app.text_stop_key('+14165550156'));
insert into app.contact_consent (phone, brand_id, channel, status, basis) values ('+14165550157', 'buyback', 'text', 'withdrawn', 'express');
delete from app.contact_consent where phone = '+14165550158';
select app.lead_phone_follow(:'noon');
select test.eq('STOP, a consent taken back, a number abroad, no consent at all and only a person: a To do each, no text', (select count(*) filter (where pg_temp.todo(x) like 'Call this lead again, step 2 of 4%') || ' ' || (select count(*) from app.text_outbox where code is null and to_phone in ('+14165550156', '+14165550157', '+442079460958', '+14165550158', '+14165550161'))
  from unnest(array[:'st', :'wd', :'ab', :'no', :'po']::uuid[]) x), '5 0');
update app.text_outbox set status = 'failed', outcome = 'Not sent (the line refused it)' where to_phone = '+14165550159' and code is null and status = 'queued';
select app.lead_phone_follow(:'noon'::timestamptz + interval '5 minutes');
select test.ok('a text that did not go becomes the call of the same step', pg_temp.todo(:'fa') like 'Call this lead again, step 2 of 4%' and not exists (select 1 from app.lead_note where lead_id = :'fa' and kind = 'text'));
select test.eq('each step is made once', (select count(*) from app.lead_step where lead_id = :'fa'), 1::bigint);
select app.lead_capture(jsonb_build_object('kind', 'contact', 'name', 'Pia Phone', 'phone', '+14165550157', 'message', 'Again'));
select test.ok('a new form does not undo a STOP', not app.text_allowed('+14165550157'));
-- closed, booked, or the day chosen by a person
update app.lead set status = 'lost' where id = :'st';
select test.eq('a closed lead has no To do', pg_temp.todo(:'st'), 'none');
select pg_temp.ph('fu', '+14165550160', '21 hours') as fu \gset
update app.lead set follow_up_at = :'noon'::timestamptz + interval '3 days' where id = :'fu';
select test.eq('a person chose the day: no step', pg_temp.due(:'fu'), 'none');
update app.lead set follow_up_at = null where id = :'fu';
update app.setting set value = '1' where key = 'lead_phone_steps';
select test.eq('an Admin can stop them', pg_temp.due(:'fu'), 'none');
update app.setting set value = '4' where key = 'lead_phone_steps';
select app.lead_follow(:'noon');
select test.ok('the site''s own round makes them', pg_temp.todo(:'fu') = 'none' and exists (select 1 from app.lead_step where lead_id = :'fu' and way = 'text'));
select test.eq('no agent was switched on by any of this', (select coalesce(string_agg(role, ',' order by role), 'none') from app.agent_role where enabled), :'were_on');
update app.lead set status = 'lost' where status in ('new', 'contacted', 'qualified', 'quoted');
update app.text_outbox set status = 'dropped' where status = 'queued' and code is null;
delete from app.text_stop where phone_key = app.text_stop_key('+14165550156');
