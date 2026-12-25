-- 0103: price alerts. One request a device and address, a rise only, the quiet days, the stop, the end by time and by sale.
select test.suite('price watch');
create temp table keep97 as select key, value from app.setting where key in ('quiet_from_hour', 'quiet_until_hour');
update app.setting set value = '0' where key in ('quiet_from_hour', 'quiet_until_hour'); -- no night while the test runs
create function pg_temp.door(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.set_price(p_dollars integer, p_model text default 'iphone-15') returns void language sql as $$ select pg_temp.door('sales', 'staff_do', 'price_set', jsonb_build_object('model', p_model, 'storage', '128GB', 'condition', 'good', 'price_cents', p_dollars * 100)) $$;
create function pg_temp.watch(p_email text, p_model text default 'iphone-15') returns jsonb language plpgsql as $$ declare r jsonb; begin r := app.price_watch_add(jsonb_build_object('email', p_email, 'model', p_model, 'storage', '128GB', 'condition', 'good', 'consent_text', 'Email me when this price goes up. I can stop it in one click.', 'ip_key', 'k')); update app.price_watch set confirmed_at = now() where confirmed_at is null; return r; end $$;
create function pg_temp.sent(p_email text) returns bigint language sql as $$ select count(*) from app.notification_outbox where code = 'price_watch_up' and to_address = p_email $$;
create temp table was as select dp.* from app.device_price dp join app.device_model m on m.id = dp.model_id where m.slug in ('iphone-15', 'iphone-13') and dp.storage = '128GB' and dp.condition = 'good';
select pg_temp.set_price(300);

select pg_temp.watch(' Watch1@Example.test ');
select test.eq('asking twice keeps one alert', (select count(*) from app.price_watch, lateral (select pg_temp.watch('watch1@example.test')) x where email = 'watch1@example.test'), 1::bigint);
select test.ok('the request is its own consent record, and gives no marketing consent', (select consent_text like 'Email me%' and consent_key = 'k' from app.price_watch where email = 'watch1@example.test') and not app.may_market_email('watch1@example.test'));
select test.throws('a wrong address is refused', $$select pg_temp.watch('nope')$$, 'does not look right');
select test.throws('a device with no price cannot be watched', $$select app.price_watch_add('{"email":"a@example.test","model":"iphone-15","storage":"2TB","condition":"good","consent_text":"Email me when this price goes up."}')$$, 'no current price');
select test.throws('the words of the consent are required', $$select app.price_watch_add('{"email":"a@example.test","model":"iphone-15","storage":"128GB","condition":"good"}')$$, 'consent_text');

select pg_temp.set_price(309); select app.price_watch_tick();
select test.eq('a rise under the setting sends nothing', pg_temp.sent('watch1@example.test'), 0::bigint);
select pg_temp.set_price(280); select app.price_watch_tick();
select test.eq('a fall sends nothing', pg_temp.sent('watch1@example.test'), 0::bigint);
select pg_temp.set_price(295);
update app.setting set value = to_jsonb(extract(hour from now() at time zone 'America/Toronto')::integer) where key = 'quiet_from_hour';
update app.setting set value = to_jsonb(((extract(hour from now() at time zone 'America/Toronto')::integer + 1) % 24)) where key = 'quiet_until_hour';
select app.price_watch_tick();
select test.eq('nothing goes out in the night hours', pg_temp.sent('watch1@example.test'), 0::bigint);
update app.setting set value = '0' where key in ('quiet_from_hour', 'quiet_until_hour');
select app.price_watch_tick(); select app.price_watch_tick();
select test.eq('a rise of the setting or more sends one email', pg_temp.sent('watch1@example.test'), 1::bigint);
select test.ok('with the old and new price and the link to the filled-in estimator', (select vars ->> 'old_price' = '$280' and vars ->> 'new_price' = '$295' and vars ->> 'link_path' = 'iphone-15/128gb/good' and length(vars ->> 'stop_token') = 64 from app.notification_outbox where code = 'price_watch_up' and to_address = 'watch1@example.test'));
select pg_temp.set_price(340); select app.price_watch_tick();
select test.eq('the next rise waits for the quiet days', pg_temp.sent('watch1@example.test'), 1::bigint);
update app.price_watch set last_sent_at = now() - interval '8 days' where email = 'watch1@example.test'; select app.price_watch_tick();
select test.ok('and goes out after them, from the price last told', pg_temp.sent('watch1@example.test') = 2 and exists (select 1 from app.notification_outbox where code = 'price_watch_up' and to_address = 'watch1@example.test' and vars ->> 'old_price' = '$295' and vars ->> 'new_price' = '$340'));

-- the market job raises a price too; several rises make one email
select pg_temp.set_price(200, 'iphone-13'); select pg_temp.watch('watch2@example.test'); select pg_temp.watch('watch2@example.test', 'iphone-13');
update app.device_price set price_cents = price_cents + 5000 where id in (select id from was); select app.price_watch_tick();
select test.ok('two devices up: one email with both', pg_temp.sent('watch2@example.test') = 1 and (select (vars ->> 'has_more')::boolean and jsonb_array_length(vars -> 'price_rows') = 2 from app.notification_outbox where code = 'price_watch_up' and to_address = 'watch2@example.test'));
select test.eq('staff see how many people watch the model', (select (x ->> 'watchers')::integer from jsonb_array_elements(pg_temp.door('sales', 'staff_read', 'prices_list', '{"model":"iphone-15"}') -> 'rows') x limit 1), 2);

-- the stop: one click from the email, for this address only
create temp table tk as select token from app.price_watch where email = 'watch2@example.test' order by created_at limit 1;
select test.eq('the link shows what the address watches', jsonb_array_length(app.price_watch_open((select token from tk)) -> 'watches'), 2);
select test.eq('one can be stopped alone', (app.price_watch_stop((select token from tk), (app.price_watch_open((select token from tk)) #>> '{watches,0,id}')::uuid) ->> 'stopped')::integer, 1);
select app.price_watch_stop((select token from tk));
update app.price_watch set last_sent_at = null where email = 'watch2@example.test'; update app.device_price set price_cents = price_cents + 5000 where id in (select id from was); select app.price_watch_tick();
select test.ok('after the stop nothing more is sent, and nobody else is stopped', pg_temp.sent('watch2@example.test') = 1 and exists (select 1 from app.price_watch where email = 'watch1@example.test' and ended_at is null));
select test.throws('a made-up link stops nothing', $$select app.price_watch_stop(repeat('0', 64))$$, 'not valid');

-- the signed-in seller: the account list, the update in the account, the stop
insert into app.seller (email, name) values ('watch3@example.test', 'Wren Watch') on conflict do nothing; insert into app.seller (email, name) values ('watch4@example.test', 'Other Person') on conflict do nothing;
select pg_temp.watch('watch3@example.test'); update app.device_price set price_cents = price_cents + 2000 where id in (select id from was); select app.price_watch_tick();
select test.ok('a seller with an account gets the update there too (and so the phone alert)', exists (select 1 from app.seller_notice n join app.seller s on s.id = n.seller_id where s.email = 'watch3@example.test' and n.code = 'price_watch_up' and n.body like 'iPhone 15, 128GB, Good now pays $%, up from $%' and n.link = '/worth/iphone-15/128gb/good'));
select test.throws('another seller cannot stop it', format($$select app.seller_price_watch_stop('%s', '%s')$$, (select id from app.seller where email = 'watch4@example.test'), (select id from app.price_watch where email = 'watch3@example.test')), 'was not found');
select app.seller_price_watch_stop((select id from app.seller where email = 'watch3@example.test'), (select id from app.price_watch where email = 'watch3@example.test'));
select test.eq('the owner can', jsonb_array_length(app.seller_price_watches((select id from app.seller where email = 'watch3@example.test'))), 0);

-- the ends: the days run out, the device is sold, the account is deleted
select pg_temp.watch('watch5@example.test'); update app.price_watch set ends_at = now() - interval '1 minute' where email = 'watch5@example.test';
select pg_temp.watch('watch6@example.test'); select pg_temp.watch('watch6@example.test', 'iphone-13');
create temp table wl as select (app.lead_capture(jsonb_build_object('kind', 'sell', 'name', 'Sol Sold', 'email', 'watch6@example.test', 'dedupe_key', 'watch6', 'device', '{"route":"mail"}'::jsonb, 'quote_id', app.quote_make('{"model":"iphone-15","storage":"128GB","condition":"fair"}') ->> 'quote_id')) ->> 'token') t;
select app.seller_act(app.accept_now((select t from wl)) ->> 'token', null, null, 'accept', jsonb_build_object('name', 'Sol Q Sold', 'address', '{"line1":"1 Example St","city":"Toronto","province":"ON","postal":"M5V 1A1"}'::jsonb, 'payout_method', 'etransfer', 'payout_detail', 'watch6@example.test', 'declares', '{"owner":true,"not_stolen":true,"signed_out":true,"truthful":true}'::jsonb));
update app.sale set accepted_at = now() + interval '1 second' where contact ->> 'email' = 'watch6@example.test';
select app.price_watch_tick();
select test.eq('an alert ends by itself after its days', (select end_reason from app.price_watch where email = 'watch5@example.test'), 'expired');
select test.ok('selling that device ends its alert and leaves the other', (select count(*) filter (where end_reason = 'sold') = 1 and count(*) filter (where ended_at is null) = 1 from app.price_watch where email = 'watch6@example.test'));
select pg_temp.watch('watch4@example.test'); select app.seller_delete((select id from app.seller where email = 'watch4@example.test'));
select test.eq('a deleted account leaves no address behind', (select count(*) from app.price_watch where email = 'watch4@example.test'), 0::bigint);

update app.device_price d set price_cents = w.price_cents, set_on = w.set_on, set_by = w.set_by, active = w.active, market_pinned = w.market_pinned from was w where w.id = d.id;
update app.setting s set value = k.value from keep97 k where k.key = s.key;
