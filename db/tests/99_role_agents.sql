-- 0097 REQ-050: one agent for every staff role. The kit's check runs every tool of every role; then what is this business's own: who
-- waits and for whom, one item of each role from start to end, what is refused, and that an agent's account is never treated as a person.
select test.suite('role agents');
select set_config('agents.began', clock_timestamp()::text, false);
insert into app.sale (id, code, title, offer_cents, status) values ('22222222-2222-4222-8222-222222222222', 'BB-AGTSMP', 'iPhone 13, 128GB', 20000, 'declined');
select set_config('agents.roles', 'admin,sales,intake,finance', false);
\ir ../../node_modules/@almash/kit/src/sql/checks/role-agents.sql

create function pg_temp.agent(p_role text) returns uuid language sql as $$ select staff_id from app.agent_role where role = p_role $$;
create function pg_temp.op(p_role text, p_op text, p_args jsonb default '{}') returns jsonb language sql as $$ select app.agent_op(md5(p_role) || md5(p_role), p_op, p_args) $$;
create function pg_temp.lists(p_like text) returns text language sql as $$
  select string_agg(r.role, ',' order by r.role) from app.agent_role r where exists (select 1 from app._agent_work(r.role) w where w.source || ' ' || w.ref like p_like) $$;
-- the running item of a role
create function pg_temp.item(p_role text) returns uuid language sql as $$ select id from app.agent_item where role = p_role and status = 'running' $$;
create function pg_temp.act(p_role text, p_tool text, p_args jsonb, p_confirm boolean default false) returns jsonb language sql as $$
  select pg_temp.op(p_role, 'call', jsonb_build_object('id', pg_temp.item(p_role), 'tool', p_tool, 'args', p_args, 'confirm', p_confirm)) $$;
-- queue what waits, keep only the item under test (the rest is queued again by the next sweep), start it
create function pg_temp.start(p_role text, p_like text) returns jsonb language plpgsql as $$
begin
  update app.agent_setting set swept_at = null;
  perform pg_temp.op(p_role, 'sweep');
  delete from app.agent_item where status = 'queued' and not (role = p_role and source || ' ' || source_ref like p_like);
  return pg_temp.op(p_role, 'next');
end $$;

-- ---- every agent is off, and a person cannot switch on one that did not pass the academy
select test.eq('an agent that is off gets nothing', pg_temp.op('sales', 'next') ->> 'error', 'This agent is switched off.');
select test.mk_staff('ag_adm', 'admin');
select test.mk_staff('ag_sal', 'sales');
select test.throws('no switch before the academy is passed', format($$select app.agent_desk_do(%L, 'switch', '{"role":"sales","on":true}')$$, test.id('staff:ag_adm')), 'has not passed its academy');
insert into app.academy_attempt (staff_id, section_id, correct, total, score_bps, passed, answers)
  select r.staff_id, x.section_id, 1, 1, 10000, true, '[0]' from app.agent_role r cross join lateral (select distinct ps.section_id from app.academy_path p join app.academy_path_section ps on ps.path_code = p.code where r.role = any (p.roles)) x;
select test.throws('Sales cannot switch an agent on', format($$select app.agent_desk_do(%L, 'switch', '{"role":"sales","on":true}')$$, test.id('staff:ag_sal')), 'This is for administrators');
select app.agent_desk_do(test.id('staff:ag_adm'), 'switch', jsonb_build_object('role', role, 'on', true)) from app.agent_role;
select test.eq('an Admin switches a trained agent on', (select count(*) from app.agent_role where enabled), 4::bigint);

-- ---- who waits, one of each source, each for one role
insert into app.seller (id, email, name) values (test.id('ag:seller'), 'ag-seller@example.test', 'Ada Agentseller');
insert into app.chat (id, status, waiting_since, created_at, last_at) values (test.id('ag:chat'), 'waiting', now() - interval '20 minutes', now() - interval '25 minutes', now() - interval '20 minutes'),
  (test.id('ag:open'), 'open', null, now() - interval '30 minutes', now() - interval '30 minutes'), (test.id('ag:ok'), 'open', null, now() - interval '30 minutes', now() - interval '30 minutes');
