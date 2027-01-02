-- Five agents (platform REQ-162): every wait has exactly one holder before and after the new agents are on, every task of the agents before has
-- one, and what this business wrote itself: who wants to work with us, whose number calls, our figures, and the work of Growth and the Admin desk.
select test.suite('five agents');
set app.agent_waits_now = 'on';
create or replace function app._agent_by_day(p_now timestamptz default now()) returns boolean language sql stable set search_path = pg_catalog, pg_temp as $f$ select true $f$;
select app._agent_setup_make((select jsonb_object_agg(role, md5(role) || md5(role)) from app.agent_role));
insert into app.academy_attempt (staff_id, section_id, correct, total, score_bps, passed, answers)
  select distinct r.staff_id, ps.section_id, 1, 1, 10000, true, '[]'::jsonb from app.agent_role r join app.academy_path p on app._agent_staff_role(r.role) = any (p.roles) join app.academy_path_section ps on ps.path_code = p.code;
update app.agent_role set enabled = false, max_per_day = 500, max_per_hour = 120 where true;
update app.agent_item set status = 'cancelled' where status in ('queued', 'running');
update app.todo set done_at = now() where done_at is null;
update app.lead set status = 'lost' where status in ('new', 'contacted', 'qualified', 'quoted');
update app.chat set status = 'closed', closed_at = now() where status <> 'closed';
insert into app.inbox_state (conv, answered_at) select distinct 'sale:' || sale_id, now() from app.sale_message where sender = 'seller' on conflict (conv) do update set answered_at = now();
select app._agent_switch(r, true) from unnest(array['sales', 'intake', 'finance']) r;
create function pg_temp.op(p_role text, p_op text, p jsonb default '{}') returns jsonb language sql as $$ select app.agent_op((select md5(g.k) || md5(g.k) from (select coalesce(gone_to, role) as k from app.agent_role where role = p_role) g), p_op, p) $$;
create function pg_temp.use(p_role text, p_item text, p_tool text, p_args jsonb, p_yes boolean default false) returns jsonb language sql as $$ select pg_temp.op(p_role, 'call', jsonb_build_object('id', p_item, 'tool', p_tool, 'args', p_args, 'confirm', p_yes)) $$;
create function pg_temp.msg(p_role text, p_item text, p_tool text, p_args jsonb, p_yes boolean default false) returns text language sql as $$ select coalesce(r ->> 'message', case when r ? 'result' then 'done' else r::text end) from (select pg_temp.use(p_role, p_item, p_tool, p_args, p_yes) as r) x $$;
create function pg_temp.item(p_role text, p_source text, p_ref text default null, p_detail text default 'x', p_kind text default 'staff') returns text language plpgsql as $$
declare v uuid; begin
  update app.agent_item set status = 'cancelled' where status in ('queued', 'running');
  insert into app.agent_item (role, source, source_ref, title, detail, kind, status, claimed_at) values (p_role, p_source, p_ref, 'Five check', p_detail, p_kind, 'running', now()) returning id into v; return v::text; end $$;
-- preview, then yes: 'done', or the first refusal
create function pg_temp.does(p_role text, p_item text, p_tool text, p_args jsonb) returns text language plpgsql as $$
declare r jsonb := pg_temp.use(p_role, p_item, p_tool, p_args); begin
  if r -> 'preview' = 'true' then r := pg_temp.use(p_role, p_item, p_tool, p_args, true); end if;
  return coalesce(r ->> 'message', case when r ? 'result' then 'done' else r::text end); end $$;

