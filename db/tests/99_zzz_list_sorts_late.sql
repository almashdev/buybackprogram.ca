-- 0138 (almash REQ-112): each person's sort of a list, and the late work on Today: every number is the length of the list it opens.
select test.suite('list sorts and late work');
create function pg_temp.door(p_who text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', 'staff_read', p_name, p) $$;
select test.mk_staff('admin', 'admin'); select test.mk_staff('sales', 'sales'); select test.mk_staff('intake', 'intake'); select test.mk_staff('finance', 'finance');
select app.list_sort_save(test.id('staff:sales')::text, 'leads', 'az'), app.list_sort_save(test.id('staff:sales')::text, 'leads', 'oldest');
select test.eq('one sort for each list, the last one', app.list_sorts(test.id('staff:sales')::text), '{"leads": "oldest"}'::jsonb);
select test.eq('and it is only this person''s', app.list_sorts(test.id('staff:intake')::text), '{}'::jsonb);
select test.throws('a sort that does not exist is refused', $$select app.list_sort_save('x', 'leads', 'best')$$, 'list_sort_sort_check');
select test.throws('so is a list with another kind of name', $$select app.list_sort_save('x', 'Leads; drop', 'az')$$, 'list_sort_list_check');
do $$ begin for i in 1..305 loop perform app.list_sort_save('many', 'list-' || i, 'az'); end loop; end $$;
select test.eq('at most 300 lists a person', (select count(*) from jsonb_object_keys(app.list_sorts('many'))), 300::bigint);
delete from app.list_sort where person = 'many';

create temp table before as select (t #>> '{sales,late}')::integer as sales, (t #>> '{payouts,late}')::integer as payouts from pg_temp.door('admin', 'today') t;
create temp table l as with x as (insert into app.sale (code, title, offer_cents, status, label_sent_at, dropoff_at, contact) values
  ('BB-LATE01', 'Label, 11 days', 10000, 'label_sent', now() - interval '11 days', null, '{}'), ('BB-LATE02', 'Label, 9 days', 10000, 'label_sent', now() - interval '9 days', null, '{}'),
  ('BB-LATE03', 'Drop-off, 2 days ago', 10000, 'dropoff_booked', null, now() - interval '2 days', '{}'), ('BB-LATE04', 'Drop-off, now', 10000, 'dropoff_booked', null, now(), '{}'),
  ('BB-LATE05', 'Here already', 10000, 'received', now() - interval '20 days', null, '{}'), ('BB-LATE06', 'Label without a date', 10000, 'label_sent', null, null, '{}') returning id, code) select * from x;
create function pg_temp.late(p_who text) returns text language sql as $$ select string_agg(x ->> 'code', ',' order by x ->> 'code') from jsonb_array_elements(pg_temp.door(p_who, 'sales_list', '{"view":"late"}') -> 'rows') x where x ->> 'code' like 'BB-LATE%' $$;
select test.eq('a label out for more than ten days and a drop-off day that is over are late', pg_temp.late('intake'), 'BB-LATE01,BB-LATE03');
select test.eq('Today counts the rows of that list: ' || w, (t #>> '{sales,late}')::integer, jsonb_array_length(pg_temp.door(w, 'sales_list', '{"view":"late"}') -> 'rows')) from unnest(array['admin', 'sales', 'intake']) w, lateral pg_temp.door(w, 'today') t;
select test.eq('and so does the tab', (d #>> '{counts,late}')::integer, jsonb_array_length(d -> 'rows')) from pg_temp.door('sales', 'sales_list', '{"view":"late"}') d;
select test.eq('two more than before', (select (pg_temp.door('admin', 'today') #>> '{sales,late}')::integer - sales from before), 2);

insert into app.payout (sale_id, amount_cents, status, due_at) select id, 10000, case code when 'BB-LATE03' then 'failed' when 'BB-LATE04' then 'sent' else 'due' end, now() - case code when 'BB-LATE02' then interval '23 hours' else interval '25 hours' end from l where code in ('BB-LATE01', 'BB-LATE02', 'BB-LATE03', 'BB-LATE04');
select test.eq('a payout past the promised hours is late; one inside them, one that came back and one that was sent are not', (select string_agg(x ->> 'sale_code', ',') from jsonb_array_elements(pg_temp.door('finance', 'payouts_list', '{"view":"late"}') -> 'rows') x where x ->> 'sale_code' like 'BB-LATE%'), 'BB-LATE01');
select test.ok('every row of the Late view carries the late mark, and no other row does', (select bool_and((x ->> 'late')::boolean) from jsonb_array_elements(pg_temp.door('finance', 'payouts_list', '{"view":"late"}') -> 'rows') x)
  and (select count(*) filter (where (x ->> 'late')::boolean) from jsonb_array_elements(pg_temp.door('finance', 'payouts_list', '{"view":"all"}') -> 'rows') x) = jsonb_array_length(pg_temp.door('finance', 'payouts_list', '{"view":"late"}') -> 'rows'));
select test.eq('Today counts the late payouts of that list', (pg_temp.door('finance', 'today') #>> '{payouts,late}')::integer, jsonb_array_length(pg_temp.door('finance', 'payouts_list', '{"view":"late"}') -> 'rows'));
select test.throws('Intake does not open the payouts', $$select pg_temp.door('intake', 'payouts_list', '{"view":"late"}')$$, 'Finance');
delete from app.payout where sale_id in (select id from l); delete from app.sale where id in (select id from l);
\echo 'list sorts and late work: done'