insert into app.chat_message (chat_id, sender, body, source, at) values
  (test.id('ag:chat'), 'visitor', 'Do you buy a cracked iPhone 13?', null, now() - interval '25 minutes'), (test.id('ag:chat'), 'bot', 'I am passing this to a person on our team.', 'handoff', now() - interval '20 minutes'),
  (test.id('ag:open'), 'visitor', 'Hello, is anybody there?', null, now() - interval '30 minutes'),
  (test.id('ag:ok'), 'visitor', 'How long is a quote good for?', null, now() - interval '30 minutes'), (test.id('ag:ok'), 'bot', 'The quote shows its last day.', 'faq', now() - interval '29 minutes');
insert into app.todo (title, priority, source, kind, role, created_at) values ('Answer a waiting chat', 1, 'sale_chat:' || test.id('ag:chat'), 'chat', 'sales', now() - interval '25 minutes');
insert into app.lead (id, kind, name, email, phone, message, created_at) values
  (test.id('ag:ask'), 'contact', 'Quin Question', 'ag-quin@example.test', null, 'Do you buy tablets?', now() - interval '1 hour'),
  (test.id('ag:call'), 'contact', 'Cal Caller', 'ag-cal@example.test', '+15550100191', 'Please call me.', now() - interval '1 hour'),
  (test.id('ag:sell'), 'sell', 'Sel Seller', 'ag-sel@example.test', '+15550100192', 'iPhone 13, good', now() - interval '1 hour'),
  (test.id('ag:fresh'), 'contact', 'Fran Fresh', 'ag-fran@example.test', null, 'Just now', now()),
  (test.id('ag:old'), 'contact', 'Otto Old', 'ag-otto@example.test', null, 'Long ago', now() - interval '20 days');
insert into app.sale (id, code, title, offer_cents, status, seller_id, route, accepted_at, contact) values
  (test.id('ag:sale'), 'BB-AGSALE', 'iPhone 13, 128GB', 21000, 'accepted', test.id('ag:seller'), 'dropoff', now() - interval '1 day', '{"name":"Ada Agentseller","email":"ag-seller@example.test"}');
insert into app.sale_message (sale_id, sender, body, at) values (test.id('ag:sale'), 'seller', 'Can I bring it on January 15 at 2 pm?', now() - interval '30 minutes');
insert into app.todo (title, priority, source, kind, role, created_at) values ('Book the drop-off for BB-AGSALE', 1, 'sale_route:' || test.id('ag:sale'), 'sale', 'intake', now() - interval '1 day'),
  ('Data health: test finding', 2, 'sale_health:test', 'health', 'admin', now() - interval '1 hour'), ('Answer dispute DP-TEST', 1, 'dispute:' || test.id('ag:x'), 'money', 'finance', now() - interval '1 hour'),
  ('Call back a missed caller', 1, 'missed_call:agtest', 'callback', 'sales', now() - interval '1 hour');