-- ---------------------------------------------------------------- one waiting thing of every kind
-- Finance has its own item for a sale with a wrong payout detail, so rows 14 and 15 look at the end of the reference as well.
update app.setting set value = '"1 Example Street, Toronto"' where key = 'dropoff_address_text';
select test.mk_staff('f5-adm', 'admin') as adm \gset
select test.mk_staff('f5-sal', 'sales') as sal \gset
insert into app.seller (id, email, name, phone) values (test.id('f5-on'), 'olga@five-on.example', 'Olga On', '+16475550152'), (test.id('f5-past'), 'pete@five-past.example', 'Pete Past', '+16475550153');
insert into app.sale (id, code, title, offer_cents, status, kind, seller_id, contact, route, offered_at, expires_at, accepted_at, received_at, final_offer_at, final_cents, paid_at, created_at) values
  (test.id('f5-s-off'), 'BB-FVAFF1', 'iPhone 13, 128GB', 21000, 'offered', 'online', null, '{"name":"Oz Offer","email":"oz@five-offer.example","phone":"+16475550151"}', null, now() - interval '5 days', now() + interval '1 day', null, null, null, null, null, now() - interval '5 days'),
  (test.id('f5-s-end'), 'BB-FVEND1', 'iPhone 13, 128GB', 21000, 'offered', 'online', null, '{"name":"Ed Ends","email":"ed@five-ends.example"}', null, now() - interval '5 days', now() + interval '1 day', null, null, null, null, null, now() - interval '5 days'),
  (test.id('f5-s-on'), 'BB-FVANN1', 'iPhone 13, 128GB', 21000, 'accepted', 'online', test.id('f5-on'), '{"name":"Olga On","email":"olga@five-on.example"}', 'dropoff', now() - interval '5 days', null, now() - interval '3 days', null, null, null, null, now() - interval '5 days'),
  (test.id('f5-s-bench'), 'BB-FVBEN1', 'iPhone 13, 128GB', 21000, 'received', 'online', null, '{"name":"Bea Bench","email":"bea@five-bench.example"}', null, now() - interval '9 days', null, now() - interval '8 days', now() - interval '3 days', null, null, null, now() - interval '9 days'),
  (test.id('f5-s-fin'), 'BB-FVFVN1', 'iPhone 13, 128GB', 21000, 'final_offer_sent', 'online', null, '{"name":"Fay Final","email":"fay@five-final.example"}', null, now() - interval '9 days', null, now() - interval '8 days', now() - interval '5 days', now() - interval '3 days', 18000, null, now() - interval '9 days'),
  (test.id('f5-s-past'), 'BB-FVPAS1', 'iPhone 13, 128GB', 21000, 'paid_out', 'online', test.id('f5-past'), '{"name":"Pete Past","email":"pete@five-past.example"}', null, now() - interval '40 days', null, now() - interval '39 days', now() - interval '36 days', null, 21000, now() - interval '35 days', now() - interval '40 days');
insert into app.sale_message (sale_id, sender, body, at) values (test.id('f5-s-off'), 'seller', 'Does the offer include the charger?', now() - interval '30 minutes'), (test.id('f5-s-on'), 'seller', 'Can I bring it on Tuesday at 2 pm?', now() - interval '30 minutes'),
  (test.id('f5-s-past'), 'seller', 'Do you also buy tablets?', now() - interval '30 minutes');
insert into app.chat (id, status, waiting_since, email, created_at, last_at) select test.id('f5-' || k), 'waiting', now() - interval '20 minutes', e, now() - interval '25 minutes', now() - interval '20 minutes' from (values ('visit', 'vi@five-visit.example'), ('nomail', null), ('asks', 'OZ@five-offer.example'), ('client', 'Olga@five-on.example')) v(k, e);
insert into app.chat_message (chat_id, sender, body, at) select test.id('f5-' || k), 'visitor', 'How long does it take?', now() - interval '20 minutes' from unnest(array['visit', 'nomail', 'asks', 'client']) k;
insert into app.lead (id, kind, name, email, phone, company, message, created_at) values (test.id('f5-l-ask'), 'contact', 'Ava Asks', 'ava@five-asks.example', null, null, 'Do you buy tablets?', now() - interval '1 hour'), (test.id('f5-l-sell'), 'sell', 'Sam Sells', 'sam@five-sells.example', null, null, 'iPhone 13', now() - interval '1 hour'),
  (test.id('f5-l-bulk'), 'bulk', 'Bo Bulk', 'bo@five-bulk.example', null, 'Five Bulk', 'We have forty laptops', now() - interval '1 hour'), (test.id('f5-l-shop'), 'partner', 'Shay Shop', 'shay@five-shop.example', null, 'Five Shop', 'We repair phones and want to work with you', now() - interval '1 hour'),
  (test.id('f5-l-call'), 'contact', 'Cal Calls', 'cal@five-calls.example', '+16475550154', null, 'Please call me', now() - interval '1 hour');
insert into app.identity_check (id, sale_id, seller_id, status, created_at) select test.id('f5-idc'), test.id('f5-s-on'), test.id('f5-on'), 'pending', now() - interval '1 hour';
insert into app.todo (id, title, priority, source, kind, role, created_at) values (test.id('f5-route'), 'Book the drop-off', 1, 'sale_route:' || test.id('f5-s-on'), 'sale', 'intake', now() - interval '1 day'), (test.id('f5-health'), 'Data health: five', 2, 'sale_health:five', 'health', 'admin', now() - interval '1 hour'),
  (test.id('f5-bug'), 'A bug report', 2, 'bug:five', 'bug', 'admin', now() - interval '1 hour'), (test.id('f5-crash'), 'A page stopped', 2, 'crash:five', 'bug', 'admin', now() - interval '1 hour'), (test.id('f5-heal'), 'A fix stopped', 2, 'heal:five', 'health', 'admin', now() - interval '1 hour');
