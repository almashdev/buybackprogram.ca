-- Release 3 (from the staged growth tests): reviews only after a payout and only when real, bonus codes on an offer, the prize game, partners, campaigns.
select test.suite('growth');
create function pg_temp.door(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
update app.device_price set set_on = current_date, active = true where true;
-- reviews
create temp table paid as select s.* from app.sale s where s.status = 'paid_out' and s.kind = 'online' and exists (select 1 from app.payout y where y.sale_id = s.id and y.status = 'sent') order by s.created_at limit 1;
select test.throws('a sale that is not paid cannot be reviewed', format($$select app.review_submit('%s', '{"rating":5,"body":"Fast and friendly service."}')$$, (select token from app.sale where status = 'received' limit 1)), 'once your sale is paid');
update app.sale set paid_at = now() - interval '4 days', final_cents = offer_cents - 1000 where id = (select id from paid);
select test.ok('no review request for a sale repriced down after inspection', (app.growth_tick() ->> 'review_requests')::integer = 0);
update app.sale set final_cents = offer_cents where id = (select id from paid);
select test.ok('the review request goes once, some days after the payout', (app.growth_tick() ->> 'review_requests')::integer >= 1 and (app.growth_tick() ->> 'review_requests')::integer = 0);
select test.ok('to the seller of the paid sale', exists (select 1 from app.notification_outbox where code = 'review_request' and vars ->> 'sale_code' = (select code from paid)));
select test.throws('a review needs a sentence', format($$select app.review_submit('%s', '{"rating":5,"body":"ok"}')$$, (select token from paid)), 'at least a sentence');
select app.review_submit((select token from paid), '{"rating":5,"body":"Quick payout and a fair price for my phone."}');
select test.throws('one review per sale', format($$select app.review_submit('%s', '{"rating":1,"body":"Changed my mind about it."}')$$, (select token from paid)), 'already reviewed');
select test.eq('a review is not public before a person has looked at it', (app.reviews_public(null, 10) ->> 'count')::integer, 0);
select test.throws('hiding a review needs a reason', format($$select pg_temp.door('sales', 'staff_do', 'review_decide', '{"id":"%s","publish":false}')$$, (select id from app.review limit 1)), 'Reason is required');
select pg_temp.door('sales', 'staff_do', 'review_decide', jsonb_build_object('id', (select id from app.review limit 1), 'publish', true));
select test.ok('published as written, under a first name and initial, for its model', (select r ->> 'body' = 'Quick payout and a fair price for my phone.' and r ->> 'name' ~ '^[A-Z][a-z]+ [A-Z]\.$' from jsonb_array_elements(app.reviews_public('iphone-15', 10) -> 'rows') r limit 1));
select test.ok('no star rating in markup below the minimum number of reviews', (app.reviews_public(null, 10) ->> 'average') is null and (app.reviews_public(null, 10) ->> 'count')::integer = 1);
select test.ok('staff were told and the decision is audited', exists (select 1 from app.notification_outbox where code = 'staff_review_received') and exists (select 1 from app.audit_log where action = 'review_published'));
-- the prize game: drawn by the database, one code per person
select test.eq('the browser gets when to show the game and no prize', (select string_agg(k, ',' order by k) from jsonb_object_keys(app.game_cfg()) k), 'exit,on,pages,per_visit,reshow_days,seconds');
create temp table g1 as select app.game_start('{"visitor":"visitor-aaaaaaaa","kind":"wheel","ip_key":"k1"}') j;
select test.ok('a play draws one active prize', (select (j ->> 'ok')::boolean and j #>> '{prize,id}' in (select id from app.game_prize where active) and length(j ->> 'token') = 64 from g1));
select test.eq('playing again keeps the same prize', (app.game_start('{"visitor":"visitor-aaaaaaaa","kind":"scratch","ip_key":"k1"}') ->> 'token'), (select j ->> 'token' from g1));
select test.throws('a claim needs an email address', format($$select app.game_claim('{"token":"%s"}')$$, (select j ->> 'token' from g1)), 'email address');
create temp table c1 as select app.game_claim(jsonb_build_object('token', (select j ->> 'token' from g1), 'email', 'Winner@Example.test', 'first_name', 'Wren', 'marketing', true)) j;
select test.ok('a claim makes a code, a lead and the code email', (select (select cents from app.bonus_code where code = j ->> 'code') = (select cents from app.game_prize where id = (select g1.j #>> '{prize,id}' from g1)) from c1)
  and exists (select 1 from app.lead where kind = 'game' and email = 'winner@example.test' and source = 'prize game') and exists (select 1 from app.notification_outbox where code = 'game_code' and to_address = 'winner@example.test'));
select test.throws('a prize is claimed once', format($$select app.game_claim('{"token":"%s","email":"winner@example.test"}')$$, (select j ->> 'token' from g1)), 'already been claimed');
select app.game_start('{"visitor":"visitor-bbbbbbbb","ip_key":"k2"}');
select test.throws('one code per person inside the replay window', format($$select app.game_claim('{"token":"%s","email":"winner@example.test"}')$$, (select token from app.game_play where visitor = 'visitor-bbbbbbbb')), 'already sent to this address');
select test.eq('a claimed visitor is not offered the game again', app.game_start('{"visitor":"visitor-aaaaaaaa","ip_key":"k1"}') ->> 'reason', 'claimed');
-- the code adds to the winner's offer by itself, once, and comes back when the offer ends
update app.bonus_code set min_sale_cents = 0 where code = (select j ->> 'code' from c1);
create temp table wl as select (app.lead_capture(jsonb_build_object('kind', 'sell', 'name', 'Wren Winner', 'email', 'winner@example.test', 'dedupe_key', 'win-1', 'quote_id', app.quote_make('{"model":"iphone-13","storage":"128GB","condition":"good"}') ->> 'quote_id')) ->> 'id')::uuid lead_id;
select pg_temp.door('sales', 'staff_do', 'offer_create', jsonb_build_object('lead_id', (select lead_id from wl)));
select test.ok('the bonus is added to the offer', (select s.bonus_code = (select j ->> 'code' from c1) and s.bonus_cents = c.cents and s.offer_cents = (select sum(unit_cents) from app.sale_device where sale_id = s.id) + c.cents from app.sale s join app.bonus_code c on c.code = s.bonus_code where s.lead_id = (select lead_id from wl)));
select test.eq('and the code is used up', (select uses from app.bonus_code where code = (select j ->> 'code' from c1)), 1);
select pg_temp.door('sales', 'staff_do', 'offer_withdraw', jsonb_build_object('id', (select id from app.sale where lead_id = (select lead_id from wl)), 'reason', 'Test'));
select test.eq('a cancelled offer gives the code back', (select uses from app.bonus_code where code = (select j ->> 'code' from c1)), 0);
select test.throws('Sales cannot change the prizes', $$select pg_temp.door('sales', 'admin_do', 'game_prize_save', '{"id":"bonus_5","cents":500,"weight":1}')$$, 'administrators');
select test.eq('the odds shown to Admin add up to 100', (select round(sum((x ->> 'odds_pct')::numeric)) from jsonb_array_elements(pg_temp.door('admin', 'admin_read', 'games_admin') -> 'prizes') x), 100::numeric);
-- partners
select pg_temp.door('admin', 'admin_do', 'partner_save', '{"name":"Example Repair Shop","commission_cents":1000}');
create temp table pl as select (app.lead_capture(jsonb_build_object('kind', 'sell', 'name', 'Pat Partner', 'email', 'pat@example.test', 'dedupe_key', 'partner-1', 'utm', '{"ref":"example-repair-shop"}'::jsonb, 'quote_id', app.quote_make('{"model":"iphone-13","storage":"128GB","condition":"good"}') ->> 'quote_id')) ->> 'id')::uuid lead_id;
select test.ok('a lead through a partner link is tied to the partner', (select partner_id = (select id from app.partner where slug = 'example-repair-shop') and source = 'partner' from app.lead where id = (select lead_id from pl)));
create temp table pt as select app.accept_now((select token from app.lead where id = (select lead_id from pl))) ->> 'token' t;
select app.seller_act((select t from pt), null, null, 'accept', '{"name":"Pat Q Partner","address":{"line1":"2 Example St","city":"Toronto","province":"ON","postal":"M5V1A1"},"payout_method":"etransfer","payout_detail":"ap@example.test","declares":{"owner":true,"not_stolen":true,"signed_out":true,"truthful":true}}');
update app.sale set status = 'received' where token = (select t from pt);
update app.sale set status = 'inspected', final_cents = offer_cents where token = (select t from pt);
update app.sale set status = 'paid_out', paid_at = now() where token = (select t from pt);
select test.eq('a paid sale earns the partner their commission, once', (select sum(cents) from app.partner_earning where partner_id = (select id from app.partner where slug = 'example-repair-shop'))::integer, 1000);
select test.ok('the partner page shows what is owed and no seller details', (select app.partner_portal(token) ->> 'owed_cents' = '1000' and app.partner_portal(token)::text not like '%pat@example.test%' and app.partner_portal(token)::text not like '%Partner%Pat%' from app.partner where slug = 'example-repair-shop'));
-- a partner is paid by an approved statement (0183): the payment of the sale is sent, Finance checks it, an Admin approves it
select test.throws('without an approved statement nothing is paid', format($$select pg_temp.door('admin', 'admin_do', 'partner_pay', %L)$$, jsonb_build_object('id', (select id from app.partner where slug = 'example-repair-shop'), 'reference', 'ET-1234')), 'approved statement');
update app.payout set status = 'sent', sent_at = now(), reference = 'ET-1233' where sale_id = (select id from app.sale where token = (select t from pt));
select test.mk_staff('partner_fin', 'finance');
update app.setting set value = '0' where key = 'partner_min_payout_cents';
insert into app.partner_statement (partner_id, month) select id, date_trunc('month', now() at time zone 'America/Toronto')::date from app.partner where slug = 'example-repair-shop';
select app.door(test.id('staff:partner_fin'), 'aal2', 'staff_do', 'partner_statement_check', jsonb_build_object('id', (select id from app.partner_statement)));
select pg_temp.door('admin', 'admin_do', 'partner_statement_approve', jsonb_build_object('id', (select id from app.partner_statement)));
update app.setting set value = '2500' where key = 'partner_min_payout_cents';
select pg_temp.door('admin', 'admin_do', 'partner_pay', jsonb_build_object('id', (select id from app.partner where slug = 'example-repair-shop'), 'reference', 'ET-1234'));
select test.eq('paying the partner clears what is owed', (select app.partner_portal(token) ->> 'owed_cents' from app.partner where slug = 'example-repair-shop'), '0');
-- campaigns: consent only, unsubscribed never, paced, with the unsubscribe link
select app.unsubscribe_email('one@example.test');
create temp table cp as select (pg_temp.door('admin', 'admin_do', 'campaign_save', '{"subject":"Prices are up on iPhone 15 this week","body":"We raised what we pay for the iPhone 15 family. Get a fresh quote in a minute.","audience":"all","button_label":"Get my price"}') ->> 'id')::uuid id;
select pg_temp.door('admin', 'admin_do', 'setting_set', '{"key":"marketing_per_day","value":1}');
create temp table cs as select pg_temp.door('admin', 'admin_do', 'campaign_send', jsonb_build_object('id', (select id from cp))) j;
select test.ok('a campaign goes only to people who may get marketing', (select (j ->> 'queued')::integer >= 1 from cs) and not exists (select 1 from app.notification_outbox where code = 'marketing_campaign' and to_address = 'one@example.test')
  and exists (select 1 from app.notification_outbox where code = 'marketing_campaign' and to_address = 'winner@example.test'));
select test.ok('every campaign email is marketing with its unsubscribe link', (select bool_and(category = 'marketing' and unsubscribe_url is not null) from app.notification_outbox where code = 'marketing_campaign'));
select test.ok('it is paced by the day''s cap', (select count(*) filter (where send_after <= now() + interval '1 minute') <= 1 from app.notification_outbox where code = 'marketing_campaign'));
select test.throws('a campaign is sent once', format($$select pg_temp.door('admin', 'admin_do', 'campaign_send', '{"id":"%s"}')$$, (select id from cp)), 'not a draft');
select pg_temp.door('admin', 'admin_do', 'setting_set', '{"key":"marketing_per_day","value":90}');
-- comeback: a week after a quote with no sale, with today's price, only with consent
insert into app.contact_consent (email, brand_id, channel, status, basis) values ('comeback@example.test', 'buyback', 'email', 'granted', 'express');
create temp table cq as select (app.quote_make('{"model":"iphone-14","storage":"128GB","condition":"good"}') ->> 'quote_id')::uuid id;
update app.quote set contact_email = 'comeback@example.test', created_at = now() - interval '8 days' where id = (select id from cq);
select app.growth_tick();
select test.ok('the one-week comeback email carries today''s table price', (select vars ->> 'quote_price' = app.money((select dp.price_cents from app.device_price dp join app.device_model m on m.id = dp.model_id where m.slug = 'iphone-14' and dp.storage = '128GB' and dp.condition = 'good')) from app.notification_outbox where code = 'comeback_1w' and to_address = 'comeback@example.test'));
select app.growth_tick();
select test.eq('and is sent once', (select count(*) from app.notification_outbox where code = 'comeback_1w' and to_address = 'comeback@example.test'), 1::bigint);
-- holiday greetings (REQ-132, 0133): consent, address and switches first; one code an offer, once a person, with a cap and a last day
create temp table hday as select '2027-07-01 15:00Z'::timestamptz t, '2027-07-01'::date d;
select test.eq('greetings are on (0154)', (select enabled from app.greeting_settings), true);
update app.greeting_settings set enabled = false where id;
select test.eq('no mailing address: no greeting may go', app.greeting_room((select t from hday)), -1);
update app.setting set value = '"100 Example Street, Toronto"' where key = 'company_address';
select test.ok('off: no room and no run on a holiday, with all else in place', app.greeting_room((select t from hday)) = 0 and app.greeting_open((select t from hday)) = 'off' and not exists (select 1 from app.greeting_run));
update app.greeting_settings set enabled = true where id;
-- greetings wait for the STOP list of the shared line (0143)
select app.text_stops_set('[]');
update app.setting set value = '0' where key = 'marketing_per_day';
select test.eq('marketing email off: no greeting may go', app.greeting_room((select t from hday)), -1);
update app.setting set value = '90' where key = 'marketing_per_day';
update app.setting set value = '7' where key = 'email_daily_cap';
select test.eq('greetings get at most half of the day''s email limit', app.greeting_room((select t from hday)), 3);
insert into app.lead (name, email, kind) values ('Staff Person', 'greet-staff@example.test', 'contact'), ('Una Upset', 'greet-upset@example.test', 'contact'), ('No Consent', 'greet-none@example.test', 'contact'), ('Gail Guest', 'greet-two@example.test', 'contact');
insert into app.contact_consent (email, brand_id, channel, status, basis) select e, 'buyback', 'email', 'granted', 'express' from unnest(array['greet-staff@example.test', 'greet-upset@example.test', 'greet-two@example.test']) e;
insert into app.staff (id, email, name, role) values (gen_random_uuid(), 'greet-staff@example.test', 'Staff Person', 'sales');
insert into app.dispute (kind, reason, sale_id, lead_id, amount_cents, respond_by, claim) select 'payout', 'deduction', (select id from paid), id, 100, '2027-08-01', 'They ask for more.' from app.lead where email = 'greet-upset@example.test';
select test.ok('a greeting opens for the day', app.greeting_open((select t from hday)) like 'canada_day: %');
select test.ok('only people who agreed: no staff, no open dispute, no unsubscribed', (select bool_or(email = 'greet-two@example.test') and bool_or(email = 'winner@example.test')
  and not bool_or(email in ('greet-staff@example.test', 'greet-upset@example.test', 'greet-none@example.test', 'one@example.test')) from app.greeting_send));
create temp table gn as select x.* from jsonb_array_elements(app.greeting_next(2, (select t from hday))) j, jsonb_to_record(j) x(run_id uuid, email text, points integer, offer jsonb);
select test.ok('it carries the code and never points', (select count(*) = 2 and bool_and(points = 0 and offer ->> 'code' = 'CANADADAYGIFT27') from gn));
select test.ok('each person is written to once', (select bool_and(app.greeting_queue(run_id, email, 'Happy Canada Day', '<p>x</p>', 'x', 'https://example.test/u', (select t from hday))) from gn)
  and (select not bool_or(app.greeting_queue(run_id, email, 'Happy Canada Day', '<p>x</p>', 'x', 'https://example.test/u', (select t from hday))) from gn));
select test.ok('the written email is ready for the outbox, as marketing', (select count(*) = 2 and bool_and(rendered_at is not null and category = 'marketing' and code = 'holiday_greeting') from app.notification_outbox where template = 'holiday_greeting'));
select test.eq('what went is taken off the day''s share', app.greeting_room((select t from hday)), 1);
update app.setting set value = '""' where key = 'company_address';
select app.greeting_room((select t from hday));
select test.eq('switched off: a greeting still waiting to leave is stopped', (select count(*) from app.notification_outbox where template = 'holiday_greeting' and status = 'queued'), 0::bigint);
update app.setting set value = '500' where key = 'email_daily_cap';
-- the code: one sale each, by hand, so only the code decides
create function pg_temp.greet_lead(p_email text, p_phone text, p_code text default 'CANADADAYGIFT27') returns uuid language sql as $$
  insert into app.lead (name, email, phone, kind, bonus_code) values ('Greet', p_email, p_phone, 'sell', p_code) returning id $$;
create function pg_temp.greet_offer(l uuid, p_email text, p_phone text, p_cents integer) returns uuid language plpgsql as $$
declare s uuid;
begin
  insert into app.sale (code, lead_id, title, offer_cents, contact, status) values (app.sale_code(), l, 'Test', p_cents, jsonb_strip_nulls(jsonb_build_object('email', p_email, 'phone', p_phone)), 'requested') returning id into s;
  return s;
end $$;
create function pg_temp.greet_sale(p_email text, p_phone text, p_cents integer) returns uuid language sql as $$ select pg_temp.greet_offer(pg_temp.greet_lead(p_email, p_phone), p_email, p_phone, p_cents) $$;
create temp table gl as select app.lead_capture('{"kind":"sell","name":"Long","email":"long@example.test","device":{"model_name":"iPhone 13"},"bonus_code":"valentinesdaygift2702"}') ->> 'id' id;
select test.eq('a long code is kept with the request', (select bonus_code from app.lead where id::text = (select id from gl)), 'VALENTINESDAYGIFT2702');
create temp table gs as select pg_temp.greet_sale('g1@example.test', '+15550100001', 40000) a, pg_temp.greet_sale('g2@example.test', null, 300000) b;
select test.eq('the code adds its percent to the offer', (select bonus_cents || '/' || offer_cents from app.sale where id = (select a from gs)), '2000/42000');
select test.eq('and never more than its cap', (select bonus_cents || '/' || offer_cents from app.sale where id = (select b from gs)), '5000/305000');
create temp table g2 as select pg_temp.greet_sale('G1@example.test', null, 40000) id union all select pg_temp.greet_sale('g1-other@example.test', '+15550100001', 40000);
select test.ok('once a person: not again by email, nor by phone under another address', (select count(*) = 2 and bool_and(bonus_code is null and offer_cents = 40000) from app.sale where id in (select id from g2)));
insert into app.bonus_code (code, cents, source, email, expires_at) values ('OWNCODE22', 1000, 'manual', 'g3@example.test', now() + interval '9 days');
create temp table g3 as select pg_temp.greet_sale('g3@example.test', null, 40000) id;
select test.ok('one code an offer: the person''s own code stays for the next sale', (select bonus_cents = 2000 from app.sale where id = (select id from g3)) and (select uses = 0 from app.bonus_code where code = 'OWNCODE22'));
-- an offer that ended gives the code back; sent again after the code went elsewhere, it goes without
update app.sale set status = 'offered' where id = (select a from gs);
update app.sale set status = 'expired' where id = (select a from gs);
create temp table g4 as select pg_temp.greet_sale('g1@example.test', '+15550100001', 40000) id;
select test.eq('an offer that ended gives the code back', (select bonus_code from app.sale where id = (select id from g4)), 'CANADADAYGIFT27');
update app.sale set status = 'offered' where id = (select a from gs);
select test.ok('and sent again it does not count twice', (select bonus_code is null and bonus_cents = 0 and offer_cents = 40000 and not choices ? 'bonus_code' from app.sale where id = (select a from gs)));
-- worth less at the inspection: the bonus is that percent of what was found
update app.setting set value = 'false' where key = 'device_test_required';
insert into app.sale_device (sale_id, n, model_name, quoted_condition, unit_cents, graded_condition, graded_at, final_unit_cents) values ((select b from gs), 1, 'Test', 'good', 300000, 'fair', now(), 20000);
insert into app.document (kind, sale_id, storage_key, content_type, bytes, sha256) values ('intake_photo', (select b from gs), 'greet/1.jpg', 'image/jpeg', 1, 'x');
alter table app.sale disable trigger user; -- the steps before the bench are not what is tested here
update app.sale set status = 'received', received_at = now() where id = (select b from gs);
alter table app.sale enable trigger user;
select pg_temp.door('admin', 'staff_do', 'intake_finish', jsonb_build_object('id', (select b from gs), 'reason', 'Another model than described.', 'evidence_override', 'Checked by hand for this test'));
select test.eq('a device worth less brings the bonus down with it', (select bonus_cents || '/' || final_cents from app.sale where id = (select b from gs)), '1000/21000');
update app.setting set value = 'true' where key = 'device_test_required';
-- a device that goes back to its seller gives the code back
alter table app.sale disable trigger user; -- only the state matters here, not the steps to it
create temp table g6 as select st, pg_temp.greet_sale('g6-' || st || '@example.test', null, 40000) id from unnest(array['return_due', 'returned', 'paid_out']) st;
update app.sale s set status = g6.st, bonus_code = 'CANADADAYGIFT27' from g6 where s.id = g6.id;
alter table app.sale enable trigger user;
create temp table g6b as select st, pg_temp.greet_sale('g6-' || st || '@example.test', null, 40000) id from g6;
select test.eq('a sale that ended in a return does not use up the code, a paid one does', (select string_agg(st || ' ' || coalesce(s.bonus_code, 'none'), ', ' order by st) from g6b x join app.sale s on s.id = x.id),
  'paid_out none, return_due CANADADAYGIFT27, returned CANADADAYGIFT27');
-- typed in time, offered after the last day: the seller keeps it, also when the ended offer is sent again
create temp table g7 as select pg_temp.greet_lead('g7@example.test', null) l;
update app.lead set created_at = now() - interval '2 days' where id = (select l from g7);
insert into app.bonus_code (code, cents, source, expires_at, max_uses) values ('GAMEDONE22', 1000, 'game', now() - interval '1 day', 5);
create temp table g8 as select pg_temp.greet_lead('g8@example.test', null, 'GAMEDONE22') l;
update app.lead set created_at = now() - interval '2 days', form = 'game' where id = (select l from g8);
update app.bonus_code set expires_at = now() - interval '1 minute' where code = 'CANADADAYGIFT27';
create temp table g9 as select pg_temp.greet_offer((select l from g7), 'g7@example.test', null, 40000) id;
select test.eq('a code typed before its last day is kept when we make the offer later', (select bonus_code || ' ' || bonus_cents from app.sale where id = (select id from g9)), 'CANADADAYGIFT27 2000');
update app.sale set status = 'offered' where id = (select id from g9); update app.sale set status = 'expired' where id = (select id from g9); update app.sale set status = 'offered' where id = (select id from g9);
select test.eq('and when that offer ended and is sent again', (select bonus_code || ' ' || offer_cents from app.sale where id = (select id from g9)), 'CANADADAYGIFT27 42000');
create temp table g10 as select pg_temp.greet_offer((select l from g8), 'g8@example.test', null, 40000) id;
select test.ok('a prize code the game wrote on its own request still ends on its last day', (select bonus_code is null from app.sale where id = (select id from g10)));
create temp table g5 as select pg_temp.greet_sale('g5@example.test', null, 40000) id;
select test.ok('after its last day the code adds nothing', (select bonus_code is null from app.sale where id = (select id from g5)));
select test.throws('Sales reads the greetings but cannot change them', $$select pg_temp.door('sales', 'admin_do', 'greeting_save', '{"enabled":false}')$$, 'administrators');
select pg_temp.door('admin', 'admin_do', 'greeting_save', '{"enabled":false,"discount_bps":300}');
select test.ok('an Admin''s change is kept and audited with the old value', (pg_temp.door('sales', 'staff_read', 'greetings_read') #>> '{settings,discount_bps}') = '300' and exists (select 1 from app.audit_log where action = 'greeting_save' and detail #>> '{old,discount_bps}' = '500'));
select test.throws('too much is refused in plain words', $$select pg_temp.door('admin', 'admin_do', 'greeting_save', '{"discount_bps":9000}')$$, 'too large');
-- a deleted account leaves no address in the list of who was greeted, under none of its addresses
insert into app.seller (email, name) values ('greet-gone@example.test', 'Greta Gone');
insert into app.seller_alias (email, seller_id) select 'greet-gone-old@example.test', id from app.seller where email = 'greet-gone@example.test';
insert into app.greeting_send (run_id, email, name, status) select (select id from app.greeting_run limit 1), e, 'Greta', st from (values ('greet-gone@example.test', 'queued'), ('greet-gone-old@example.test', 'waiting')) v(e, st);
create temp table gc as select count(*) n from app.greeting_send where email not like 'greet-gone%';
select app.seller_delete((select id from app.seller where email = 'greet-gone@example.test'));
select test.ok('a deleted account leaves the list of who was greeted, and nobody else does', not exists (select 1 from app.greeting_send where email like 'greet-gone%') and (select count(*) from app.greeting_send) = (select n from gc) and (select n from gc) > 0);
