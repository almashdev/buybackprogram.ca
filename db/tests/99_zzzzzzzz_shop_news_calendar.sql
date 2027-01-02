-- 0174: new shop devices by email (who, when, which, the stop), and drop-offs in a calendar (the invite, the move, the cancellation, the desk's address).
select test.suite('shop news and calendar');
select test.mk_staff('sc_sal', 'sales'); select test.mk_staff('sc_ivy', 'intake'); select test.mk_staff('sc_fin', 'finance'); select test.mk_staff('sc_root', 'admin');
create temp table keep_sc as select key, value from app.setting where key in ('quiet_from_hour', 'quiet_until_hour', 'company_address', 'shop_news_hour', 'shop_news_max', 'dropoff_address_text', 'marketing_per_day');
create temp table old_sc as select id, status from app.resale_item where status = 'listed'; update app.resale_item set status = 'draft' where id in (select id from old_sc);
update app.setting set value = '21' where key = 'quiet_from_hour'; update app.setting set value = '8' where key = 'quiet_until_hour'; update app.setting set value = '11' where key = 'shop_news_hour'; update app.setting set value = '100000' where key = 'marketing_per_day';
update app.setting set value = '""' where key = 'company_address'; update app.setting set value = '"100 Example Street, Toronto"' where key = 'dropoff_address_text';
-- clock: a Toronto time some days from now
create function pg_temp.at(p_days integer, p_time text) returns timestamptz language sql as $$ select ((app.today_toronto() + p_days)::text || ' ' || p_time)::timestamp at time zone 'America/Toronto' $$;
create function pg_temp.by(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.ask(p_tag text, p_kinds jsonb default '"all"') returns jsonb language sql as $$ select app.shop_news_add(jsonb_build_object('email', p_tag || '@news.example', 'kinds', p_kinds, 'consent_text', 'Email me when new devices are in the shop.', 'ip_key', 'k')) $$;
create function pg_temp.tok(p_tag text) returns text language sql as $$ select token from app.shop_news where email = p_tag || '@news.example' order by created_at desc limit 1 $$;
create function pg_temp.start(p_tag text, p_kinds jsonb default '"all"') returns void language plpgsql as $$ begin perform pg_temp.ask(p_tag, p_kinds); perform app.shop_news_confirm(pg_temp.tok(p_tag)); end $$;
create function pg_temp.sent(p_tag text, p_code text default 'shop_new_devices') returns bigint language sql as $$ select count(*) from app.notification_outbox where code = p_code and to_address = p_tag || '@news.example' $$;
create function pg_temp.last(p_tag text) returns text language sql as $$ select string_agg(r ->> 'item_path', ',' order by n) from (select vars from app.notification_outbox where code = 'shop_new_devices' and to_address = p_tag || '@news.example' order by created_at desc, (vars ->> 'news_first') limit 1) o, jsonb_array_elements(o.vars -> 'news_rows') with ordinality x(r, n) $$;
create function pg_temp.item(p_n text, p_title text, p_listed timestamptz, p_photo boolean default true) returns void language plpgsql as $$
declare v uuid := test.id('sc:' || p_n);
begin
  insert into app.resale_item (id, number, title, storage, condition, price_cents, status, listed_at) values (v, p_n, p_title, '128GB', 'good', 45000, case when p_listed is null then 'draft' else 'listed' end, p_listed);
  if p_photo then insert into app.resale_photo (item_id, key, content_type, bytes) values (v, 'resale/2027/01/' || v || '.jpg', 'image/jpeg', 10); end if;
end $$;

-- 1. the form
select test.ok('without the mailing address the form is closed', not (app.shop_news_form() ->> 'open')::boolean);
select test.throws('and nobody can ask', $$select pg_temp.ask('early')$$, 'not open yet');
update app.setting set value = '"1 Example Street, Toronto"' where key = 'company_address';
select test.throws('a wrong address is refused', $$select app.shop_news_add('{"email":"nope","kinds":"all","consent_text":"Email me when new devices are in the shop."}')$$, 'does not look right');
select test.throws('no kind chosen is refused', $$select pg_temp.ask('none', '[]')$$, 'at least one kind');
select test.throws('a kind that is not on the list is refused', $$select pg_temp.ask('none', '["iphone","toaster"]')$$, 'from the list');
select test.throws('the words of the consent are required', $$select app.shop_news_add('{"email":"a@news.example","kinds":"all"}')$$, 'consent_text');
select pg_temp.ask('ann', '["ipad","iphone"]'), pg_temp.ask('ann', '["iphone"]');
select test.ok('asking twice is one request with one email, and the newest choice', (select count(*) = 1 and max(kinds[1]) = 'iphone' from app.shop_news where email = 'ann@news.example') and pg_temp.sent('ann', 'shop_news_confirm') = 1);
select test.ok('it is a consent for this only', not app.may_market_email('ann@news.example') and (select consent_text like 'Email me%' and consent_key = 'k' from app.shop_news where email = 'ann@news.example'));

-- 2. who gets what, and when
select pg_temp.start('all'), pg_temp.start('pads', '["ipad"]'), pg_temp.ask('mute');
select pg_temp.item('S90001', 'iPhone 13', pg_temp.at(1, '09:00')), pg_temp.item('S90002', 'iPad Air', pg_temp.at(1, '10:00')), pg_temp.item('S90003', 'iPhone 12', pg_temp.at(1, '10:30'), false), pg_temp.item('S90004', 'iPhone 11', null),
  pg_temp.item('S90005', 'iPhone 14', now() - interval '1 hour'), pg_temp.item('S90006', 'iPhone 15', pg_temp.at(1, '12:00'));
select app.shop_news_tick(pg_temp.at(1, '10:59')), app.shop_news_tick(pg_temp.at(1, '22:00')), app.shop_news_tick(pg_temp.at(2, '03:00'));
select test.eq('not before the hour, and never at night', pg_temp.sent('all'), 0::bigint);
update app.setting set value = '""' where key = 'company_address'; select app.shop_news_tick(pg_temp.at(1, '11:05'));
select test.eq('nothing leaves without the mailing address', pg_temp.sent('all'), 0::bigint);
update app.setting set value = '"1 Example Street, Toronto"' where key = 'company_address';
select app.shop_news_tick(pg_temp.at(1, '11:05')), app.shop_news_tick(pg_temp.at(1, '11:20')), app.shop_news_tick(pg_temp.at(1, '18:00'));
select test.eq('one email in a day', pg_temp.sent('all'), 1::bigint);
select test.eq('newest first; no draft, no device without a photo, none listed before they asked or after the hour', pg_temp.last('all'), 's90002,s90001');
select test.ok('it is marketing with the stop link of this request', (select category = 'marketing' and status = 'queued' and vars ->> 'news_token' = pg_temp.tok('all') and vars ->> 'news_count' = '2 new devices' from app.notification_outbox where code = 'shop_new_devices' and to_address = 'all@news.example'));
select test.eq('only the kinds they chose', pg_temp.last('pads'), 's90002');
select test.eq('who did not press the button gets nothing', pg_temp.sent('mute') + pg_temp.sent('ann'), 0::bigint);
update app.resale_item set status = 'reserved' where number = 'S90006'; select app.shop_news_tick(pg_temp.at(2, '11:05'));
select test.eq('a reserved device is not for sale, and what was sent is not sent again', pg_temp.sent('all'), 1::bigint);
update app.resale_item set status = 'listed' where number in ('S90006', 'S90001'); update app.resale_item set listed_at = pg_temp.at(2, '15:00') where number = 'S90001';
select app.shop_news_tick(pg_temp.at(3, '11:05'));
select test.eq('back for sale: the new one goes, the one they saw does not', pg_temp.last('all'), 's90006');
update app.setting set value = '2' where key = 'shop_news_max';
select pg_temp.item('S90007', 'iPhone 16', pg_temp.at(3, '12:00')), pg_temp.item('S90008', 'iPhone 16 Pro', pg_temp.at(3, '13:00')), pg_temp.item('S90009', 'iPhone 16 Plus', pg_temp.at(3, '14:00'));
select app.shop_news_tick(pg_temp.at(4, '11:05'));
select test.ok('an email holds the most set in Settings and says how many more', pg_temp.last('all') = 's90009,s90008' and exists (select 1 from app.notification_outbox where to_address = 'all@news.example' and vars ->> 'more_count' = '1' and (vars ->> 'has_more')::boolean));
select app.shop_news_tick(pg_temp.at(5, '11:05'));
select test.eq('the rest goes the next day', pg_temp.last('all'), 's90007');

-- 3. other kinds, the stop, and the other lists
select pg_temp.ask('pads', '["macbook"]');
select test.ok('another kind for a started request waits for the button', (select kinds = array['ipad'] and asked_kinds = array['macbook'] from app.shop_news where email = 'pads@news.example') and app.shop_news_open(pg_temp.tok('pads')) ->> 'asked' = 'MacBook');
select app.shop_news_confirm(pg_temp.tok('pads')); select test.eq('then it holds', app.shop_news_open(pg_temp.tok('pads')) ->> 'kinds', 'MacBook');
select test.ok('staff with the shop see the counts and the last email', (select (n ->> 'people')::integer = 2 and (n ->> 'waiting')::integer = 2 and (n ->> 'last_people')::integer = 1 and n ->> 'last_at' is not null from (select pg_temp.by('sc_sal', 'staff_read', 'resale_list') -> 'news' n) x)
  and pg_temp.by('sc_root', 'staff_read', 'resale_list') -> 'news' is not null);
select app.shop_news_stop(pg_temp.tok('pads'));
select test.ok('the stop ends this person and nobody else', app.shop_news_open(pg_temp.tok('pads')) ->> 'on' = 'false' and app.shop_news_open(pg_temp.tok('all')) ->> 'on' = 'true');
select test.ok('a stop here is no stop of the other emails', not exists (select 1 from app.email_suppression where address = 'pads@news.example'));
select test.throws('a made-up link stops nothing', $$select app.shop_news_stop(repeat('0', 64))$$, 'not valid');
select test.throws('an ended request is not started again by an old link', $$select app.shop_news_confirm(pg_temp.tok('pads'))$$, 'has ended');
select app.unsubscribe_email('un@news.example'); select pg_temp.start('un');
select pg_temp.item('S90010', 'iPad Pro', pg_temp.at(5, '12:00')); select app.shop_news_tick(pg_temp.at(6, '11:05'));
select test.ok('who left our other marketing and then asks for this gets this', (select status = 'queued' from app.notification_outbox where code = 'shop_new_devices' and to_address = 'un@news.example') and not app.may_market_email('un@news.example'));
select app.unsubscribe_email('un@news.example');
select test.ok('no marketing email at all ends this too, also one that waits to leave', (select end_reason = 'unsubscribed' from app.shop_news where email = 'un@news.example') and (select status = 'suppressed' from app.notification_outbox where code = 'shop_new_devices' and to_address = 'un@news.example'));
select app.email_suppress('all@news.example', 'bounce'); select pg_temp.item('S90011', 'iPad mini', pg_temp.at(6, '12:00')); create temp table n_sc as select pg_temp.sent('all') n; select app.shop_news_tick(pg_temp.at(7, '11:05'));
select test.eq('an address that bounced gets nothing', pg_temp.sent('all'), (select n from n_sc));
update app.shop_news set consent_at = now() - interval '8 days' where email = 'mute@news.example'; select app.shop_news_tick();
select test.eq('a request nobody started ends after a week', (select end_reason from app.shop_news where email = 'mute@news.example'), 'not_confirmed');
select app.lead_erase('all@news.example', null);
select test.eq('a deleted person leaves no address', (select count(*) from app.shop_news where email = 'all@news.example'), 0::bigint);

-- 4. a drop-off in the seller's calendar
create function pg_temp.sale(p_tag text) returns uuid language plpgsql as $$
declare v uuid := test.id('sc:' || p_tag);
begin
  insert into app.sale (id, code, title, status, contact, offer_cents, token, accepted_at, expires_at) values (v, app.sale_code(), 'iPhone 13', 'accepted', jsonb_build_object('email', p_tag || '@news.example', 'name', 'Lee Example', 'phone', '+15550100377'), 12345, md5('sc' || p_tag) || md5(p_tag || 'sc'), now(), now() + interval '5 days');
  insert into app.agreement (sale_id, template_version, body, sha256, signer_name, declarations) values (v, 1, 'x', 'x', 'Lee Example', '{}');
  return v;
end $$;
create function pg_temp.inv(p_tag text, p_code text) returns jsonb language sql as $$ select vars -> 'invite' from app.notification_outbox where to_address = p_tag || '@news.example' and code = p_code order by (vars -> 'invite' ->> 'seq')::integer desc nulls last limit 1 $$;
create function pg_temp.book(p_tag text, p_at timestamptz) returns void language sql as $$ select pg_temp.by('sc_ivy', 'staff_do', 'dropoff_set', jsonb_build_object('id', test.id('sc:' || p_tag), 'at', p_at)) $$;
select pg_temp.sale('drop'), pg_temp.sale('mail'); select pg_temp.book('drop', pg_temp.at(2, '14:30'));
select test.ok('the booking carries the invite, first of its kind', (select i ->> 'method' = 'REQUEST' and (i ->> 'seq')::integer = 0 and (i ->> 'start')::timestamptz = pg_temp.at(2, '14:30') and i ->> 'address' = '100 Example Street, Toronto' from (select pg_temp.inv('drop', 'device_dropoff_booked') i) x));
select pg_temp.book('drop', pg_temp.at(2, '14:30'));
select test.eq('the same time again sends nothing', pg_temp.sent('drop', 'device_dropoff_booked'), 1::bigint);
select pg_temp.book('drop', pg_temp.at(3, '10:00')); select test.ok('a new time updates the same event', (select i ->> 'method' = 'REQUEST' and (i ->> 'seq')::integer = 1 and i ->> 'id' = test.id('sc:drop')::text and (i ->> 'start')::timestamptz = pg_temp.at(3, '10:00') from (select pg_temp.inv('drop', 'device_dropoff_booked') i) x));
select pg_temp.book('drop', pg_temp.at(2, '14:30')); select test.eq('back to the first time is told again', (pg_temp.inv('drop', 'device_dropoff_booked') ->> 'seq')::integer, 2);
select test.ok('the sale page gives the same event', (select i ->> 'id' = test.id('sc:drop')::text and (i ->> 'seq')::integer = 2 from (select app.dropoff_calendar_sale((select token from app.sale where id = test.id('sc:drop'))) i) x));
select app.door(test.id('staff:sc_sal'), 'aal2', 'staff_do', 'offer_withdraw', jsonb_build_object('id', test.id('sc:drop'), 'reason', 'Test reason'));
select test.ok('a cancelled sale takes it out of the calendar', (select i ->> 'method' = 'CANCEL' and (i ->> 'seq')::integer = 3 from (select pg_temp.inv('drop', 'offer_withdrawn') i) x) and (select (vars ->> 'dropoff_cancelled')::boolean from app.notification_outbox where code = 'offer_withdrawn' and to_address = 'drop@news.example'));
select test.ok('and the sale page has no event', app.dropoff_calendar_sale((select token from app.sale where id = test.id('sc:drop'))) is null);
select pg_temp.book('mail', pg_temp.at(1, '09:00')); select pg_temp.by('sc_ivy', 'staff_do', 'label_set', jsonb_build_object('id', test.id('sc:mail'), 'tracking', 'TEST12345678'));
select test.ok('a label instead of the drop-off takes it out too', (select i ->> 'method' = 'CANCEL' and (i ->> 'seq')::integer = 1 from (select pg_temp.inv('mail', 'device_label_ready') i) x));
update app.sale set dropoff_cancelled_at = now() - interval '1 minute' where id = test.id('sc:mail');
select test.ok('a later email carries nothing', (select app.sale_vars(s) -> 'invite' = 'null'::jsonb and not (app.sale_vars(s) ->> 'dropoff_cancelled')::boolean from app.sale s where s.id = test.id('sc:mail')));
update app.notification_outbox set rendered_at = now(), send_after = now() - interval '1 year' where to_address = 'mail@news.example' and status = 'queued';
select test.ok('the sender gets the invite with the email', (select bool_and(r -> 'invite' ->> 'method' in ('REQUEST', 'CANCEL')) and count(*) = 2 from jsonb_array_elements(app.outbox_due(100) -> 'rows') r where r ->> 'to' = 'mail@news.example'));

-- 5. the desk's own calendar
select pg_temp.book('mail', pg_temp.at(20, '09:00'));
select test.ok('no address until they ask for one', pg_temp.by('sc_ivy', 'staff_read', 'dropoff_calendar') ->> 'token' is null);
select pg_temp.by('sc_ivy', 'staff_do', 'dropoff_calendar_new'), pg_temp.by('sc_sal', 'staff_do', 'dropoff_calendar_new'), pg_temp.by('sc_root', 'staff_do', 'dropoff_calendar_new');
create temp table t_sc as select w, pg_temp.by('sc_' || w, 'staff_read', 'dropoff_calendar') ->> 'token' t from unnest(array['ivy', 'sal', 'root']) w;
select test.ok('Intake, Sales and Admin each get a long one of their own', (select count(distinct t) = 3 and min(length(t)) = 64 from t_sc));
select test.ok('it holds the booked drop-off', (select count(*) = 3 from t_sc where app.staff_calendar_read(t) -> 'events' @> jsonb_build_array(jsonb_build_object('id', test.id('sc:mail')))));
select test.ok('and no name, number, address or amount', (select app.staff_calendar_read(t)::text !~ 'Lee|5550100377|news\.example|Example Street|12345[^0-9a-f-]' from t_sc where w = 'ivy') and (select (select array_agg(k order by k) from jsonb_object_keys(app.staff_calendar_read(t) -> 'events' -> 0) k) = array['code', 'id', 'seq', 'start', 'title'] from t_sc where w = 'ivy'));
select test.throws('Finance has none', $$select pg_temp.by('sc_fin', 'staff_do', 'dropoff_calendar_new')$$, 'Intake, Sales');
select pg_temp.by('sc_ivy', 'staff_do', 'dropoff_calendar_new');
select test.ok('a new address ends the old one', app.staff_calendar_read((select t from t_sc where w = 'ivy')) is null and app.staff_calendar_read(pg_temp.by('sc_ivy', 'staff_read', 'dropoff_calendar') ->> 'token') is not null);
update app.staff set role = 'finance' where id = test.id('staff:sc_sal'); select test.ok('another role that does not see drop-offs: it ends', app.staff_calendar_read((select t from t_sc where w = 'sal')) is null);
update app.staff set active = false where id = test.id('staff:sc_root'); select test.ok('access ended: it ends, and does not come back with the access', app.staff_calendar_read((select t from t_sc where w = 'root')) is null and not exists (select 1 from app.staff_calendar where staff_id = test.id('staff:sc_root')));
select test.ok('a made-up address answers nothing', app.staff_calendar_read(repeat('0', 64)) is null);

update app.setting s set value = k.value from keep_sc k where k.key = s.key; delete from app.resale_item where number like 'S900%'; update app.resale_item i set status = o.status from old_sc o where o.id = i.id;

select test.ok('shop news is marked for the mail run, so an earlier unsubscribe from marketing does not hold it back', pg_get_functiondef('app.outbox_due(integer)'::regprocedure) like '%''news'', code = ''shop_new_devices''%');