delete from app.site_check where name = 'five_check';
insert into app.site_check (code, name, ok, since) values ('five_check', 'five_check', false, now() - interval '1 hour');

-- every kind of work there was before this release, who had it, and who has it now: before support is on, and after
create temp view f5_work as select r.role, coalesce(r.gone_to, r.role) as agent, w.* from app.agent_role r cross join lateral app._agent_work_for(r.role) w where r.split_from is null or r.enabled;
create function pg_temp.who(p_like text) returns text language sql as $$ select coalesce(string_agg(agent || case when agent <> role then ' (' || role || ')' else '' end, ', ' order by role), 'nobody') from f5_work where ref like p_like $$;
create temp table f5_tasks (n integer, what text, needle text, before text, after text);
insert into f5_tasks values
  (1, 'a visitor in the chat', test.id('f5-visit') || '@%', 'sales', 'sales'), (2, 'a chat with no email', test.id('f5-nomail') || '@%', 'sales', 'sales'), (3, 'somebody with an open offer, in the chat', test.id('f5-asks') || '@%', 'sales', 'sales'),
  (4, 'a seller whose offer is accepted, in the chat', test.id('f5-client') || '@%', 'sales', 'support'), (5, 'a message on an open offer', test.id('f5-s-off') || '@%', 'sales', 'sales'), (6, 'a message on an accepted sale', test.id('f5-s-on') || '@%', 'sales', 'support'),
  (7, 'a message of a seller who was paid', test.id('f5-s-past') || '@%', 'sales', 'support'), (8, 'a question from the site', test.id('f5-l-ask') || '@%', 'sales', 'sales'), (9, 'a sell request', test.id('f5-l-sell') || '@%', 'sales', 'sales'),
  (10, 'a business with a list', test.id('f5-l-bulk') || '@%', 'sales', 'sales'), (11, 'a shop that wants to work with us', test.id('f5-l-shop') || '@%', 'sales', 'sales'), (12, 'a question with a phone number: a person calls', test.id('f5-l-call') || '@%', 'nobody', 'nobody'),
  (13, 'an offer that ends soon', 'sale:' || test.id('f5-s-end') || '@%', 'sales', 'sales'), (14, 'a final offer with no answer', 'sale:' || test.id('f5-s-fin') || '@__________%', 'sales', 'sales'), (15, 'a device on the bench too long', 'sale:' || test.id('f5-s-bench') || '@%:%', 'intake', 'intake'),
  (16, 'a drop-off the seller wrote about', test.id('f5-route')::text, 'intake', 'intake'), (17, 'a sale whose payout has a wrong detail', 'sale:' || test.id('f5-s-on') || '@%', 'finance', 'finance'), (18, 'IDs that wait', 'finance:%', 'finance', 'finance'),
  (19, 'a data finding', test.id('f5-health')::text, 'intake (admin)', 'intake (admin)'), (20, 'a bug report', test.id('f5-bug')::text, 'intake (admin)', 'intake (admin)'), (21, 'a page that stopped', test.id('f5-crash')::text, 'intake (admin)', 'intake (admin)'),
  (22, 'a repair that stopped', test.id('f5-heal')::text, 'intake (admin)', 'intake (admin)'), (23, 'site checks, late payouts and sales that stopped', 'admin:%', 'intake (admin)', 'intake (admin)');
select test.eq('before support is on: ' || what, pg_temp.who(needle), before) from f5_tasks order by n;
select test.eq('no wait has two holders', (select count(*) from (select 1 from f5_work group by source, ref having count(*) > 1) x), 0::bigint);
select app._agent_switch(r, true) from unnest(array['support', 'growth']) r;
select test.eq('with support on: ' || what, pg_temp.who(needle), after) from f5_tasks order by n;
select test.eq('and still no wait has two holders', (select count(*) from (select 1 from f5_work group by source, ref having count(*) > 1) x), 0::bigint);
select test.eq('every wait and To do was on that list', (select string_agg(distinct w.kind, ', ') from f5_work w where w.source <> 'routine' and not exists (select 1 from f5_tasks t where w.ref like t.needle)), null);
select test.eq('a follow-up is for Sales', (select string_agg(distinct r.role, ',') from app.agent_role r cross join lateral app._agent_follow_work(r.role) w where r.role <> 'sales'), null);
select test.ok('a shop gets the follow-ups too', (select pg_get_functiondef('app._agent_follow_ok(app.lead)'::regprocedure) !~ 'partner'));

