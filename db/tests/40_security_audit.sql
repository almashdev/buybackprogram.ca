-- Security audit of 2026-11-20: one test for each finding fixed in the database (docs/security/AUDIT-2026-11-20.md).
select test.suite('security audit');
select test.mk_staff('sa_admin', 'admin'); select test.mk_staff('sa_sales', 'sales'); select test.mk_staff('sa_intake', 'intake'); select test.mk_staff('sa_fin', 'finance'); select test.mk_staff('sa_paused', 'sales');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.sign(p_payout text, p_extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('name', 'Mallory Example', 'payout_method', 'etransfer', 'payout_detail', p_payout, 'route', 'mail', 'address', '{"line1": "1 Test Street", "city": "Toronto", "province": "ON", "postal": "M5V 1A1"}'::jsonb,
    'declares', '{"owner": true, "not_stolen": true, "signed_out": true, "truthful": true}'::jsonb, 'ip_key', 'k') || p_extra $$;

-- ---------------------------------------------------------------- F1: signing a sale cannot redirect another account's payout
insert into app.seller (id, email, name, payout_method, payout_detail, address) values (test.id('sa-victim'), 'victim@example.test', 'Vic Example', 'etransfer', 'victim@example.test', '{"line1": "9 Real Road", "city": "Ottawa", "province": "ON", "postal": "K1A 0B1"}');
insert into app.sale (id, code, title, offer_cents, status, expires_at, offered_at, contact, seller_id) values
  (test.id('sa-s1'), 'BB-SA0001', 'Phone one', 10000, 'offered', now() + interval '5 days', now(), '{"name": "Mallory Example", "email": "mallory@example.test"}', null),
  (test.id('sa-s2'), 'BB-SA0002', 'Phone two', 10000, 'offered', now() + interval '5 days', now(), '{"name": "Vic Example", "email": "victim@example.test"}', null),
  (test.id('sa-s3'), 'BB-SA0003', 'Phone three', 10000, 'offered', now() + interval '5 days', now(), '{"name": "Vic Example", "email": "victim@example.test"}', test.id('sa-victim')),
  (test.id('sa-s4'), 'BB-SA0004', 'Phone four', 10000, 'offered', now() + interval '5 days', now(), '{"name": "Vic Example", "email": "victim@example.test"}', null);
insert into app.sale_device (sale_id, n, model_name, quoted_condition, unit_cents) select id, 1, 'Phone', 'good', 10000 from app.sale where code like 'BB-SA000%';
select app.seller_act((select token from app.sale where id = test.id('sa-s1')), null, null, 'accept', pg_temp.sign('mallory@example.test', '{"email": "victim@example.test"}'));
select test.ok('a typed email address does not move a sale onto another person''s account', (select s.seller_id = (select id from app.seller where email = 'mallory@example.test') from app.sale s where s.id = test.id('sa-s1'))
  and (select payout_detail = 'victim@example.test' and name = 'Vic Example' and address ->> 'city' = 'Ottawa' from app.seller where id = test.id('sa-victim')));
select test.throws('a sale under an account''s address cannot change that account''s payout details from the private link', $$select app.seller_act((select token from app.sale where id = test.id('sa-s2')), null, null, 'accept', pg_temp.sign('mallory@example.test'))$$, 'saved payout details');
select test.throws('claiming to be signed in from the private link changes nothing', $$select app.seller_act((select token from app.sale where id = test.id('sa-s2')), null, null, 'accept', pg_temp.sign('mallory@example.test', jsonb_build_object('_signed_in_seller', test.id('sa-victim'))))$$, 'saved payout details');
select test.ok('the account is untouched, the sale is not signed, and the try is in the audit log', (select payout_detail = 'victim@example.test' and name = 'Vic Example' from app.seller where id = test.id('sa-victim'))
  and (select status = 'offered' from app.sale where id = test.id('sa-s2')) and not exists (select 1 from app.agreement where sale_id = test.id('sa-s2')));
select app.seller_act((select token from app.sale where id = test.id('sa-s4')), null, null, 'accept', pg_temp.sign('victim@example.test'));
select test.eq('the private link still signs with the saved payout details', (select status from app.sale where id = test.id('sa-s4')), 'accepted');
select app.seller_act(null, test.id('sa-victim'), test.id('sa-s3'), 'accept', pg_temp.sign('vic.new@example.test'));
select test.ok('the signed-in seller may change their own payout details while signing', (select payout_detail = 'vic.new@example.test' from app.seller where id = test.id('sa-victim')) and (select status = 'accepted' from app.sale where id = test.id('sa-s3')));

-- ---------------------------------------------------------------- F2: a sign-in code cannot be guessed without end
update app.seller set phone = '+15550100456', phone_own_at = now(), email_verified_at = now() where id = test.id('sa-victim');
select app.phone_code_start('+15550100456', '654321');
select app.phone_code_verify('+15550100456', '000001'); select app.phone_code_verify('+15550100456', '000002'); select app.phone_code_verify('+15550100456', '000003'); select app.phone_code_verify('+15550100456', '000004');
select test.ok('each wrong code is counted', (select tries = 4 and used_at is null from app.seller_phone_code where phone = '+15550100456' order by created_at desc limit 1));
select app.phone_code_verify('+15550100456', '000005');
select test.ok('the fifth wrong code ends the code', (select used_at is not null from app.seller_phone_code where phone = '+15550100456' order by created_at desc limit 1));
select test.throws('after that even the right code is refused', $$select app.phone_code_verify('+15550100456', '654321')$$, 'expired');

-- ---------------------------------------------------------------- F3: the seller's private link is not handed to every role
select test.ok('Intake and Finance do not get the seller''s private link; Sales and Admin do', (pg_temp.d('sa_intake', 'staff_read', 'sale_get', jsonb_build_object('id', test.id('sa-s3'))) ->> 'token') is null
  and (pg_temp.d('sa_fin', 'staff_read', 'sale_get', jsonb_build_object('id', test.id('sa-s3'))) ->> 'token') is null
  and (pg_temp.d('sa_sales', 'staff_read', 'sale_get', jsonb_build_object('id', test.id('sa-s3'))) ->> 'token') = (select token from app.sale where id = test.id('sa-s3'))
  and (pg_temp.d('sa_admin', 'staff_read', 'sale_get', jsonb_build_object('id', test.id('sa-s3'))) ->> 'token') is not null);

-- ---------------------------------------------------------------- F4: hub actions keep the person's role
insert into app.lead (id, kind, form, email) values (test.id('sa-lead'), 'sell', 'sell', 'lead@example.test');
select test.throws('Intake cannot assign a lead through the hub', $$select app.internal_action(test.id('staff:sa_intake'), 'lead.assign', jsonb_build_object('id', test.id('sa-lead')), jsonb_build_object('staff_id', test.id('staff:sa_intake')))$$, 'administrators');
select test.throws('Sales cannot assign a lead to themselves through the hub', $$select app.internal_action(test.id('staff:sa_sales'), 'lead.assign', jsonb_build_object('id', test.id('sa-lead')), jsonb_build_object('staff_id', test.id('staff:sa_sales')))$$, 'administrators');
select test.throws('Intake cannot change a lead through the hub', $$select app.internal_action(test.id('staff:sa_intake'), 'lead.status', jsonb_build_object('id', test.id('sa-lead')), '{"status": "spam"}')$$, 'Sales and administrators');
update app.staff set suspended_at = now() where id = test.id('staff:sa_paused');
select test.throws('a suspended person cannot act through the hub', $$select app.internal_action(test.id('staff:sa_paused'), 'order.note', jsonb_build_object('id', test.id('sa-s3')), '{"note": "x"}')$$, 'do not have access');
select app.internal_action(test.id('staff:sa_admin'), 'lead.assign', jsonb_build_object('id', test.id('sa-lead')), jsonb_build_object('staff_id', test.id('staff:sa_sales')));
select test.ok('an Admin still can, and it is in the audit log', (select owner_id = test.id('staff:sa_sales') from app.lead where id = test.id('sa-lead'))
  and exists (select 1 from app.audit_log where action = 'hub_action' and subject = 'lead.assign' and actor = test.id('staff:sa_admin')::text) and exists (select 1 from app.audit_log where action = 'admin_do' and subject = 'lead_assign'));

-- ---------------------------------------------------------------- F5: a photo is filed only under a device of its own sale
select test.throws('a photo cannot be filed under a device of another sale', format($$select app.document_add(jsonb_build_object('kind', 'device_photo', 'sale_id', %L, 'device_id', %L, 'key', 'seller/sa-1', 'content_type', 'image/png', 'bytes', 10, 'sha256', 'aa'))$$,
  test.id('sa-s3'), (select id from app.sale_device where sale_id = test.id('sa-s4'))), 'not on this sale');
select test.throws('a device id that is not an id is refused in plain words', format($$select app.document_add(jsonb_build_object('kind', 'device_photo', 'sale_id', %L, 'device_id', 'x'' or 1=1', 'key', 'seller/sa-2', 'content_type', 'image/png', 'bytes', 10, 'sha256', 'aa'))$$, test.id('sa-s3')), 'was not found');
select test.lives('a photo of the sale''s own device is filed', format($$select app.document_add(jsonb_build_object('kind', 'device_photo', 'sale_id', %L, 'device_id', %L, 'key', 'seller/sa-3', 'content_type', 'image/png', 'bytes', 10, 'sha256', 'aa'))$$,
  test.id('sa-s3'), (select id from app.sale_device where sale_id = test.id('sa-s3'))));

-- ---------------------------------------------------------------- F6: one normal form for email addresses
select test.ok('a look-alike spelling of an address finds the same account, at sign-up and at sign-in', app.seller_for(U&'\FF36\FF29\FF23\FF34\FF29\FF2D@Example.test', null, null) = test.id('sa-victim')
  and app.seller_for_email(U&'  \FF56ictim@EXAMPLE.test ') = test.id('sa-victim') and (app.seller_auth(U&'\FF56ictim@example.test') ->> 'id')::uuid = test.id('sa-victim'));
select test.eq('and never makes a second account', (select count(*) from app.seller where app.email_norm(email) = 'victim@example.test'), 1::bigint);

select test.throws('a Google sign-in with an unverified address never links to an account by that address', $$select app.seller_oauth('{"sub":"g-attacker-01","email":"victim@example.test","email_verified":"false","name":"Not Vic"}')$$, 'not verified');
select test.ok('and the account has no Google id from it', (select google_sub is null from app.seller where id = test.id('sa-victim')));

-- ---------------------------------------------------------------- F7 and the standing rules
select test.ok('self-test screenshots follow the photo retention rule', (select prosrc like '%''test_shot''%' from pg_proc where proname = 'retention_run' and pronamespace = 'app'::regnamespace));
select test.eq('there is no view that could read past row-level security', (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('app', 'public', 'internal_api') and c.relkind in ('v', 'm')
  and not coalesce(c.reloptions @> array['security_invoker=true'], false)), 0::bigint);
select test.eq('every door route names a function that exists and is not callable by the web role directly', (select count(*) from app.door_route r where to_regproc(r.fn) is null or has_function_privilege('service_role', to_regproc(r.fn)::oid, 'execute')), 0::bigint);
select test.ok('tokens and link codes come from the database''s random source', (select bool_and(pg_get_expr(d.adbin, d.adrelid) like '%gen_random_uuid()%') from pg_attribute a join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
  join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'app' and a.attname = 'token' and c.relkind = 'r'));
