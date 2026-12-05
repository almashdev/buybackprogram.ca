-- 0070: the Unanswered desk read.
select test.suite('46 unanswered desk');
insert into app.staff (id, email, name, role) values (test.id('staff:un_sam'), 'un-sam@example.test', 'Sam Sales', 'sales'), (test.id('staff:un_int'), 'un-ivy@example.test', 'Ivy Intake', 'intake') on conflict (id) do nothing;
insert into app.lead (id, name, email, message, status, first_reply_due_at, created_at) values
  (test.id('lead:un_late'), 'Late Seller', 'un-late@example.test', 'Selling an iPhone 13', 'new', now() - interval '1 hour', now() - interval '2 hours'),
  (test.id('lead:un_done'), 'Answered Seller', 'un-done@example.test', 'Hi', 'new', now() - interval '1 hour', now() - interval '2 hours');
update app.lead set first_reply_at = now() where id = test.id('lead:un_done');
insert into app.chat (id, status, waiting_since) values (test.id('chat:un_wait'), 'waiting', now() - interval '30 minutes'), (test.id('chat:un_ok'), 'open', null);

create temp table un as select app.door(test.id('staff:un_sam'), 'aal2', 'staff_read', 'unanswered_list', '{}') r;
select test.eq('the lead with no reply is listed', (select count(*) from un, jsonb_array_elements(r -> 'rows') x where x ->> 'id' = test.id('lead:un_late')::text), 1::bigint);
select test.eq('the waiting chat is listed', (select count(*) from un, jsonb_array_elements(r -> 'rows') x where x ->> 'id' = test.id('chat:un_wait')::text), 1::bigint);
select test.eq('the open chat is not listed', (select count(*) from un, jsonb_array_elements(r -> 'rows') x where x ->> 'id' = test.id('chat:un_ok')::text), 0::bigint);
select test.eq('the lead with a first reply is not listed', (select count(*) from un, jsonb_array_elements(r -> 'rows') x where x ->> 'id' = test.id('lead:un_done')::text), 0::bigint);
select test.eq('the late lead is marked late', (select (x ->> 'late')::boolean from un, jsonb_array_elements(r -> 'rows') x where x ->> 'id' = test.id('lead:un_late')::text), true);
select test.eq('the chat waiting 30 minutes is late (target 10)', (select (x ->> 'late')::boolean from un, jsonb_array_elements(r -> 'rows') x where x ->> 'id' = test.id('chat:un_wait')::text), true);
select test.throws('Intake cannot read it', format($$select app.door(%L, 'aal2', 'staff_read', 'unanswered_list', '{}')$$, test.id('staff:un_int')), 'Sales and administrators');
select test.eq('a browser role cannot run it', has_function_privilege('anon', 'app.unanswered_list(jsonb)', 'execute') or has_function_privilege('authenticated', 'app.unanswered_list(jsonb)', 'execute'), false);
