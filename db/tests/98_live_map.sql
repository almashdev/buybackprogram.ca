-- 0108: the Live map (REQ-112). Who may read it, what a visit keeps, and the leads and sales on it.
select test.suite('live map');
select test.mk_staff('lm_sales', 'sales'); select test.mk_staff('lm_intake', 'intake'); select test.mk_staff('lm_gone', 'sales');
update app.staff set suspended_at = now() where id = test.id('staff:lm_gone');
create function pg_temp.m(p_who text, p_aal text default 'aal2') returns jsonb language sql as $$ select app.live_map(jsonb_build_object('by', test.id('staff:' || p_who), 'aal', p_aal)) $$;
create function pg_temp.pin(p_id text) returns jsonb language sql as $$ select x from jsonb_array_elements(app.live_map_data() -> 'pins') x where x ->> 'id' = p_id $$;

select test.ok('Sales opens the map', pg_temp.m('lm_sales') ? 'pins');
select test.throws('Intake does not', $$select pg_temp.m('lm_intake')$$, 'do not have access');
select test.throws('a suspended person does not', $$select pg_temp.m('lm_gone')$$, 'do not have access');
select test.throws('nor anyone before the second step', $$select pg_temp.m('lm_sales', 'aal1')$$, 'second step');

-- a visitor who did not accept analytics is a daily key; the lead they send finds the visit by it
select app.visit_seen('{"event":"page","session":"lm-session-1","visitor":"d-lmvisitor01","path":"/worth/iphone-13?x=1","device":"phone","source":"google","country":"CA","region":"QC","city":"Montréal","lat":"45.50884","lng":"-73.58781"}');
select test.ok('a visit keeps the place to about 1 km and the page without its query', (select lat = 45.51 and lng = -73.59 and path = '/worth/iphone-13' and city = 'Montréal' from app.visit_live where session = 'lm-session-1'));
create temp table lm as select app.lead_capture('{"kind":"contact","name":"Robin Example","email":"robin.map@example.test","phone":"+15550100777","message":"Hello","visitor":"lm-browser-0001","visit_key":"d-lmvisitor01"}') r;
select test.ok('the lead stands where its visit is, live, on its page', (select p ->> 'city' = 'Montréal' and (p ->> 'live')::boolean and p ->> 'path' = '/worth/iphone-13' and p ->> 'title' = 'Contact message' from (select pg_temp.pin('lead:' || (r ->> 'id')) p from lm) x));
select test.ok('and the visit is not on the map a second time', not exists (select 1 from jsonb_array_elements(app.live_map_data() -> 'pins') x where x ->> 'kind' = 'visitor' and x ->> 'city' = 'Montréal'));
select test.ok('no name, email or phone is in the answer', app.live_map_data()::text !~* 'robin|example\.test|5550100');
insert into app.sale (code, lead_id, title, offer_cents) select 'BB-LMAP01', (r ->> 'id')::uuid, 'iPhone 13, 128GB', 20000 from lm;
select test.ok('a sale takes the place of its lead', (select pg_temp.pin('lead:' || (r ->> 'id')) is null from lm) and (pg_temp.pin('order:' || (select id from app.sale where code = 'BB-LMAP01')) ->> 'city') = 'Montréal');
insert into app.sale (code, kind, title, quantity, offer_cents) values ('BB-LMAP02', 'bulk', 'Example Clinic: 12 devices', 12, 20000);
select test.ok('a business sale does not name the company', pg_temp.pin('order:' || (select id from app.sale where code = 'BB-LMAP02')) ->> 'title' = 'Business sale, 12 devices');
select test.ok('spam is not on the map', (select count(*) from app.live_map_pins(now() - interval '7 days') p join app.lead l on l.id::text = p.id and p.kind = 'lead' where l.status = 'spam') = 0);

-- who is here now (0131): the small answer the map asks for every few seconds, behind the same check
create function pg_temp.now_as(p_who text, p_aal text default 'aal2') returns jsonb language sql as $$ select app.live_map(jsonb_build_object('by', test.id('staff:' || p_who), 'aal', p_aal, 'part', 'now')) $$;
select test.ok('Sales asks who is here now, and the visitor stands under the pin of their sale', exists (select 1 from jsonb_array_elements(pg_temp.now_as('lm_sales') -> 'now') x where x ->> 'id' = 'order:' || (select id from app.sale where code = 'BB-LMAP01') and x ->> 'path' = '/worth/iphone-13'));
select test.ok('it is not the whole map, and names nobody', not (pg_temp.now_as('lm_sales') ? 'pins') and pg_temp.now_as('lm_sales')::text !~* 'robin|example\.test|5550100');
select test.throws('Intake may not ask it', $$select pg_temp.now_as('lm_intake')$$, 'do not have access');
select test.throws('nor a suspended person', $$select pg_temp.now_as('lm_gone')$$, 'do not have access');
select test.throws('nor anyone before the second step to it', $$select pg_temp.now_as('lm_sales', 'aal1')$$, 'second step');

-- an open page's sign of life keeps the person here without a reload on every staff screen
create temp table lm_v as select version from app.live_topic where topic = 'visitors';
select app.track_batch(jsonb_build_object('sid', test.id('lm-sid'), 'vid', 'd-lmvisitor01', 'events', '[]'::jsonb));
select test.ok('a sign of life does not reload the staff screens', (select version from app.live_topic where topic = 'visitors') = (select version from lm_v));
update app.visit_live set last_seen = now() - interval '9 days', first_seen = now() - interval '9 days' where session = 'lm-session-1';
select app.purge_small();
select test.ok('the daily job forgets a visit after 8 days', not exists (select 1 from app.visit_live where session = 'lm-session-1'));
