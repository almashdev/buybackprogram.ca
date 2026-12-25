-- 0122 (REQ-112): photos sent behind the person. A photo sent again is one photo, only its own account gets its answer, and a photo
-- of a check joins that check without touching the answer.
select test.suite('99 uploads');
select test.mk_staff('up_intake', 'intake'); select test.mk_staff('up_sales', 'sales');
create function pg_temp.d(p_call text, p_name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:up_intake'), 'aal2', p_call, p_name, p) $$;
\set k1 00000000-0000-4000-8000-000000012201
select test.eq('a new photo is stored', app.upload_claim('staff-a', 'intake_photo', :'k1') ->> 'state', 'new');
select test.eq('while it is stored the same photo waits', app.upload_claim('staff-a', 'intake_photo', :'k1') ->> 'state', 'busy');
select app.upload_done('staff-a', 'intake_photo', :'k1', '{"ok": true, "id": "d1"}');
select test.eq('sent again it gets the first answer', app.upload_claim('staff-a', 'intake_photo', :'k1') #>> '{answer,id}', 'd1');
select test.eq('another account with the same key gets nothing of it', app.upload_claim('staff-b', 'intake_photo', :'k1'), '{"state": "new", "try": 1}'::jsonb);

insert into app.sale (id, code, title, offer_cents, status, expires_at, offered_at, contact) select test.id(x), 'BB-' || upper(replace(x, '-', '')) || '001', 'iPhone 13, 128GB', 30500, 'received', now() + interval '5 days', now(), '{"name": "Robin Example", "email": "up@example.test"}' from unnest(array['up-a', 'up-b']) x;
insert into app.sale_device (id, sale_id, n, model_id, model_name, storage, quoted_condition, unit_cents) values (test.id('up-a1'), test.id('up-a'), 1, (select id from app.device_model where slug = 'iphone-13'), 'iPhone 13', '128GB', 'good', 30500);
create function pg_temp.add(p_key text, p_item text default null, p_sale text default 'up-a', p_staff text default 'up_intake') returns uuid language sql as $$
  select (app.document_add(jsonb_build_object('kind', 'intake_photo', 'sale_id', test.id(p_sale), 'device_id', case when p_sale = 'up-a' then test.id('up-a1') end, 'key', 'intake/' || p_key, 'content_type', 'image/jpeg', 'bytes', 100, 'sha256', 'aa', 'staff_id', test.id('staff:' || p_staff), 'item', p_item)) ->> 'id')::uuid $$;
select test.eq('the same file recorded twice is one photo', pg_temp.add('up-1'), pg_temp.add('up-1'));
select test.eq('and the sale holds it once', (select count(*) from app.document where sale_id = test.id('up-a')), 1::bigint);
select test.throws('it is never handed to another sale', $$select pg_temp.add('up-1', null, 'up-b')$$, 'already used');

select pg_temp.d('staff_do', 'intake_test_start', jsonb_build_object('device_id', test.id('up-a1')));
create temp table up_i as select (select i.key from app.checklist_item i where template_id = 'phone' and stage = 'staff' and widget = 'photo' and photo = 'always' and applies = '{}' order by sort limit 1) photo,
  (select i.key from app.checklist_item i where template_id = 'phone' and stage = 'staff' and widget = 'confirm' and photo = 'on_fail' and applies = '{}' order by sort limit 1) work;
create function pg_temp.res(p_item text) returns app.checklist_result language sql as $$ select x from app.checklist_result x join app.checklist_run r on r.id = x.run_id where r.subject_id = test.id('up-a1') and r.status = 'open' and x.item_key = p_item $$;
select test.throws('a check without an answer takes its answer first', format('select pg_temp.add(%L, %L)', 'up-2', (select work from up_i)), 'Answer the check first');
select test.ok('and the photo is not on the sale either', not exists (select 1 from app.document where storage_key = 'intake/up-2'));
select pg_temp.d('staff_do', 'intake_test_save', jsonb_build_object('device_id', test.id('up-a1'), 'item', (select work from up_i), 'outcome', 'fail'));
select pg_temp.add('up-3', (select work from up_i)), pg_temp.add('up-4', (select work from up_i)), pg_temp.add('up-3', (select work from up_i));
select test.ok('two photos join the check once each and the answer stays', (select cardinality(doc_ids) = 2 and outcome = 'fail' from pg_temp.res((select work from up_i))));
select pg_temp.d('staff_do', 'intake_test_save', jsonb_build_object('device_id', test.id('up-a1'), 'item', (select work from up_i), 'outcome', 'fail', 'scale_shown', true));
select test.ok('an answer saved after them keeps the photos', (select cardinality(doc_ids) = 2 and scale_shown from pg_temp.res((select work from up_i))));
select pg_temp.add('up-5', (select photo from up_i));
select test.ok('a check that is only a photo passes with it', (select cardinality(doc_ids) = 1 and outcome = 'pass' from pg_temp.res((select photo from up_i))));
select test.throws('Sales adds no photo to a check', format('select pg_temp.add(%L, %L, %L, %L)', 'up-6', (select photo from up_i), 'up-a', 'up_sales'), 'added by Intake');
select test.throws('a photo filed on another sale never joins the check of this device', format($$select app.document_add(jsonb_build_object('kind', 'intake_photo', 'sale_id', %L, 'device_id', %L, 'key', 'intake/up-7', 'content_type', 'image/jpeg', 'bytes', 100, 'sha256', 'aa', 'staff_id', %L, 'item', %L))$$, test.id('up-b'), test.id('up-a1'), test.id('staff:up_intake'), (select photo from up_i)), 'not on this sale');
select test.throws('the test does not finish without its photos', format($$select pg_temp.d('staff_do', 'intake_test_finish', jsonb_build_object('device_id', %L))$$, test.id('up-a1')), '.');

-- a photo of a device for sale
insert into app.resale_item (id, number, title, condition, price_cents, status) values (test.id('up-shop'), 'UP-1', 'iPhone 13', 'good', 40000, 'draft');
create function pg_temp.shop(p_key text) returns text language sql as $$ select pg_temp.d('staff_do', 'resale_photo_add', jsonb_build_object('item_id', test.id('up-shop'), 'key', p_key, 'content_type', 'image/jpeg', 'bytes', 100)) ->> 'id' $$;
select test.eq('the same shop photo twice is one photo', pg_temp.shop('resale/' || repeat('a', 40) || '.jpg'), pg_temp.shop('resale/' || repeat('a', 40) || '.jpg'));
select test.throws('a key the server did not build is refused', $$select pg_temp.shop('resale/x.jpg')$$, 'key');