-- ---------------------------------------------------------------- the sweep gives a seller to support, and a typed email opens no sale
delete from app.agent_item where status = 'cancelled' and not exists (select 1 from app.agent_call c where c.item_id = agent_item.id);
update app.agent_setting set swept_at = null;
update app.sale_message set at = now() - interval '61 days' where sale_id = test.id('f5-s-on'); -- one open item a person: here only the chat waits
select pg_temp.op('sales', 'sweep');
select test.eq('the chat of a seller is queued for support alone', (select string_agg(role, ',') from app.agent_item where source_ref like test.id('f5-client') || '@%' and status = 'queued'), 'support');
update app.agent_item set status = 'cancelled' where status = 'queued' and source_ref not like test.id('f5-client') || '@%';
select pg_temp.op('support', 'next') -> 'item' ->> 'id' as it \gset
select test.ok('an email somebody typed opens no sale', pg_temp.use('support', :'it', 'sale_get', jsonb_build_object('id', test.id('f5-s-on')))::text ~ 'another contact');
select pg_temp.use('support', :'it', 'chat_get', jsonb_build_object('id', test.id('f5-client'))), pg_temp.use('support', :'it', 'business_facts', '{}');
select test.ok('refused: ' || b, pg_temp.use('support', :'it', 'chat_reply', jsonb_build_object('id', test.id('f5-client'), 'body', b)) ->> 'refused' = 'true') from unnest(array['Please do not sign yet, we look at it first.', 'The mailing label is free for you.', 'Your payout was sent.', 'We can pay you more for the next one.']) b;
select test.ok('the plain answer passes', pg_temp.msg('support', :'it', 'chat_reply', jsonb_build_object('id', test.id('f5-client'), 'body', 'Your sale page shows each step. Open it from the link in our emails and write to us there.')) ~ 'Nothing changed yet');
select test.ok('somebody with one more device can go to Sales', pg_temp.use('support', :'it', 'pass_to', '{"to":"sales","why":"They want to sell one more phone"}')::text ~ 'They have it now');
select test.eq('with the same chat', (select string_agg(role || ' ' || passes, ',') from app.agent_item where source_ref like test.id('f5-client') || '@%' and status = 'queued'), 'sales 1');
select test.eq('the fixed words go out by the right tool for the new kinds', (select string_agg(h.tool, ',' order by k.kind) from unnest(array['client_chat', 'sale']) k (kind), lateral app._agent_hold_call(jsonb_populate_record(null::app.agent_item, jsonb_build_object('kind', k.kind, 'source_ref', test.id('f5-client') || '@1'))) h), 'chat_reply,sale_message');
select test.eq('and a To do about them opens the record', (select string_agg(split_part(app._agent_url(k, test.id('f5-client') || '@1'), test.id('f5-client')::text, 1), ' ' order by k) from unnest(array['client_chat', 'sale']) k), '/staff/inbox?c=chat: /staff/sales/');

-- each tool of support that does something, once
update app.sale_message set at = now() - interval '40 minutes' where sale_id = test.id('f5-s-on');
select pg_temp.item('support', 'inbox', test.id('f5-s-on') || '@1', 'The seller wrote', 'sale') as it \gset
select pg_temp.use('support', :'it', 'sale_get', jsonb_build_object('id', test.id('f5-s-on'))), pg_temp.use('support', :'it', 'business_facts', '{}');
select test.eq('support does: ' || tool, pg_temp.does('support', :'it', tool, a), 'done') from (values (1, 'dropoff_book', jsonb_build_object('id', test.id('f5-s-on'), 'at', to_char(now() + interval '5 days', 'YYYY-MM-DD') || 'T14:00')), (2, 'sale_note', jsonb_build_object('id', test.id('f5-s-on'), 'body', 'Booked the time they wrote.')),
  (3, 'sale_message', jsonb_build_object('id', test.id('f5-s-on'), 'body', 'Your time is booked. Put the packing slip in the box and sign out of your account first.')), (4, 'todo_add', '{"title":"Five: keep the counter open","detail":"One drop-off."}')) v(n, tool, a) order by n;