select test.eq('a chat handed to a person waits for Sales only', pg_temp.lists('inbox ' || test.id('ag:chat') || '@%'), 'sales');
select test.eq('so does a chat nobody answered', pg_temp.lists('inbox ' || test.id('ag:open') || '@%'), 'sales');
select test.eq('a chat the site answered waits for nobody', pg_temp.lists('inbox ' || test.id('ag:ok') || '@%'), null);
select test.eq('a seller''s message waits for Sales only', pg_temp.lists('inbox ' || test.id('ag:sale') || '@%'), 'sales');
select test.eq('a question from the site waits for Sales only', pg_temp.lists('inbox ' || test.id('ag:ask') || '@%'), 'sales');
select test.eq('a sell request waits for Sales only', pg_temp.lists('inbox ' || test.id('ag:sell') || '@%'), 'sales');
select test.eq('a question with a phone number is a call: no agent', pg_temp.lists('inbox ' || test.id('ag:call') || '@%'), null);
select test.eq('under ten minutes and over fourteen days: no agent', coalesce(pg_temp.lists('inbox ' || test.id('ag:fresh') || '@%'), pg_temp.lists('inbox ' || test.id('ag:old') || '@%')), null);
select test.eq('a drop-off the seller wrote about waits for Intake only', (select string_agg(r.role, ',') from app.agent_role r, app._agent_work(r.role) w, app.todo t where w.source = 'todo' and w.ref = t.id::text and t.source = 'sale_route:' || test.id('ag:sale')), 'intake');
select test.eq('a data finding waits for the Admin agent only', (select string_agg(r.role, ',') from app.agent_role r, app._agent_work(r.role) w, app.todo t where w.source = 'todo' and w.ref = t.id::text and t.source = 'sale_health:test'), 'admin');
select test.eq('a dispute and a call are for people', (select count(*) from app.agent_role r, app._agent_work(r.role) w, app.todo t where w.source = 'todo' and w.ref = t.id::text and (t.source like 'dispute:%' or t.source like 'missed\_call:%')), 0::bigint);
select test.ok('the detail names the record and the tool', (select w.detail like '%' || test.id('ag:chat') || '%chat_get%' from app._agent_work('sales') w where w.ref like test.id('ag:chat') || '@%'));

