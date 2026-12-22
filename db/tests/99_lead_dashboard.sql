-- The leads dashboard (REQ-112): every lead, request and win of the range counted once, with its money; Sales see their own leads and the
-- open pool, as in the leads list; a role that does not work leads or money is refused; a hot visitor alert says why the visitor is hot.
select test.suite('lead dashboard');
select test.mk_staff('ld_a', 'sales');
select test.mk_staff('ld_b', 'sales');
select test.mk_staff('ld_adm', 'admin');
select test.mk_staff('ld_int', 'intake');
create temp table ld_before as select app.door(test.id('staff:ld_a'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"today"}') as sales, app.door(test.id('staff:ld_adm'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"today"}') as adm;
insert into app.lead (id, kind, name, email, owner_id) values (test.id('ld:l1'), 'contact', 'Dana Dash', 'ld-dana@example.test', test.id('staff:ld_a')), (test.id('ld:l2'), 'contact', 'Hal Held', 'ld-hal@example.test', test.id('staff:ld_b'));
insert into app.sale (code, title, offer_cents, bonus_cents, final_cents, status, lead_id, paid_at) values ('BB-LDSH01', 'iPhone 13', 20000, 1000, 21000, 'paid_out', test.id('ld:l1'), now());
create temp table ld_after as select app.door(test.id('staff:ld_a'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"today"}') as sales, app.door(test.id('staff:ld_adm'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"today"}') as adm;
create function pg_temp.up(p_who text, p_key text) returns bigint language sql as $$
  select case p_who when 'sales' then (a.sales #>> array['totals', p_key])::bigint - (b.sales #>> array['totals', p_key])::bigint else (a.adm #>> array['totals', p_key])::bigint - (b.adm #>> array['totals', p_key])::bigint end from ld_after a, ld_before b $$;
select test.eq('Sales count their own lead, not the one a colleague holds', pg_temp.up('sales', 'captured'), 1::bigint);
select test.eq('an Admin counts both leads', pg_temp.up('adm', 'captured'), 2::bigint);
select test.eq('the sale counts once', pg_temp.up('adm', 'requested'), 1::bigint);
select test.eq('and as one phone bought', pg_temp.up('adm', 'booked'), 1::bigint);
select test.eq('with its money', pg_temp.up('adm', 'revenue_cents'), 21000::bigint);
select test.eq('and what was taken off or added', pg_temp.up('adm', 'discount_cents'), 1000::bigint);
select test.ok('the source is named in words', exists (select 1 from ld_after, jsonb_array_elements(adm -> 'sources') x where x ->> 'label' = 'Contact form'));
select test.eq('30 days has a bar a day', jsonb_array_length(app.door(test.id('staff:ld_adm'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"30"}') -> 'series'), 30);
select test.ok('all time adds up to at least today', (app.door(test.id('staff:ld_adm'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"all"}') #>> '{totals,captured}')::bigint >= (select (adm #>> '{totals,captured}')::bigint from ld_after));
select test.throws('Intake cannot open it', $$select app.door(test.id('staff:ld_int'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"today"}')$$, 'This is for');
select test.eq('the server role cannot read it around the door', has_function_privilege('service_role', 'app.lead_dashboard(jsonb)', 'execute'), false);
-- a hot visitor alert says why
insert into app.visitor_signal (visitor, kind, path) values ('ld-visitor-0001', 'contact_click', '/'), ('ld-visitor-0001', 'page_view', '/'), ('ld-visitor-0001', 'page_view', '/contact');
select test.eq('the reasons, strongest first', app.hot_reasons('ld-visitor-0001', 82), 'Score 82: Tapped to call or write; Looked at 2 pages');