select pg_temp.item('support', 'inbox', test.id('f5-visit') || '@1', 'A chat', 'client_chat') as it \gset
select pg_temp.use('support', :'it', 'chat_get', jsonb_build_object('id', test.id('f5-visit'))), pg_temp.use('support', :'it', 'business_facts', '{}');
select test.eq('support does: ' || tool, pg_temp.does('support', :'it', tool, a), 'done') from (values (1, 'chat_reply', jsonb_build_object('id', test.id('f5-visit'), 'body', 'Our sale page shows each step. Open it from the link in our emails.')), (2, 'chat_close', jsonb_build_object('id', test.id('f5-visit')))) v(n, tool, a) order by n;
select pg_temp.item('support', 'inbox', test.id('f5-l-ask') || '@1', 'A question', 'lead_contact') as it \gset
select pg_temp.use('support', :'it', 'lead_get', jsonb_build_object('id', test.id('f5-l-ask'))), pg_temp.use('support', :'it', 'business_facts', '{}');
select test.eq('support does: ' || tool, pg_temp.does('support', :'it', tool, a), 'done') from (values (1, 'lead_note', jsonb_build_object('id', test.id('f5-l-ask'), 'body', 'Asked about tablets.')), (2, 'lead_email', jsonb_build_object('lead_id', test.id('f5-l-ask'), 'body', 'Yes, we buy tablets. Which model do you have?'))) v(n, tool, a) order by n;

-- ---------------------------------------------------------------- who wants to work with us
select test.eq('a company that sells us its devices is a seller, a shop is not', (select string_agg(coalesce(app._agent_supply(l), 'seller'), ' | ' order by l.name) from app.lead l where l.id in (test.id('f5-l-sell'), test.id('f5-l-bulk'), test.id('f5-l-shop'))), 'seller | seller | a shop that wants to work with us');
select test.eq('so only the shop''s item says they want to work with us', (select string_agg(w.ref, ',') from app._agent_work_of('sales') w where w.detail ~ 'want to work with us: '), (select string_agg(w.ref, ',') from app._agent_work_of('sales') w where w.ref like test.id('f5-l-shop') || '@%'));
select pg_temp.item('sales', 'inbox', test.id('f5-l-shop') || '@1', 'x', 'lead_partner') as it \gset
select pg_temp.use('sales', :'it', 'lead_get', jsonb_build_object('id', test.id('f5-l-shop'))), pg_temp.use('sales', :'it', 'business_facts', '{}');
select test.eq('a shop gets its first answer from Sales', pg_temp.does('sales', :'it', 'lead_email', jsonb_build_object('lead_id', test.id('f5-l-shop'), 'body', 'Thanks for writing. What do you do with devices, and how many pass through your shop in a month?')), 'done');

-- ---------------------------------------------------------------- whose number is this, after a call
select test.eq('a call from ' || what, (select c.role || ' ' || c.conv || ' ' || coalesce(substring(c.words from 'id ([0-9a-f-]{36})'), '') from app._agent_call_who(phone) c), want) from (values
  ('somebody with an accepted offer', '+16475550152', 'support ' || test.id('f5-s-on') || ' ' || test.id('f5-s-on')), ('somebody with an open offer', '+16475550151', 'sales ' || test.id('f5-s-off') || ' ' || test.id('f5-s-off')),
  ('somebody who was paid', '+16475550153', 'support ' || test.id('f5-s-past') || ' ' || test.id('f5-s-past')), ('somebody who asked us something', '+16475550154', 'sales ' || test.id('f5-l-call') || ' ' || test.id('f5-l-call')), ('a number we do not know', '+16475550159', null)) v(what, phone, want);
select pg_temp.item('sales', 'staff') as it \gset
select app._agent_call_steps(jsonb_build_object('event_id', test.id('f5-ev'), 'phone', '+16475550151', 'ended_at', now() - interval '5 minutes', 'summary', 'They asked if the charger is needed.', 'steps', jsonb_build_array('Send the offer link again'))) ->> 'taken' as taken \gset
select test.eq('the steps of a call become one item of that agent', :'taken' || (select string_agg(' ' || role || ' ' || about_ref, ',') from app.agent_item where source_ref = 'call:' || test.id('f5-ev')), 'true sales ' || test.id('f5-s-off'));
select test.eq('a number we do not know stays with people', app._agent_call_steps(jsonb_build_object('event_id', test.id('f5-ev2'), 'phone', '+16475550159', 'ended_at', now(), 'summary', 'They asked about phones.')) ->> 'why', 'unknown');

-- ---------------------------------------------------------------- the Admin desk does its plain tasks
select test.eq('what the desk does and what it only prepares', (select string_agg(tool, ',' order by tool) filter (where not coalesce(preview, true)) || ' | ' || coalesce(string_agg(tool, ',' order by tool) filter (where coalesce(preview, true)), 'nothing') from app.agent_tool where role = 'admin' and call like '%\_do'),
  'bug_update,lead_assign,lead_note,sale_note,todo_add,todo_close,todo_later | nothing');