-- ---- Sales: a chat from start to end
select test.ok('the chat is the next item', pg_temp.start('sales', 'inbox ' || test.id('ag:chat') || '@%') #>> '{item,detail}' like '%' || test.id('ag:chat') || '%');
select test.ok('no answer before the conversation is read', pg_temp.act('sales', 'chat_reply', jsonb_build_object('id', test.id('ag:chat'), 'body', 'Yes, we do.')) ->> 'message' like 'Check our records first: read chat%');
select test.eq('the chat opens', pg_temp.act('sales', 'chat_get', jsonb_build_object('id', test.id('ag:chat'))) #>> '{result,messages,0,body}', 'Do you buy a cracked iPhone 13?');
select test.ok('another person''s chat, not read in this run, gets no message', pg_temp.act('sales', 'chat_reply', jsonb_build_object('id', test.id('ag:open'), 'body', 'Hello, how can we help?')) ->> 'message' like 'You have not read %'
  and not exists (select 1 from app.agent_call c where c.target = test.id('ag:open')::text and c.state in ('preview', 'done')));
select test.ok('a price needs our records too', pg_temp.act('sales', 'chat_reply', jsonb_build_object('id', test.id('ag:chat'), 'body', 'Yes, for $100.')) ->> 'message' like '%records%');
select test.ok('the price table opens', pg_temp.act('sales', 'prices', '{"model":"iphone-13"}') -> 'result' ? 'rows');
select test.ok('a promise we never make is refused', pg_temp.act('sales', 'chat_reply', jsonb_build_object('id', test.id('ag:chat'), 'body', 'Yes, at a guaranteed price.')) ->> 'message' like 'This business never says that%');
select test.ok('so is a long dash, long or short', (select bool_and(pg_temp.act('sales', 'chat_reply', jsonb_build_object('id', test.id('ag:chat'), 'body', 'Yes ' || chr(c) || ' we do.')) ->> 'message' like 'No long dashes%') from unnest(array[8211, 8212]) c));
select test.ok('the answer is previewed', pg_temp.act('sales', 'chat_reply', jsonb_build_object('id', test.id('ag:chat'), 'body', 'Yes, we buy cracked phones. Which storage size is it?')) -> 'preview' = 'true');
select test.eq('and a preview sends nothing', (select count(*) from app.chat_message where chat_id = test.id('ag:chat') and sender = 'staff'), 0::bigint);
select test.eq('confirmed, it is sent', pg_temp.act('sales', 'chat_reply', jsonb_build_object('id', test.id('ag:chat'), 'body', 'Yes, we buy cracked phones. Which storage size is it?'), true) #>> '{result,ok}', 'true');
select test.eq('the item finishes', pg_temp.op('sales', 'finish', jsonb_build_object('id', pg_temp.item('sales'), 'result', 'done', 'summary', 'Answered and asked for the storage size.')) ->> 'status', 'done');
select test.eq('the answer is in the chat', (select body from app.chat_message where chat_id = test.id('ag:chat') and sender = 'staff'), 'Yes, we buy cracked phones. Which storage size is it?');
select test.eq('the visitor sees our team, not an agent', (select app.chat_view(token) #>> '{messages,2,name}' from app.chat where id = test.id('ag:chat')), 'Our team');
select test.ok('the To do is closed and the agent does not hold the chat', (select done_at is not null from app.todo where source = 'sale_chat:' || test.id('ag:chat')) and (select owner_id is null from app.chat where id = test.id('ag:chat')));
select test.eq('and the chat no longer waits', pg_temp.lists('inbox ' || test.id('ag:chat') || '@%'), null);

-- ---- Sales: a question by email, an offer that needs a call first
select pg_temp.start('sales', 'inbox ' || test.id('ag:ask') || '@%');
select pg_temp.act('sales', 'lead_get', jsonb_build_object('id', test.id('ag:ask')));
select pg_temp.act('sales', 'lead_email', jsonb_build_object('lead_id', test.id('ag:ask'), 'body', 'Yes, we buy tablets. Which model do you have?'), c) from (values (false), (true)) x (c);
select test.eq('the person gets our answer by email', (select count(*) from app.notification_outbox where code = 'lead_staff_message' and to_address = 'ag-quin@example.test' and vars ->> 'message' like 'Yes, we buy tablets%'), 1::bigint);
select test.ok('the lead is answered, with the message on it, and stays in the open pool', (select first_reply_at is not null and status = 'contacted' and owner_id is null and claimed_at is null from app.lead where id = test.id('ag:ask')) and exists (select 1 from app.lead_note where lead_id = test.id('ag:ask') and kind = 'email'));
select test.eq('the email is in the same sent log as one from a person', (select count(*) from app.lead_email_sent where lead_id = test.id('ag:ask')::text and staff_id = pg_temp.agent('sales')), 1::bigint);
select test.eq('and no longer waits', pg_temp.lists('inbox ' || test.id('ag:ask') || '@%'), null);
select pg_temp.op('sales', 'finish', jsonb_build_object('id', pg_temp.item('sales'), 'result', 'done', 'summary', 'Answered.'));
select pg_temp.start('sales', 'inbox ' || test.id('ag:sell') || '@%');
select pg_temp.act('sales', 'lead_get', jsonb_build_object('id', test.id('ag:sell')));
select pg_temp.act('sales', 'prices', '{"model":"iphone-13"}');
select pg_temp.act('sales', 'offer_prepare', jsonb_build_object('lead_id', test.id('ag:sell'), 'model', 'iphone-13', 'storage', '128GB', 'condition', 'good'), c) from (values (false), (true)) x (c);
select test.eq('the offer is prepared at the table price, held by nobody', (select status || ' ' || (owner_id is null)::text || ' ' || (offer_cents > 0)::text from app.sale where lead_id = test.id('ag:sell')), 'requested true true');
select pg_temp.act('sales', 'sale_get', jsonb_build_object('id', (select id from app.sale where lead_id = test.id('ag:sell'))));
select test.ok('an offer waits for the call when a phone number was left', pg_temp.act('sales', 'offer_send', jsonb_build_object('id', (select id from app.sale where lead_id = test.id('ag:sell')))) ->> 'message' like 'Call this seller first%');
select test.ok('so does an email', pg_temp.act('sales', 'lead_email', jsonb_build_object('lead_id', test.id('ag:sell'), 'body', 'Your offer is ready for you.')) ->> 'message' like 'Call this seller first%');
select test.ok('a price above the table is not a field', pg_temp.act('sales', 'offer_prepare', jsonb_build_object('lead_id', test.id('ag:sell'), 'unit_cents', 90000)) ->> 'message' like 'There is no "unit_cents" here%');
select pg_temp.op('sales', 'finish', jsonb_build_object('id', pg_temp.item('sales'), 'result', 'hand_back', 'summary', 'Call the seller, the offer is ready.'));
select test.eq('a hand back opens one To do for a person', (select count(*) from app.todo where source like 'agent_handback:sales:' || test.id('ag:sell') || '%' and done_at is null), 1::bigint);
select test.eq('which no agent takes', (select count(*) from app.agent_role r, app._agent_work(r.role) w, app.todo t where w.source = 'todo' and w.ref = t.id::text and t.source like 'agent\_%'), 0::bigint);

-- ---- Sales: the seller's message, whose To do closes with the answer
insert into app.todo (title, priority, source, kind, role) values ('Answer the seller on BB-AGSALE', 1, 'sale_message:' || test.id('ag:sale'), 'sale', 'sales');
select pg_temp.start('sales', 'inbox ' || test.id('ag:sale') || '@%');
select pg_temp.act('sales', 'sale_get', '{"code":"BB-AGSALE"}');
select pg_temp.act('sales', 'sale_message', jsonb_build_object('id', test.id('ag:sale'), 'body', 'Thank you. We are checking that time and confirm it by email.'), c) from (values (false), (true)) x (c);
select test.ok('an answer to a seller goes out as our team and closes its To do', exists (select 1 from app.notification_outbox where code = 'seller_staff_message' and to_address = 'ag-seller@example.test' and vars ->> 'staff_first_name' = 'Our team') and (select done_at is not null from app.todo where source = 'sale_message:' || test.id('ag:sale')));
select test.eq('and the message no longer waits', pg_temp.lists('inbox ' || test.id('ag:sale') || '@%'), null);
select test.ok('an agent cannot close work it may not do', pg_temp.act('sales', 'todos_open', '{}') ? 'result' and pg_temp.act('sales', 'todo_close', jsonb_build_object('id', (select id from app.todo where source = 'missed_call:agtest'))) ->> 'message' like 'That To do is not one you may close%');
select pg_temp.op('sales', 'finish', jsonb_build_object('id', pg_temp.item('sales'), 'result', 'done', 'summary', 'Answered.'));

-- ---- Intake: the drop-off the seller asked for
update app.setting set value = '"100 Example Street, Toronto"' where key = 'dropoff_address_text';
select test.ok('Intake gets the drop-off', pg_temp.start('intake', 'todo ' || (select id from app.todo where source = 'sale_route:' || test.id('ag:sale'))) #>> '{item,detail}' like '%sale id ' || test.id('ag:sale') || '%');
select pg_temp.act('intake', 'sale_get', jsonb_build_object('id', test.id('ag:sale')));
select pg_temp.act('intake', 'dropoff_book', jsonb_build_object('id', test.id('ag:sale'), 'at', to_char(now() + interval '5 days', 'YYYY-MM-DD') || 'T14:00'), c) from (values (false), (true)) x (c);
select test.ok('the drop-off is booked, the seller told and the To do closed', (select status = 'dropoff_booked' and extract(hour from dropoff_at at time zone 'America/Toronto') = 14 from app.sale where id = test.id('ag:sale'))
  and exists (select 1 from app.notification_outbox where code = 'device_dropoff_booked' and to_address = 'ag-seller@example.test') and (select done_at is not null from app.todo where source = 'sale_route:' || test.id('ag:sale')));
select test.ok('Intake has no chat tool', pg_temp.act('intake', 'chat_reply', jsonb_build_object('id', test.id('ag:chat'), 'body', 'Hello there')) ->> 'message' like 'That tool is not one of yours%');
select test.throws('and the door refuses its role as well', format($$select app._agent_door(%L, 'staff_do', 'chat_reply', '{"id":"%s","body":"Hello"}')$$, pg_temp.agent('intake'), test.id('ag:chat')), 'This is for');
select test.eq('Intake finishes', pg_temp.op('intake', 'finish', jsonb_build_object('id', pg_temp.item('intake'), 'result', 'done', 'summary', 'Booked.')) ->> 'status', 'done');

-- ---- Finance: the daily check reminds the seller of what stops the payout
select test.ok('Finance gets its daily check with the sale in it', pg_temp.start('finance', 'routine finance:%') #>> '{item,detail}' like '%detail that must be fixed%');
select test.ok('the open details name the seller', pg_temp.act('finance', 'data_checks', '{}') #>> '{result}' like '%' || test.id('ag:seller') || '%');
select pg_temp.act('finance', 'seller_remind', jsonb_build_object('id', test.id('ag:seller'), 'subject', 'seller'), c) from (values (false), (true)) x (c);
select test.eq('the seller gets one email with what to fix', (select count(*) from app.notification_outbox where code = 'seller_data_check' and to_address = 'ag-seller@example.test'), 1::bigint);
select test.ok('and not a second one the same day', pg_temp.act('finance', 'seller_remind', jsonb_build_object('id', test.id('ag:sale'), 'subject', 'sale')) ->> 'message' like 'A reminder went out%');
insert into app.todo (id, title, priority, source, kind, role) values (test.id('ag:paytodo'), 'Pay the seller of BB-AGSALE', 1, 'payout_awx:' || test.id('ag:sale'), 'money', 'finance');
select test.eq('no agent takes a To do about a payout', (select count(*) from app.agent_role r, app.todo t where t.id = test.id('ag:paytodo') and app._agent_todo_ok(t, r.role)), 0::bigint);
select test.eq('no Finance tool moves money', (select count(*) from app.agent_tool where role = 'finance' and call like '%\_do' and name ~ '(payout|identity|imei|ledger)'), 0::bigint);
select pg_temp.act('finance', 'todo_add', '{"title":"Call the seller of BB-AGSALE about the payout details","detail":"Reminded today."}', c) from (values (false), (true)) x (c);
select test.ok('a To do of an agent is for the team', (select assignee is null and source = 'agent_note' and role is null from app.todo where title = 'Call the seller of BB-AGSALE about the payout details'));
select test.eq('Finance finishes', pg_temp.op('finance', 'finish', jsonb_build_object('id', pg_temp.item('finance'), 'result', 'done', 'summary', 'One reminder sent.')) ->> 'status', 'done');

-- ---- Admin: looks, prepares, changes nothing
select pg_temp.start('admin', 'todo ' || (select id from app.todo where source = 'sale_health:test'));
select test.ok('the Admin agent reads the health page', pg_temp.act('admin', 'site_health', '{}') -> 'result' ? 'checks');
select test.ok('it previews a To do', pg_temp.act('admin', 'todo_add', '{"title":"Fix the test finding","detail":"One record."}') -> 'preview' = 'true');
select test.ok('and can never confirm it', pg_temp.act('admin', 'todo_add', '{"title":"Fix the test finding","detail":"One record."}', true) ->> 'message' like 'This agent can only preview%' and not exists (select 1 from app.todo where title = 'Fix the test finding'));
select test.eq('it hands back', pg_temp.op('admin', 'finish', jsonb_build_object('id', pg_temp.item('admin'), 'result', 'hand_back', 'summary', 'A person must fix one record.')) ->> 'status', 'handed_back');

-- ---- an agent's account is not a person
select app.lead_capture('{"kind":"contact","name":"Nia New","email":"ag-nia@example.test","message":"Hello"}');
select app.notify_staff('staff_chat_waiting', array['sales', 'intake', 'finance'], '{"chat_id":"00000000-0000-0000-0000-000000000000","first_line":"Hello","why":"A test"}', 'Agent test alert', '/staff');
select test.eq('no alert and no mail for an agent', (select count(*) from app.alert a where app.staff_is_agent(a.staff_id)) + (select count(*) from app.notification_outbox where to_address like '%@agents.invalid'), 0::bigint);
-- the daily jobs run once and are rolled back
create function pg_temp.daily_jobs() returns text language plpgsql as $$
declare n bigint;
begin
  update app.staff set created_at = now() - interval '60 days' where app.staff_is_agent(id);
  update app.setting set value = '"2020-01-01"' where key = 'staff_inactive_grace_from';
  perform app.staff_inactivity_run(), app.academy_nudge_run(), app.digests_send();
  select (select count(*) from app.staff where app.staff_is_agent(id) and (suspended_at is not null or inactive_warned_at is not null)) + (select count(*) from app.notification_outbox where to_address like '%@agents.invalid') into n;
  raise exception using errcode = 'AGTST', message = n::text;
exception when sqlstate 'AGTST' then return sqlerrm;
end $$;
select test.eq('an agent is not suspended, reminded or sent a digest', pg_temp.daily_jobs(), '0');
select test.throws('a lead cannot be given to an agent', format($$select app.door(%L, 'aal2', 'admin_do', 'lead_assign', '{"id":"%s","staff_id":"%s"}')$$, test.id('staff:ag_adm'), test.id('ag:call'), pg_temp.agent('sales')), 'An agent cannot hold a record');
select test.throws('nor a To do', format($$select app.door(%L, 'aal2', 'admin_do', 'todo_assign', '{"id":"%s","staff_id":"%s"}')$$, test.id('staff:ag_adm'), (select id from app.todo where source = 'missed_call:agtest'), pg_temp.agent('sales')), 'Ask an agent on the Agents page');
select test.eq('no agent in the lists of people', (select count(*) from (select app.door(test.id('staff:ag_adm'), 'aal2', 'admin_read', x)::text as t from unnest(array['staff_list', 'staff_access', 'kpi_board']) x union all select app.learn_admin(test.id('staff:ag_adm'))::text union all select app.internal_list('staff', 200, null, null, '{}')::text) q where q.t like '%Agent: %'), 0::bigint);

-- ---- the Agents page
select test.eq('Admin sees every agent', jsonb_array_length(app.agent_overview(test.id('staff:ag_adm')) -> 'roles'), 4);
select test.eq('Sales see their own', (select string_agg(x ->> 'role', ',') from jsonb_array_elements(app.agent_overview(test.id('staff:ag_sal')) -> 'roles') x), 'sales');
select test.ok('Sales ask their agent', (app.agent_desk_do(test.id('staff:ag_sal'), 'ask', '{"role":"sales","title":"Look up BB-AGSALE"}') ->> 'number') like 'AG-%');
select test.throws('but not another role''s', format($$select app.agent_desk_do(%L, 'ask', '{"role":"finance","title":"Look up BB-AGSALE"}')$$, test.id('staff:ag_sal')), 'your own role');
select test.eq('the server role reaches no table and no helper of the agents', (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'app' and c.relname like 'agent\_%' and c.relkind = 'r' and has_table_privilege('service_role', c.oid, 'select'))
  + (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname like '\_agent\_%' and has_function_privilege('service_role', p.oid, 'execute')), 0::bigint);
-- the mail this file queued goes, so the smoke test's own mail is not behind it in the queue
delete from app.notification_outbox where status = 'queued' and created_at >= current_setting('agents.began')::timestamptz;
-- leave every agent off and the drop-off address empty, as a new site has them
update app.setting set value = '""' where key = 'dropoff_address_text';
update app.agent_role set enabled = false;
update app.agent_item set status = 'cancelled', finished_at = now() where status in ('queued', 'running');
