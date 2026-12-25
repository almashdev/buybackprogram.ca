-- To do rules (REQ-112): the kinds of this business. The rules themselves are tested in the kit (sql/tests/49_todo_rules.sql).
select test.suite('to do rules');
begin;
select test.eq('every rule names a role that somebody can have, and every Admin kind says why',
  (select count(*) from app.todo_rule r where (r.role = 'admin' and r.admin_only is null) or r.role not in ('admin', 'sales', 'intake', 'finance')), 0::bigint);
insert into app.todo (title, source) values ('tr waits', 'reply_unanswered:chat:tr');
select test.eq('a message nobody answered goes to the role that answers', (select role from app.todo where title = 'tr waits'), 'sales');
insert into app.lead (id, email) select gen_random_uuid(), 'tr.one@example.test' from generate_series(1, 2);
insert into app.todo (title, role, url, source) select 'tr contact ' || row_number() over (order by id), 'sales', '/staff/leads/' || id, 'lead_unanswered:' || id from app.lead where email = 'tr.one@example.test' order by id;
select test.eq('one person has one To do, and it names the second one', (select string_agg(title || ' ' || detail, '|') from app.todo where title like 'tr contact%' and done_at is null), 'tr contact 1 Also: tr contact 2');
select set_config('app.staff_id', (select id::text from app.staff where active and role = 'sales' order by id limit 1), true);
insert into app.todo (title, role, source, url) select 'tr asks for a number', 'admin', 'lead_phone_ask:' || id || ':x', '/staff/leads/' || id from app.lead where email = 'tr.one@example.test' limit 1;
select test.ok('a request to see a phone number reaches the Admins', (select count(*) from app.alert where code = 'staff_request' and title = 'tr asks for a number') > 0);
commit;