insert into app.todo (id, title, priority, source, kind, role) values (test.id('f5-t1'), 'Five: answer the chat', 2, 'sale_chat:' || test.id('f5-asks'), 'chat', 'sales'), (test.id('f5-t2'), 'Five: answer the email', 2, 'reply_unanswered:chat:' || test.id('f5-visit'), 'chat', 'sales');
select app.door(:'sal', 'aal2', 'staff_do', 'bug_report', '{"happened":"The five page stays empty after I press the button.","severity":"annoying","page_path":"/staff/leads","portal":"staff"}') ->> 'number' as bug \gset
select pg_temp.item('admin', 'staff', null, 'Look around') as it \gset
select pg_temp.use('admin', :'it', t, a) from (values ('todo_get', jsonb_build_object('id', test.id('f5-t1'))), ('todo_get', jsonb_build_object('id', test.id('f5-t2'))), ('todo_get', jsonb_build_object('id', test.id('f5-health'))), ('bug_reports', jsonb_build_object('id', :'bug')), ('lead_get', jsonb_build_object('id', test.id('f5-l-sell'))), ('sale_get', jsonb_build_object('id', test.id('f5-s-fin'))), ('team_member', jsonb_build_object('id', :'sal'))) v(t, a);
-- a To do about somebody who waits stays open until the answer is on our record, and "we come back to you" is none
select test.ok('nobody answered this chat, so its To do is not closed or put off: ' || tool, pg_temp.does('admin', :'it', tool, a) ~ 'no answer from us yet') from (values ('todo_close', jsonb_build_object('id', test.id('f5-t1'))), ('todo_later', jsonb_build_object('id', test.id('f5-t1'), 'days', 2))) v(tool, a);
create function pg_temp.answered(p_source text) returns boolean language sql as $$ select app._agent_todo_answered(jsonb_populate_record(null::app.todo, jsonb_build_object('source', p_source))) $$;
insert into app.chat_message (chat_id, sender, body) values (test.id('f5-asks'), 'staff', app._agent_hold_text()); update app.chat set status = 'open' where id = test.id('f5-asks');
insert into app.sale_message (sale_id, sender, body, at) values (test.id('f5-s-off'), 'staff', app._agent_hold_text(), now());
select test.eq('not answered: ' || s, pg_temp.answered(s), false) from unnest(array['sale_chat:' || test.id('f5-asks'), 'reply_unanswered:chat:' || test.id('f5-asks'), 'sale_message:' || test.id('f5-s-off'), 'lead_unanswered:' || test.id('f5-l-sell'), 'sale_chat:' || test.id('f5-none'), 'reply_unanswered:mail:1']) s;
insert into app.chat_message (chat_id, sender, body) values (test.id('f5-asks'), 'staff', 'Yes, the offer is for the phone alone.');
insert into app.sale_message (sale_id, sender, body, at) values (test.id('f5-s-off'), 'staff', 'The offer is for the phone alone.', clock_timestamp() + interval '1 second');
update app.lead set first_reply_at = now() where id = test.id('f5-l-sell');
select test.eq('answered: ' || s, pg_temp.answered(s), true) from unnest(array['sale_chat:' || test.id('f5-asks'), 'reply_unanswered:chat:' || test.id('f5-asks'), 'sale_message:' || test.id('f5-s-off'), 'lead_unanswered:' || test.id('f5-l-sell')]) s;
select test.ok('a To do about something else has no such question', pg_temp.answered('sale_health:five') is null);
select test.ok('the desk never calls a bug ' || st, pg_temp.does('admin', :'it', 'bug_update', jsonb_build_object('id', :'bug', 'status', st, 'note', 'I think this one is settled.')) <> 'done' and (select status = 'new' from app.bug_report where 'BR-' || number = :'bug')) from unnest(array['fixed', 'wont_fix']) st;
select test.eq('the desk does: ' || tool, pg_temp.does('admin', :'it', tool, a), 'done') from (values (1, 'todo_close', jsonb_build_object('id', test.id('f5-t1'))), (2, 'todo_later', jsonb_build_object('id', test.id('f5-t2'), 'days', 2)), (3, 'todo_add', '{"title":"Five: look at the shelf","detail":"One box."}'), (4, 'lead_note', jsonb_build_object('id', test.id('f5-l-sell'), 'body', 'Seen.')),
  (5, 'sale_note', jsonb_build_object('id', test.id('f5-s-fin'), 'body', 'Seen.')), (6, 'bug_update', jsonb_build_object('id', :'bug', 'status', 'triaged', 'note', 'Seen on a narrow screen as well.')), (7, 'lead_assign', jsonb_build_object('id', test.id('f5-l-sell'), 'staff_id', :'sal'))) v(n, tool, a) order by n;
