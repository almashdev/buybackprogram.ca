-- 0150: a sale or a lead that ended leaves no To do behind; one stuck email is one alert.
select test.suite('ended work');
select test.mk_staff('ew_sam', 'sales'), test.mk_staff('ew_ada', 'admin');
create function pg_temp.sale(p_tag text, p_status text) returns uuid language plpgsql as $$
declare v uuid := test.id('ew:' || p_tag); l uuid := test.id('ew:lead:' || p_tag);
begin
  insert into app.lead (id, kind, form, email, name, status) values (l, 'sell', 'estimator', p_tag || '@people.example', 'Lee Example', 'quoted');
  insert into app.sale (id, code, title, status, lead_id, contact, offer_cents, token) values (v, app.sale_code(), 'iPhone 13', p_status, l, jsonb_build_object('email', p_tag || '@people.example', 'name', 'Lee Example'), 10000, md5(p_tag) || md5(p_tag || 'x'));
  insert into app.todo (title, source, kind, role, url) values ('Send the prepaid label', 'sale_route:' || v, 'sale', 'intake', '/staff/sales/' || v), ('Answer the seller', 'sale_message:' || v, 'sale', 'sales', '/staff/sales/' || v);
  return v;
end $$;
create function pg_temp.open(p_tag text) returns text language sql as $$ select coalesce(string_agg(split_part(source, ':', 1), ',' order by source), '') from app.todo where done_at is null and source like '%' || test.id('ew:' || p_tag) $$;
select pg_temp.sale('gone', 'accepted'), pg_temp.sale('kept', 'accepted'), pg_temp.sale('asked', 'requested');
insert into app.payout (id, sale_id, amount_cents, status, kind) values (test.id('ew:pay'), test.id('ew:gone'), 10000, 'due', 'payout');
insert into app.todo (title, source, kind, role) values ('Pay the seller', 'payout_awx:' || test.id('ew:pay'), 'money', 'finance');
select app.offer_withdraw(jsonb_build_object('id', test.id('ew:gone'), 'reason', 'The seller changed their mind'));
select test.eq('a cancelled sale asks nobody for a label; the seller''s question stays', pg_temp.open('gone'), 'sale_message');
select test.eq('nor for its payout', (select count(*) from app.todo where done_at is null and source = 'payout_awx:' || test.id('ew:pay')), 0::bigint);
select test.eq('another sale keeps its To do', pg_temp.open('kept'), 'sale_message,sale_route');
select test.eq('its lead is lost, with the reason', (select status || ': ' || outcome_reason from app.lead where id = test.id('ew:lead:gone')), 'lost: Sale cancelled: The seller changed their mind');
insert into app.todo (title, source, kind, role, url) values ('Answer this lead', 'lead_unanswered:' || test.id('ew:lead:asked'), 'lead', 'sales', '/staff/leads/' || test.id('ew:lead:asked'));
select app.offer_withdraw(jsonb_build_object('id', test.id('ew:asked'), 'reason', 'We do not buy this model'));
select test.eq('a request cancelled before an offer tells the seller too', (select count(*) from app.notification_outbox where code = 'offer_withdrawn' and to_address = 'asked@people.example'), 1::bigint);
select test.eq('nobody is asked to answer its lead', pg_temp.open('lead:asked'), '');
select test.eq('with the reason', (select vars ->> 'reason' from app.notification_outbox where code = 'offer_withdrawn' and to_address = 'asked@people.example'), 'We do not buy this model');

insert into app.lead (id, kind, form, email, status) values (test.id('ew:half'), 'sell', 'auto', 'half@people.example', 'new');
insert into app.todo (title, source, kind, role, url) values ('Help them finish the form', 'lead_again:' || test.id('ew:half'), 'lead', 'sales', '/staff/leads/' || test.id('ew:half'));
insert into app.todo (title, source, kind, role, url) values ('Show the number', 'lead_phone_ask:' || test.id('ew:half') || ':' || test.id('staff:ew_sam'), 'lead', 'admin', '/staff/leads/' || test.id('ew:half'));
delete from app.lead where id = test.id('ew:half');
select test.eq('a deleted lead takes its To dos along', (select count(*) from app.todo where done_at is null and url like '%' || test.id('ew:half')), 0::bigint);

-- late email: tried, and its next try is later
update app.notification_outbox set status = 'suppressed' where status = 'queued';
select app.site_checks_run();
select app.notify('payout_failed', 'stuck@people.example', '{"amount":"$100","device_name":"iPhone 13","sale_code":"BB-AN0150"}', 'ew:stuck');
update app.notification_outbox set created_at = now() - interval '1 hour', attempts = 2, last_error = 'SES 503 for stuck@people.example', send_after = now() + interval '3 minutes' where to_address = 'stuck@people.example';
create function pg_temp.alerts() returns bigint language sql as $$ select count(*) from app.alert where staff_id = test.id('staff:ew_ada') and code like 'staff_site%' and title like '%' || (select name from app.site_check where code = 'outbox_stale') $$;
create temp table was as select pg_temp.alerts() n, (select count(*) from app.notification_outbox where code = 'staff_site_alert' and vars ->> 'check_code' = 'outbox_stale') mails;
select app.site_checks_run();
select test.eq('an email between two tries counts as late', (select ok from app.site_check where code = 'outbox_stale'), false);
update app.notification_outbox set send_after = now() - interval '1 minute' where to_address = 'stuck@people.example';
select app.site_checks_run();
select test.eq('one stuck email is one alert', pg_temp.alerts() - (select n from was), 1::bigint);
select test.eq('and no email about email', (select count(*) from app.notification_outbox where code = 'staff_site_alert' and vars ->> 'check_code' = 'outbox_stale') - (select mails from was), 0::bigint);
update app.notification_outbox set status = 'suppressed' where status = 'queued' and to_address like '%@people.example';

