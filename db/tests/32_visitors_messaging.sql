-- Release 3, part 5: sign-in mail kept out of the daily limit, messaging apps in Chats, lead intent, the live map,
-- the phone number box, greeting by name and address lookup.
select test.suite('visitors and messaging');
select test.mk_staff('vm_admin', 'admin'); select test.mk_staff('vm_sales', 'sales'); select test.mk_staff('vm_intake', 'intake');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
update app.device_price set set_on = current_date, active = true where true;

-- the email limit keeps room for sign-in mail
select app.notify('account_sign_in_link', 'signin@example.test', '{"link_token":"t","first_name":"Sam"}', null);
update app.notification_outbox set rendered_at = now(), subject = 's', html = 'h', body_text = 't' where to_address = 'signin@example.test';
select test.ok('a sign-in email is marked for the reserve', (select bool_or((r ->> 'signin')::boolean) from jsonb_array_elements(app.outbox_due(100) -> 'rows') r where r ->> 'to' = 'signin@example.test'));
select test.ok('the reserve is a setting', (app.outbox_due(1) ->> 'signin_reserve')::integer = 25);
select test.ok('customers have a reserve of their own', (app.outbox_due(1) ->> 'customer_reserve')::integer = 100);
-- sign-in mail first, then a customer's email, before a staff notice that has waited longer
select app.notify('payout_sent', 'reserve-seller@example.test', '{"first_name":"Sam"}', null), app.notify('payout_sent', 'reserve-staff@example.test', '{"first_name":"Lee"}', null);
update app.notification_outbox set rendered_at = now(), subject = 's', html = 'h', body_text = 't' where to_address in ('reserve-seller@example.test', 'reserve-staff@example.test');
update app.notification_outbox set category = 'staff', send_after = now() - interval '9 days' where to_address = 'reserve-staff@example.test';
update app.notification_outbox set claimed_at = null where claimed_at is not null; -- the runs above took them
create temp table due_order as select r ->> 'to' as t, n from jsonb_array_elements(app.outbox_due(100) -> 'rows') with ordinality x(r, n);
select test.ok('a sign-in email goes before the customer emails', (select n from due_order where t = 'signin@example.test') < (select n from due_order where t = 'reserve-seller@example.test'));
select test.ok('a customer email goes before a staff notice that has waited longer', (select n from due_order where t = 'reserve-seller@example.test') < coalesce((select n from due_order where t = 'reserve-staff@example.test'), 101));

-- messaging apps
select test.ok('a price question from Messenger gets the table price at once', (app.meta_inbound('{"channel":"messenger","from":"psid-1001","name":"Sam Example","text":"How much do you pay for an iPhone 13?","mid":"m-1"}') ->> 'ok')::boolean);
select test.ok('and it goes back through Messenger', exists (select 1 from app.meta_outbox o join app.chat c on c.id = o.chat_id where c.external_id = 'psid-1001' and o.body like '%iPhone 13%'));
select test.ok('a repeat delivery is ignored', (app.meta_inbound('{"channel":"messenger","from":"psid-1001","text":"How much do you pay for an iPhone 13?","mid":"m-1"}') ->> 'repeat')::boolean);
select app.meta_inbound('{"channel":"whatsapp","from":"15550100777","text":"Do you pick up from offices?","mid":"m-2"}');
select test.ok('anything else goes to a person', (select status = 'waiting' from app.chat where external_id = '15550100777') and exists (select 1 from app.alert where code = 'staff_chat_waiting' and staff_id = test.id('staff:vm_sales')));
select pg_temp.d('vm_sales', 'staff_do', 'chat_reply', jsonb_build_object('id', (select id from app.chat where external_id = '15550100777'), 'body', 'Yes, from 25 devices. Send us the list.'));
select test.ok('the answer goes back through WhatsApp', exists (select 1 from app.meta_outbox where to_id = '15550100777' and channel = 'whatsapp' and body like 'Yes, from 25%'));
update app.chat set last_in_at = now() - interval '25 hours' where external_id = '15550100777';
select test.throws('outside the app''s 24-hour window the answer is refused in plain words', format($$select pg_temp.d('vm_sales', 'staff_do', 'chat_reply', '{"id":"%s","body":"Hello again"}')$$, (select id from app.chat where external_id = '15550100777')), 'within 24 hours');
select app.meta_result(jsonb_build_array(jsonb_build_object('id', (select id from app.meta_outbox where to_id = '15550100777' limit 1), 'ok', true)));
select test.ok('a sent answer is marked sent', (select status = 'sent' from app.meta_outbox where to_id = '15550100777' limit 1));