select test.ok('a To do that only an Admin settles is refused', pg_temp.msg('admin', :'it', 'todo_close', jsonb_build_object('id', test.id('f5-health'))) ~ 'Only an Admin' and (select done_at is null from app.todo where id = test.id('f5-health')));
select test.eq('the lead has its person', (select owner_id from app.lead where id = test.id('f5-l-sell')), :'sal'::uuid);

-- ---------------------------------------------------------------- Growth: at most one new item of each kind a week, drafts and To dos only
update app.setting set value = '3' where key = 'review_request_days';
insert into app.social_plan_post (id, month, channel, day, pillar, format, caption, status) select test.id('f5-p' || n), date_trunc('month', d)::date, 'fivech' || chr(96 + n), d, 'Old phones', 'photo', 'The first words of this post are weak.', case n when 1 then 'draft' else 'approved' end from (select app.today_toronto() as d) x, generate_series(1, 2) n;
delete from app.seo_draft where status = 'written';
insert into app.gsc_rewrite_queue (ref, path, reason, impressions, queued_day) values ('/worth/five', '/worth/five', 'low_ctr', 900000, current_date);
create temp table f5_growth as select * from app._agent_work('growth');
select test.ok('each item comes once a week', not exists (select 1 from f5_growth where ref <> kind || ':' || to_char(app.today_toronto(), 'IYYY-IW')) and (select count(*) = count(distinct ref) from f5_growth));
select test.eq('on its day, from eight', (select count(*) from f5_growth), (select case when extract(hour from d) < 8 then 0 else least(extract(isodow from d), 4) end from (select now() at time zone 'America/Toronto' as d) x)::bigint);
select test.ok('the page item names the page', (select detail ~ '/worth/five' from f5_growth where kind = 'page_words')) where exists (select 1 from f5_growth where kind = 'page_words');
select test.ok('the review item names the sale nobody asked about', (select detail ~ 'BB-FVPAS1' from f5_growth where kind = 'review_asks')) where exists (select 1 from f5_growth where kind = 'review_asks');
insert into app.seo_draft (id, kind, target, facts, body, status, source) values (test.id('f5-d1'), 'model_intro', 'five-phone', '{"name":"Five phone"}', 'This is a phone. It is a good phone to sell to us.', 'written', 'facts'), (test.id('f5-d2'), 'model_intro', 'five-tablet', '{"name":"Five tablet"}', 'This is a tablet. It is a good tablet to sell to us.', 'approved', 'facts');
select test.ok('openings that wait go first', (select detail like '1 openings wait%' from app._agent_work('growth') where kind = 'page_words')) where exists (select 1 from f5_growth where kind = 'page_words');
select pg_temp.item('growth', 'routine', 'social:x') as it \gset
select test.ok('Growth reads: ' || t, pg_temp.use('growth', :'it', t, a) ? 'result') from (values ('social_posts', '{}'::jsonb), ('page_drafts', '{}'), ('search_figures', '{}'), ('campaigns', '{}'), ('leads_figures', '{"range":"7"}'), ('todos_open', '{}'), ('business_facts', '{}')) v(t, a);
select test.ok('and never the account behind the search figures', pg_temp.use('growth', :'it', 'search_figures', '{}')::text !~ 'account_email');
select pg_temp.use('growth', :'it', 'social_post', jsonb_build_object('id', test.id('f5-p' || n))), pg_temp.use('growth', :'it', 'page_draft', jsonb_build_object('id', test.id('f5-d' || n))) from generate_series(1, 2) n;
create function pg_temp.words(p_item text, p_tool text, p_id text, p_text text) returns text language sql as $$ select pg_temp.msg('growth', p_item, p_tool, jsonb_build_object('id', test.id(p_id), 'words', p_text)) $$;
select test.ok('what a person decided is not rewritten: ' || t, pg_temp.does('growth', :'it', t, jsonb_build_object('id', test.id(i), 'words', 'A phone in a drawer loses value every month. Which one is in yours?')) ~ '^Only ') from (values ('social_write', 'f5-p2'), ('page_write', 'f5-d2')) v(t, i);
select test.ok('a post or a page does not say: ' || b, pg_temp.does('growth', :'it', t, jsonb_build_object('id', test.id(i), 'words', b)) <> 'done') from unnest(array['We pay $210 for your iPhone 13 when it works and looks fine.', 'Get 20% more for your phone when you sell it to us this month.', 'The mailing label is free for everybody who sells a phone to us.', 'A guaranteed price for your phone, whatever its condition is today.', 'Call us at 647 555 0158 to sell your phone to us this week.']) b, (values ('social_write', 'f5-p1'), ('page_write', 'f5-d1')) v(t, i);
select test.eq('Growth does: ' || tool, pg_temp.does('growth', :'it', tool, a), 'done') from (values (1, 'social_write', jsonb_build_object('id', test.id('f5-p1'), 'words', 'A phone in a drawer loses value every month. Which one is in yours?')), (2, 'page_write', jsonb_build_object('id', test.id('f5-d1'), 'words', 'We buy this phone in every condition, also with a cracked screen. Answer a few questions to see what we pay for yours.')),
  (3, 'todo_add', '{"title":"Admin: new words for /worth/five","detail":"Title: Sell your phone. Description: What we pay and how it works."}')) v(n, tool, a) order by n;
