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
select app.seller_act((select t from pt), null, null, 'accept', '{"name":"Pat Q Partner","address":{"line1":"2 Example St","city":"Toronto","province":"ON","postal":"M5V1A1"},"payout_method":"etransfer","payout_detail":"pat@example.test","declares":{"owner":true,"not_stolen":true,"signed_out":true,"truthful":true}}');
update app.sale set status = 'received' where token = (select t from pt);
update app.sale set status = 'inspected', final_cents = offer_cents where token = (select t from pt);
update app.sale set status = 'paid_out', paid_at = now() where token = (select t from pt);
select test.eq('a paid sale earns the partner their commission, once', (select sum(cents) from app.partner_earning where partner_id = (select id from app.partner where slug = 'example-repair-shop'))::integer, 1000);
select test.ok('the partner page shows what is owed and no seller details', (select app.partner_portal(token) ->> 'owed_cents' = '1000' and app.partner_portal(token)::text not like '%pat@example.test%' and app.partner_portal(token)::text not like '%Partner%Pat%' from app.partner where slug = 'example-repair-shop'));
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