-- lead intent
insert into app.lead (id, kind, form, email, message, intent_score) values (test.id('vm-lead'), 'bulk', 'bulk', 'office@example.test', 'We need to sell 40 laptops before the end of the month.', 30);
select test.ok('a lead with words waits for its reading', exists (select 1 from jsonb_array_elements(app.intent_take(20)) x where x ->> 'id' = test.id('vm-lead')::text));
select app.intent_set(jsonb_build_object('id', test.id('vm-lead'), 'readiness', 'ready', 'deadline', true, 'devices', 40, 'summary', 'Ready, 40 laptops, this month', 'source', 'rules'));
select test.ok('the reading raises the score within its bounds', (select intent_score = 65 and intent_level = 'warm' and ai_intent ->> 'readiness' = 'ready' from app.lead where id = test.id('vm-lead')));
select app.intent_set(jsonb_build_object('id', test.id('vm-lead'), 'readiness', 'ready', 'deadline', true, 'devices', 40));
select test.ok('a lead is read once', (select intent_score = 65 from app.lead where id = test.id('vm-lead')));

-- live map and interest
insert into app.visitor_session (sid, vid, path, pages) values (test.id('vm-sid')::uuid, 'vm-visitor-0001', '/worth/iphone-13', 3);
insert into app.visitor_signal (visitor, kind, path) values ('vm-visitor-0001', 'page_view', '/worth/iphone-13'), ('vm-visitor-0001', 'page_view', '/worth/iphone-13'), ('vm-visitor-0001', 'page_view', '/sell/ipad-air-5/toronto');
select app.visitor_place(jsonb_build_object('sid', test.id('vm-sid'), 'city', 'Hamilton', 'region', 'ON', 'country', 'CA', 'lat', '43.2557', 'lng', '-79.8711'));
select test.ok('the city is kept rounded, never the exact spot', (select city = 'Hamilton' and lat = 43.3 and lng = -79.9 from app.visitor_session where sid = test.id('vm-sid')::uuid));
select test.ok('the map shows the visitor and the models they looked at', (select bool_or(v ->> 'city' = 'Hamilton' and v -> 'models' -> 0 ->> 'slug' = 'iphone-13') from jsonb_array_elements(pg_temp.d('vm_sales', 'staff_read', 'live_map') -> 'visitors') v));
select test.throws('Intake does not see the live map', $$select pg_temp.d('vm_intake', 'staff_read', 'live_map')$$, 'Sales and administrators');

-- phone number box
select test.throws('a number needs its area code', $$select app.phone_box('{"phone":"5550100"}')$$, 'area code');
select app.phone_box('{"phone":"+15550100456","ip_key":"vm-ip","path":"/worth/iphone-13","visitor":"vm-visitor-0001"}');
select test.ok('a call back becomes a lead in the pool with its next step', exists (select 1 from app.lead where phone = '+15550100456' and form = 'callback' and next_step = 'Call back' and owner_id is null));
select app.phone_box('{"phone":"+15550100457","ip_key":"vm-ip"}'); select app.phone_box('{"phone":"+15550100458","ip_key":"vm-ip"}');
select test.throws('one connection may ask a few times a day', $$select app.phone_box('{"phone":"+15550100459","ip_key":"vm-ip"}')$$, 'already have your number');

-- greeting by name
select pg_temp.d('vm_sales', 'staff_do', 'greeting_set', '{"greeting_name":"Jo"}');
select test.ok('the staff home greets by the chosen name', pg_temp.d('vm_sales', 'staff_read', 'greeting') ->> 'name' = 'Jo');

-- address lookup
insert into app.postal_area (fsa, city, province) values ('L8P', 'Hamilton', 'ON');
select test.ok('a postal code gives the province, the town and the right format', app.address_parts('l8p4r5') = '{"city": "Hamilton", "postal": "L8P 4R5", "province": "ON"}'::jsonb);
select test.ok('every province letter is known', app.postal_province('V6B1A1') = 'BC' and app.postal_province('H2X 1Y4') = 'QC' and app.postal_province('A1C') = 'NL' and app.postal_province('D1A') is null);
select test.ok('towns are suggested from the place table', jsonb_array_length(app.town_suggest('Ham')) >= 1);
update app.usage_rule set daily_limit = 2 where service = 'maps'; delete from app.usage_day where service = 'maps';
select test.ok('provider lookups stop at the daily cap', app.maps_take() and app.maps_take() and not app.maps_take());
update app.usage_rule set daily_limit = 300 where service = 'maps'; delete from app.usage_day where service = 'maps';