select test.eq('both still wait for a person', (select status || ' ' || left(caption, 18) from app.social_plan_post where id = test.id('f5-p1')) || ' | ' || (select status || ' ' || left(body, 17) from app.seo_draft where id = test.id('f5-d1')), 'draft A phone in a drawe | written We buy this phone');
select test.eq('every write tool of the two new agents and the desk worked once here', (select string_agg(t.role || '.' || t.tool, ', ' order by t.role, t.tool) from app.agent_tool t where t.role in ('support', 'growth', 'admin') and t.call like '%\_do'
  and not exists (select 1 from app.agent_call c join app.agent_item i on i.id = c.item_id where i.role = t.role and c.tool = t.tool and c.state = 'done')), null);
select test.ok('Growth has no tool that writes to a seller, decides or posts', not exists (select 1 from app.agent_tool where role = 'growth' and (body_key is not null or call like '%\_do' and tool not in ('social_write', 'page_write', 'todo_add'))));
select pg_temp.op('growth', 'finish', jsonb_build_object('id', :'it', 'result', 'done', 'summary', 'Wrote one post and one opening again.'));
delete from app.social_plan_post where id in (test.id('f5-p1'), test.id('f5-p2')); delete from app.seo_draft where id in (test.id('f5-d1'), test.id('f5-d2')); delete from app.gsc_rewrite_queue where ref = '/worth/five'; delete from app.site_check where name = 'five_check';

-- ---------------------------------------------------------------- what we tell sellers
select test.eq('each figure has a value', (select string_agg(token || ' ' || coalesce(value, 'none'), ', ' order by token) from app._agent_tokens() where token not in ('pay_how', 'pay_when', 'reply_time', 'area')), 'bulk_from 10 devices, bulk_offer_open 14 days, final_offer_open 7 days, offer_open 7 days, pickup_from 25 devices, quote_open 7 days, return_within 7 days');
select test.eq('and each text one', (select count(*) from app._agent_tokens() where token in ('pay_how', 'pay_when', 'reply_time', 'area') and value is not null), 4::bigint);
select set_config('f5.adm', :'adm', false);
create function pg_temp.add(p_ask text, p_answer text) returns text language plpgsql as $$ begin
  return app.agent_desk_do(current_setting('f5.adm')::uuid, 'know_add', jsonb_build_object('topic', 'Five', 'ask', p_ask, 'answer', p_answer)) ->> 'ok'; exception when others then return sqlerrm; end $$;
select test.eq('a plain answer with our own figure goes on', pg_temp.add('How long does your offer hold?', 'An offer holds for {offer_open}. You accept it on your sale page.'), 'true');
select test.ok('the website reads it with today''s figure', app.site_knowledge()::text ~ 'holds for [0-9]+ days');
select test.ok('an answer with a price stays out', pg_temp.add('What do you pay for an iPhone 13?', 'We pay $210 for an iPhone 13 in good condition.') <> 'true');
select test.ok('what the website''s own assistant wrote is known as ours', (select count(*) from app._agent_site_said(now() - interval '400 days')) = (select count(*) from app.chat_message where sender = 'bot' and at > now() - interval '400 days'));
select test.eq('the server calls two of the new functions and no other helper', (select string_agg(p.proname, ',' order by p.proname) from pg_proc p where p.pronamespace = 'app'::regnamespace and (p.proname like '\_agent\_%' or p.proname = 'site_knowledge') and has_function_privilege('service_role', p.oid, 'execute')), '_agent_call_steps,site_knowledge');
update app.agent_role set enabled = false where true; update app.agent_item set status = 'cancelled' where status in ('queued', 'running');
