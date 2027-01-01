-- 0159: every link a staff list shows opens for the person who reads the list, and Intake can read a bulk sale.
select test.suite('staff links open');
select test.mk_staff('lo_a', 'sales'); select test.mk_staff('lo_b', 'sales'); select test.mk_staff('lo_i', 'intake'); select test.mk_staff('lo_adm', 'admin');
create function pg_temp.lo(p_who text, p_name text, p jsonb default '{}', p_call text default 'staff_read') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
insert into app.lead (id, kind, name, company, email, source, status, owner_id) values (test.id('lo-lead'), 'bulk', 'Lo Lead', 'Lo Ltd', 'lo@example.test', 'contact', 'new', test.id('staff:lo_a'));
insert into app.todo (title, role, source, url) values ('Answer Lo', 'sales', 'lo:' || test.id('lo-lead'), '/staff/leads/' || test.id('lo-lead'));
insert into app.activity (kind, summary, url) values ('lo', 'Lo happened', '/staff/leads/' || test.id('lo-lead'));
select test.eq('the rep who holds the lead and an Admin see its To do, another rep does not', (select string_agg(w || (select count(*) from jsonb_array_elements(pg_temp.lo(w, 'todos_list')) t where t ->> 'title' = 'Answer Lo'), ' ' order by w) from unnest(array['lo_a', 'lo_b', 'lo_adm']) w), 'lo_a1 lo_adm1 lo_b0');
select test.eq('the same for Unanswered', (select string_agg(w || (select count(*) from jsonb_array_elements(pg_temp.lo(w, 'unanswered_list') -> 'rows') t where t ->> 'id' = test.id('lo-lead')::text), ' ' order by w) from unnest(array['lo_a', 'lo_b', 'lo_adm']) w), 'lo_a1 lo_adm1 lo_b0');
select test.eq('Business keeps the row for everybody and says who can open it', (select string_agg(w || (select t ->> 'lead_open' from jsonb_array_elements(pg_temp.lo(w, 'business_list') -> 'rows') t where t ->> 'lead_id' = test.id('lo-lead')::text), ' ' order by w) from unnest(array['lo_a', 'lo_b']) w), 'lo_atrue lo_bfalse');
select test.eq('Activity keeps the line without a link that would not open', (select string_agg(w || (select coalesce(t ->> 'url', '-') <> '-' from jsonb_array_elements(pg_temp.lo(w, 'activity_list')) t where t ->> 'summary' = 'Lo happened')::text, ' ' order by w) from unnest(array['lo_a', 'lo_b']) w), 'lo_atrue lo_bfalse');
insert into app.sale (id, code, title, offer_cents, status, kind) values (test.id('lo-sale'), 'BB-LOSALE', '12 phones', 30000, 'received', 'bulk');
select test.ok('Intake reads the device list of a bulk sale', pg_temp.lo('lo_i', 'bulk_get', jsonb_build_object('id', test.id('lo-sale'))) ? 'lines');
select test.throws('and cannot change it', format($$select pg_temp.lo('lo_i', 'bulk_lines_import', '{"id":"%s","text":"x"}', 'staff_do')$$, test.id('lo-sale')), 'Sales and administrators');
select test.throws('a shop device without a price is refused in plain words', $$select pg_temp.lo('lo_i', 'resale_save', '{"title":"Pixel 7","condition":"good"}', 'staff_do')$$, 'Type the price');
