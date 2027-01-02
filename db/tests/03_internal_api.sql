-- The hub contract: each list returns the documented fields; one page is limit + 1 rows; the cursor moves on.
select test.suite('internal_api');
select app.lead_capture('{"kind":"contact","email":"ina@example.test","name":"Ina Api","message":"hello"}');
select app.lead_capture('{"kind":"contact","email":"inb@example.test","name":"Inb Api","message":"hello"}');
insert into app.todo (title) values ('contract todo');
select test.eq('lead fields', (select string_agg(k, ',' order by k) from jsonb_object_keys(app.internal_list('leads', 1, null, null) -> 0) k),
  'assignee_staff_id,created_at,currency,customer_id,has_email,has_phone,heat,id,last_contact_at,message,name,next_step,source,status,url,value_cents'::text);
select test.eq('todo fields', (select string_agg(k, ',' order by k) from jsonb_object_keys(app.internal_list('todos', 1, null, null) -> 0) k),
  'assignee_staff_id,closed_at,detail,due_at,id,kind,opened_at,priority,role,status,title,url'::text);
select test.eq('activity fields', (select string_agg(k, ',' order by k) from jsonb_object_keys(app.internal_list('activity', 1, null, null) -> 0) k),
  'actor_label,actor_staff_id,at,id,object_id,object_kind,summary,url,verb'::text);
select test.eq('staff fields', (select string_agg(k, ',' order by k) from jsonb_object_keys(app.internal_list('staff', 1, null, null) -> 0) k), 'functions,last_active_at,on_shift,open_todos,role,staff_id'::text);
select test.eq('customer change fields', (select string_agg(k, ',' order by k) from jsonb_object_keys(app.internal_list('customers', 1, null, null) -> 0) k), 'deleted,email,email_verified,id,kind,last_order_at,name,phone,phone_verified,updated_at'::text);
select test.eq('a page holds limit + 1 rows', jsonb_array_length(app.internal_list('leads', 1, null, null)), 2);
select test.ok('the cursor moves to the next row', (select (app.internal_list('leads', 1, (f ->> 'created_at')::timestamptz, f ->> 'id') -> 0 ->> 'id') is distinct from f ->> 'id' from (select app.internal_list('leads', 1, null, null) -> 0 f) x));
select test.ok('activity summaries carry no email address or phone number', not exists (select 1 from app.activity where summary ~ '@' or summary ~ '\d{3}[\s.-]?\d{3}[\s.-]?\d{4}'));
select test.ok('counts are whole numbers', (app.internal_counts() ->> 'leads_open')::integer >= 2);
select app.internal_action(test.id('staff:admin'), 'todo.close', jsonb_build_object('id', (select id from app.todo where title = 'contract todo')), '{}');
select test.ok('a hub action runs as the person and is audited', (select done_at is not null from app.todo where title = 'contract todo') and exists (select 1 from app.audit_log where action = 'hub_action' and subject = 'todo.close'));
select test.throws('a hub action for a suspended person is refused', format($$select app.internal_action(%L, 'todo.close', '{}', '{}')$$, test.id('staff:gone')), 'do not have access');
select test.throws('snooze is 1 to 7 days', format($$select app.internal_action(%L, 'todo.snooze', '{"id":"00000000-0000-4000-8000-000000000001"}', '{"days":30}')$$, test.id('staff:admin')), '1 to 7 days');
select test.eq('an unknown number is not found', app.customer_lookup('+15550100999') ->> 'found', 'false');
