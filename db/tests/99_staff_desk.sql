-- 0107: the desk search shows each role only what it may open, To dos name their record, and many prices change at once.
select test.suite('staff desk');
create function pg_temp.door(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.kinds(p_who text, p_q text) returns text language sql as $$ select string_agg(distinct x ->> 'kind', ',' order by x ->> 'kind') from jsonb_array_elements(pg_temp.door(p_who, 'staff_read', 'desk_search', jsonb_build_object('q', p_q))) x $$;
select test.mk_staff('admin', 'admin'); select test.mk_staff('sales', 'sales'); select test.mk_staff('intake', 'intake'); select test.mk_staff('finance', 'finance');
insert into app.lead (name, email, phone, kind, device, source) values ('Desk Zorro', 'desk.zorro@example.test', '+14165550177', 'sell', '{"model_name":"iPhone 13"}', 'website');
create temp table dl as select id from app.lead where email = 'desk.zorro@example.test';
create temp table ds as select pg_temp.door('sales', 'staff_do', 'sale_walk_in', '{"name":"Desk Zorro","email":"desk.zorro@example.test","model":"iphone-13","storage":"128GB","condition":"good"}') ->> 'id' as id;
select test.eq('Sales find the lead and the sale by name', pg_temp.kinds('sales', 'zorro'), 'lead,sale');
select test.eq('Intake finds the sale, never the lead', pg_temp.kinds('intake', 'zorro'), 'sale');
select test.eq('Finance finds the sale, never the lead', pg_temp.kinds('finance', 'zorro'), 'sale');
select test.ok('Sales do not find a lead they do not hold by its email address', pg_temp.kinds('sales', 'desk.zorro@') is not distinct from 'sale');
select test.ok('or by its phone number', pg_temp.kinds('sales', '555 0177') is null);
update app.lead set owner_id = test.id('staff:sales') where id = (select id from dl);
select test.eq('the holder does', pg_temp.kinds('sales', '555 0177'), 'lead');
select test.eq('Admin finds it by the end of the number', pg_temp.kinds('admin', '550177'), 'lead');
select test.ok('one letter finds nothing, and a percent sign is only a percent sign', pg_temp.kinds('admin', 'z') is null and pg_temp.kinds('admin', '%%') is null);
select test.ok('no answer carries a phone number, nor an email address to Sales', not exists (select 1 from jsonb_array_elements(pg_temp.door('sales', 'staff_read', 'desk_search', '{"q":"zorro"}')) x where x::text ~ '0177|example\.test'));

update app.lead set owner_id = test.id('staff:admin') where id = (select id from dl);
select test.ok('a lead that somebody else holds is not found by name', pg_temp.kinds('sales', 'zorro') = 'sale' and pg_temp.kinds('admin', 'zorro') = 'lead,sale');
update app.lead set owner_id = test.id('staff:sales') where id = (select id from dl);

insert into app.todo (title, due, source, role) values ('Reply to a lead that has passed the first reply target', current_date, 'lead_unanswered:' || (select id from dl), 'sales'), ('Odd source', current_date, 'lead_unanswered:nonsense', 'sales');
select test.eq('a To do names the person and the device', (select x ->> 'about' from jsonb_array_elements(pg_temp.door('sales', 'staff_read', 'todos_list')) x where x ->> 'url' = '/staff/leads/' || (select id from dl)), 'Desk Zorro, iPhone 13');
select test.ok('a source without a record does not break the list', exists (select 1 from jsonb_array_elements(pg_temp.door('sales', 'staff_read', 'todos_list')) x where x ->> 'title' = 'Odd source' and x ->> 'about' is null));

select test.ok('quote to request can never pass 100%', (select (t ->> 'quote_requests_7d')::integer <= (t ->> 'quote_people_7d')::integer from pg_temp.door('admin', 'staff_read', 'today') t));

create temp table was as select d.* from app.device_price d join app.device_model m on m.id = d.model_id where m.slug = 'iphone-13';
select test.throws('only an Admin changes many prices', $$select pg_temp.door('sales', 'admin_do', 'prices_shift', '{"type":"iphone","percent":"5"}')$$, 'dministrator');
select test.throws('never more than 30 percent', $$select pg_temp.door('admin', 'admin_do', 'prices_shift', '{"type":"iphone","percent":"-50"}')$$, '-30 to 30');
select test.throws('a device type is needed', $$select pg_temp.door('admin', 'admin_do', 'prices_shift', '{"percent":"5"}')$$, 'device type');
update app.device_price d set set_on = current_date - 60 from was w where d.id = w.id and w.storage = '512GB'; update app.device_price d set price_cents = 300 from was w where d.id = w.id and w.storage = '256GB' and w.condition = 'broken';
create temp table orig as select * from was; drop table was; create temp table was as select d.* from app.device_price d join app.device_model m on m.id = d.model_id where m.slug = 'iphone-13';
select pg_temp.door('admin', 'admin_do', 'prices_shift', '{"type":"iphone","model":"iphone-13","percent":"-10"}');
select test.ok('a price that was too old to show stays as it was, a cut never raises a price, and what follows the market still does', (select bool_and(case when w.set_on < current_date - 14 then d.price_cents = w.price_cents and d.set_on = w.set_on else true end and d.price_cents <= w.price_cents and d.market_pinned = w.market_pinned) and bool_or(w.set_on < current_date - 14) from was w join app.device_price d on d.id = w.id));
select test.ok('every price of the model moves to the nearest $5 and keeps its on or off', (select bool_and(d.price_cents = least(greatest((round(w.price_cents * 0.9 / 500) * 500)::integer, 500), w.price_cents) and d.active = w.active) and count(*) > 0 from was w join app.device_price d on d.id = w.id where w.set_on >= current_date - 14));
select test.ok('another model does not move', not exists (select 1 from app.device_price d join app.device_model m on m.id = d.model_id where m.slug <> 'iphone-13' and d.set_by = test.id('staff:admin') and d.set_on = current_date and d.price_cents % 500 <> 0));
update app.device_price d set price_cents = w.price_cents, set_on = w.set_on, set_by = w.set_by, market_pinned = w.market_pinned from orig w where d.id = w.id;
delete from app.todo where title = 'Odd source';

-- To dos only an Admin can act on (0116)
create temp table db as select app.bug_report_create(test.id('staff:sales'), jsonb_build_object('id', gen_random_uuid(), 'happened', 'Desk bug: the page stays white', 'severity', 'blocks_work', 'page_path', '/staff')) ->> 'id' as id;
insert into app.todo (title, priority, source) values ('Desk crash', 2, 'crash:desk'), ('Desk spend', 1, 'ai_spend_alert:desk'), ('Desk for all', 2, 'desk_other');
create function pg_temp.desk(p_who text) returns text language sql as $$ select string_agg(split_part(x ->> 'source', ':', 1), ',' order by x ->> 'source') from jsonb_array_elements(pg_temp.door(p_who, 'staff_read', 'todos_list')) x where x ->> 'title' like 'Desk %' or x ->> 'source' = 'bug:' || (select id from db) $$;
select test.eq('an Admin sees the bug, the crash and the spend', pg_temp.desk('admin'), 'ai_spend_alert,bug,crash,desk_other');
select test.eq('Sales, who wrote the report, see only what is theirs', pg_temp.desk('sales'), 'desk_other');
select test.eq('so does Intake', pg_temp.desk('intake'), 'desk_other');
update app.todo set assignee = test.id('staff:intake') where source = 'bug:' || (select id from db);
select test.eq('the person an Admin gives it to sees it', pg_temp.desk('intake'), 'bug,desk_other');
select test.ok('without a link they cannot open', (select x ->> 'url' is null from jsonb_array_elements(pg_temp.door('intake', 'staff_read', 'todos_list')) x where x ->> 'source' = 'bug:' || (select id from db)));
insert into app.activity (kind, summary, url, actor) values ('bug.reported', 'Desk bug filed', '/staff/bug-reports/' || (select id from db), test.id('staff:sales')::text), ('desk', 'Desk other', '/staff/bug-reports', 'system');
create function pg_temp.act(p_who text, p_line text) returns text language sql as $$ select coalesce(x ->> 'url', 'none') from jsonb_array_elements(pg_temp.door(p_who, 'staff_read', 'activity_list')) x where x ->> 'summary' = p_line $$;
select test.eq('Activity: an Admin gets the link', pg_temp.act('admin', 'Desk bug filed'), '/staff/bug-reports/' || (select id from db));
select test.eq('the writer gets it', pg_temp.act('sales', 'Desk bug filed'), '/staff/bug-reports/' || (select id from db));
select test.eq('Intake gets the line without a link', pg_temp.act('intake', 'Desk bug filed'), 'none');
select test.eq('other links stay', pg_temp.act('intake', 'Desk other'), '/staff/bug-reports');
delete from app.todo where title like 'Desk %' or source = 'bug:' || (select id from db); delete from app.activity where summary in ('Desk bug filed', 'Desk other');
\echo 'staff desk: done'