select test.ok('a request with no account has nobody to remind', not exists (select 1 from jsonb_array_elements(app.data_checks_view('{}') -> 'sales') x where (x ->> 'no_seller')::boolean is distinct from ((select seller_id from app.sale where id = (x ->> 'id')::uuid) is null)));

-- a sale from a phone call: its email address is added, then the offer goes out
select pg_temp.sale('call', 'requested');
update app.sale set contact = '{"name":"Lee Example"}' where id = test.id('ew:call');
update app.lead set email = null, phone = '+14165550142' where id = test.id('ew:lead:call');
select test.throws('an offer needs an address, and says where to add it', format('select app.offer_send(%L)', jsonb_build_object('id', test.id('ew:call'))), 'Messages with the seller');
select test.throws('a wrong address is refused', format('select app.sale_contact_set(%L)', jsonb_build_object('id', test.id('ew:call'), 'email', 'lee@nowhere')), 'does not look right');
select test.throws('and nothing at all', format('select app.sale_contact_set(%L)', jsonb_build_object('id', test.id('ew:call'), 'email', '', 'phone', ' ')), 'Enter an email');
select app.sale_contact_set(jsonb_build_object('id', test.id('ew:call'), 'email', ' Call@People.example ', 'phone', '(416) 555-0142'));
select test.eq('the sale holds both', (select contact ->> 'email' || ' ' || (contact ->> 'phone') from app.sale where id = test.id('ew:call')), 'call@people.example +14165550142');
select app.offer_send(jsonb_build_object('id', test.id('ew:call')));
select test.eq('and the offer goes there', (select count(*) from app.notification_outbox where code = 'offer_ready' and to_address = 'call@people.example'), 1::bigint);
select test.throws('an offer that is out keeps its address', format('select app.sale_contact_set(%L)', jsonb_build_object('id', test.id('ew:call'), 'email', 'other@people.example')), 'before the offer goes out');
create temp table tok as select s.token, l.token as asked from app.sale s join app.lead l on l.id = s.lead_id where s.id = test.id('ew:call');
update app.sale set status = 'expired' where id = test.id('ew:call');
select app.sale_contact_set(jsonb_build_object('id', test.id('ew:call'), 'email', 'other@people.example'));
select test.ok('another address gets a new link', (select token from app.sale where id = test.id('ew:call')) <> (select token from tok));
select test.ok('the link of the request too, which leads to the sale', (select token from app.lead where id = test.id('ew:lead:call')) <> (select asked from tok));
select test.eq('and the lead follows', (select email from app.lead where id = test.id('ew:lead:call')), 'other@people.example');
select test.eq('phone numbers in one form', (select array_agg(app.phone_plus(x)) from unnest(array['416-555-0142', '1 (416) 555 0142', '+442079460958', '555']) x), array['+14165550142', '+14165550142', '+442079460958', null]);
select test.eq('only Sales and Admins may', (select roles from app.door_route where route = 'staff_do:sale_contact_set'), '{sales}'::text[]);
update app.notification_outbox set status = 'suppressed' where status = 'queued' and to_address like '%@people.example';

insert into app.text_outbox (to_phone, body, staff_name, created_at, send_after) values ('+14165550143', 'Your label is ready.', 'Sam', now() - interval '9 hours', now() - interval '1 minute');
select test.ok('a text held for the morning counts from the morning', (select (x ->> 'written_at')::timestamptz > now() - interval '5 minutes' from jsonb_array_elements(app.texts_due(50)) x where x ->> 'to' = '+14165550143'));
delete from app.text_outbox where to_phone = '+14165550143';

-- Admin: a French opening is changed twice, and search engines are told again; a wrong link in a post is said in words
insert into app.model_intro_fr (model_id, body, source) select id, repeat('Un bon appareil. ', 5), 'admin' from app.device_model where slug = 'iphone-13' on conflict (model_id) do nothing;
select app.fr_intro_decide(jsonb_build_object('model_id', (select id from app.device_model where slug = 'iphone-13'), 'approve', 'true'));
update app.indexnow_queue set sent_at = now() where path = '/fr/valeur/iphone-13';
select app.fr_intro_decide(jsonb_build_object('model_id', (select id from app.device_model where slug = 'iphone-13'), 'approve', 'true', 'body', repeat('Un appareil fiable. ', 5)));
select test.ok('a changed French page is told again', (select sent_at is null from app.indexnow_queue where path = '/fr/valeur/iphone-13'));
select test.throws('a post links to our own site', $q$select app.social_save('{"body":"Sell your old phone today.","link":"https://example.test/x","publish_at":"2099-01-01T10:00"}')$q$, 'page of this site');
