-- Lead capture, emails, claims and timers (release 1 acceptance 2), number masking, calls first, lead hold, consent.
select test.suite('leads');
create temp table lq as select (app.quote_make('{"model":"iphone-15","storage":"128GB","condition":"like-new"}') ->> 'quote_id') id;
create temp table l1 as select app.lead_capture(jsonb_build_object('kind', 'sell', 'name', 'Sam Seller', 'email', 'Sam@Example.test', 'phone', '+15550100101', 'quote_id', (select id from lq), 'dedupe_key', 'k1', 'device', '{"route":"mail"}'::jsonb)) r;
select test.eq('a sell request makes one lead', (select count(*) from app.lead where dedupe_key = 'k1'), 1::bigint);
select test.eq('the same request again makes no second lead', (app.lead_capture(jsonb_build_object('kind', 'sell', 'email', 'sam@example.test', 'quote_id', (select id from lq), 'dedupe_key', 'k1')) ->> 'duplicate'), 'true');
select test.eq('the quote is carried into the lead', (select value_cents from app.lead where dedupe_key = 'k1'), 52000);
select test.eq('the seller gets sell_request_received once', (select count(*) from app.notification_outbox where code = 'sell_request_received' and to_address = 'sam@example.test'), 1::bigint);
select test.eq('with the quote in it', (select vars ->> 'quote_price' from app.notification_outbox where code = 'sell_request_received' and to_address = 'sam@example.test'), '$520');
select test.ok('every active Sales and Admin member gets staff_sell_request_new and an alert', (select count(*) from app.notification_outbox where code = 'staff_sell_request_new') = (select count(*) from app.staff where active and role in ('sales', 'admin')) and (select count(*) from app.alert where code = 'staff_sell_request_new') = (select count(*) from app.staff where active and role in ('sales', 'admin')));
select test.eq('consent is recorded for BuyBack only, implied', (select brand_id || '/' || basis from app.contact_consent where email = 'sam@example.test'), 'buyback/implied');
select app.lead_capture('{"kind":"bulk","name":"Bea Bulk","email":"bea@example.test","company":"Example Dental Group","device_count":"26 to 50","consent_marketing":true}');
select test.ok('a bulk enquiry makes one lead and both emails', (select count(*) from app.lead where kind = 'bulk') = 1 and exists (select 1 from app.notification_outbox where code = 'bulk_enquiry_received' and to_address = 'bea@example.test') and exists (select 1 from app.notification_outbox where code = 'staff_bulk_enquiry_new'));
select test.ok('a ticked box is express consent', app.may_market_email('bea@example.test'));
select test.throws('a form with no way to reply is refused in plain words', $$select app.lead_capture('{"kind":"contact","name":"No Contact"}')$$, 'email address or a phone number');
select test.throws('a bulk enquiry needs the company', $$select app.lead_capture('{"kind":"bulk","email":"x@example.test"}')$$, 'Company name is required');
-- masking and claims
select test.ok('Sales see a masked number on a lead they do not hold', (select app.door(test.id('staff:sales'), 'aal2', 'staff_read', 'lead_get', jsonb_build_object('id', id)) ->> 'phone' like '%•%' from app.lead where dedupe_key = 'k1'));
select app.door(test.id('staff:sales'), 'aal2', 'staff_do', 'lead_claim', jsonb_build_object('id', id)) from app.lead where dedupe_key = 'k1';
select test.ok('claiming shows the number', (select app.door(test.id('staff:sales'), 'aal2', 'staff_read', 'lead_get', jsonb_build_object('id', id)) ->> 'phone' = '+15550100101' from app.lead where dedupe_key = 'k1'));
select test.mk_staff('sales2', 'sales');
select test.throws('a claimed lead cannot be claimed by someone else', format($$select app.door(%L, 'aal2', 'staff_do', 'lead_claim', '{"id":"%s"}')$$, test.id('staff:sales2'), (select id from app.lead where dedupe_key = 'k1')), 'already claimed');
select test.throws('calls first: an email cannot be the first contact when a number was left', format($$select app.door(%L, 'aal2', 'staff_do', 'lead_note_add', '{"id":"%s","kind":"email","body":"sent offer"}')$$, test.id('staff:sales'), (select id from app.lead where dedupe_key = 'k1')), 'Call this seller first');
select app.door(test.id('staff:sales'), 'aal2', 'staff_do', 'lead_note_add', jsonb_build_object('id', id, 'kind', 'call', 'body', 'spoke, sending offer')) from app.lead where dedupe_key = 'k1';
select test.ok('logging the call is the first reply', (select first_reply_at is not null and status = 'contacted' from app.lead where dedupe_key = 'k1'));
select test.throws('closing as lost needs a reason', format($$select app.door(%L, 'aal2', 'staff_do', 'lead_set_status', '{"id":"%s","status":"lost"}')$$, test.id('staff:sales'), (select id from app.lead where dedupe_key = 'k1')), 'Reason is required');
-- timers
update app.lead set created_at = now() - interval '11 minutes' where kind = 'bulk';
select test.eq('an unclaimed lead raises the alert after the setting', (app.leads_tick() ->> 'alerted')::integer, 1);
select test.eq('and only once', (app.leads_tick() ->> 'alerted')::integer, 0);
select test.ok('the alert is urgent and emailed', exists (select 1 from app.alert where code = 'staff_sell_request_waiting' and tier = 'urgent') and exists (select 1 from app.notification_outbox where code = 'staff_sell_request_waiting'));
select app.door(test.id('staff:sales2'), 'aal2', 'staff_do', 'lead_claim', jsonb_build_object('id', id)) from app.lead where kind = 'bulk';
update app.lead set claimed_at = now() - interval '31 minutes' where kind = 'bulk';
select test.eq('a claim with no reply lapses back to the pool', (app.leads_tick() ->> 'lapsed')::integer, 1);
select test.ok('the lead is unowned again', (select owner_id is null from app.lead where kind = 'bulk'));
update app.lead set first_reply_due_at = now() - interval '1 minute' where kind = 'bulk';
select test.eq('a lead past the first reply target gets a to-do', app.leads_tick() ->> 'todos', '1');
select test.eq('and only one', app.leads_tick() ->> 'todos', '0');
select app.door(test.id('staff:sales'), 'aal2', 'staff_do', 'lead_hold', jsonb_build_object('id', id)) from app.lead where kind = 'bulk';
select test.ok('a hold is recorded for the person on the call', (select hold_until > now() and hold_by = test.id('staff:sales') from app.lead where kind = 'bulk'));
select test.throws('while it is held', format($$select app.door(%L, 'aal2', 'staff_do', 'lead_claim', '{"id":"%s"}')$$, test.id('staff:sales2'), (select id from app.lead where kind = 'bulk')), 'held for a colleague');
-- the person on the call takes the lead and gives it back: their own hold ends with it (REQ-136)
select app.door(test.id('staff:sales'), 'aal2', 'staff_do', c, jsonb_build_object('id', (select id from app.lead where kind = 'bulk'))) from unnest(array['lead_claim', 'lead_release']) c;
select test.ok('a lead that is given back is free at once', (select owner_id is null and hold_until is null and hold_by is null from app.lead where kind = 'bulk'));
-- the phone line
select test.eq('a number on a lead is found for the hub', app.customer_lookup('+15550100101') ->> 'found', 'true');
select app.missed_call('+15550100777');
select test.ok('a missed call from an unknown number makes a call-back to-do with no number in the title', exists (select 1 from app.todo where kind = 'callback' and title !~ '\d{4}'));
select test.ok('no call script names the business in a greeting', not exists (select 1 from app.call_script where body::text ~* 'thank you for calling|buyback program'));
-- the saved quote
select app.quote_keep(jsonb_build_object('quote_id', (app.quote_make('{"model":"iphone-16","storage":"128GB","condition":"good"}') ->> 'quote_id'), 'email', 'kay@example.test'));
update app.quote set created_at = now() - interval '2 hours' where contact_email = 'kay@example.test';
select test.eq('a saved quote with no request gets a reminder', app.leads_tick() ->> 'continue', '1');
select test.eq('only once', app.leads_tick() ->> 'continue', '0');
select test.ok('by email, in the catalogue', exists (select 1 from app.notification_outbox where code = 'sell_continue_request' and to_address = 'kay@example.test'));
-- the seller's page
select test.ok('the request page shows the quote and no staff data', (select app.my_request(token) -> 'quote' ->> 'unit_price_cents' = '52000' and not (app.my_request(token) ? 'owner_id') from app.lead where dedupe_key = 'k1'));
select test.ok('a short or wrong token shows nothing', app.my_request('abc') is null);
