-- 0112 (REQ-120): the phone that shows a person's widget and card belongs to the signed-in person and stops when that sign-in ends;
-- the facts are models, times and states, never a name, an amount, a code or an address; a card is given once.
select test.suite('99 glance');
create function pg_temp.o(p_kind text, p_session text, p jsonb default '{}') returns jsonb language sql as $$ select app.glance_open(p || jsonb_build_object('kind', p_kind, 'session', p_session)) $$;
create function pg_temp.phone(p text) returns jsonb language sql as $$ select jsonb_build_object('token', repeat(p, 40), 'platform', 'ios', 'app', '1.1.0', 'start', repeat('ab', 32)) $$;
create function pg_temp.look() returns jsonb language sql as $$ select app.glance_look(500) $$;
create function pg_temp.whos(p text) returns text language sql as $$ select string_agg(x ->> 'who', ',') from jsonb_array_elements(app.glance_look(500)) x where x ->> 'token' = repeat(p, 40) $$;
create function pg_temp.sale(p text) returns jsonb language sql as $$ select x from jsonb_array_elements(app.glance_facts('seller:' || test.id('gl:avery')) -> 'sales') x where x ->> 'id' = test.id('gl:' || p)::text $$;

insert into app.seller (id, email, name, phone) values (test.id('gl:avery'), 'gl-avery@example.test', 'Avery Glance', '+14165550123'), (test.id('gl:blake'), 'gl-blake@example.test', 'Blake Glance', null);
select app.seller_session_open(test.id('gl:avery'), repeat('a', 64), 'test'), app.seller_session_open(test.id('gl:blake'), repeat('b', 64), 'test');
insert into app.sale (id, code, title, offer_cents, status, seller_id, dropoff_at, expires_at, updated_at) values
  (test.id('gl:drop'), 'BB-GLAN01', 'iPhone 13, 128GB', 31234, 'dropoff_booked', test.id('gl:avery'), now() + interval '2 hours', null, now()),
  (test.id('gl:offer'), 'BB-GLAN02', 'iPhone 12, 64GB', 21234, 'offered', test.id('gl:avery'), null, now() + interval '3 days', now() - interval '1 hour'),
  (test.id('gl:over'), 'BB-GLAN03', 'iPhone 11, 64GB', 11234, 'offered', test.id('gl:avery'), null, now() - interval '1 hour', now()),
  (test.id('gl:other'), 'BB-GLAN04', 'Pixel 7', 41234, 'dropoff_booked', test.id('gl:blake'), now() + interval '1 hour', null, now());
insert into app.sale_device (sale_id, n, model_id, model_name, storage, quoted_condition, unit_cents) select test.id('gl:drop'), 1, id, name, '128GB', 'good', 31234 from app.device_model where slug = 'iphone-13';
insert into app.sale_device (sale_id, n, model_name, storage, quoted_condition, unit_cents) values (test.id('gl:offer'), 1, 'iPhone 12', '64GB', 'good', 21234);

-- a seller
create temp table o as select pg_temp.o('seller', repeat('a', 64), pg_temp.phone('g') || jsonb_build_object('who', 'seller:' || test.id('gl:blake'), 'seller_id', test.id('gl:blake'))) v;
select test.eq('a seller sees their own open sales, whoever the body names', (select string_agg(x ->> 'item', ',' order by x ->> 'item') from o, jsonb_array_elements(v -> 'facts' -> 'sales') x), 'iPhone 12,iPhone 13');
select test.eq('and the phone is theirs', (select who from app.glance_phone where token = repeat('g', 40)), 'seller:' || test.id('gl:avery'));
-- the fraction of a second of a time can hold 1234 or 555: it is taken out first
select test.ok('no name, amount, code, phone number, email or token is in the facts', (select regexp_replace((v -> 'facts')::text, '[0-9a-f-]{36}|:[0-9]{2}\.[0-9]+', '', 'g') !~* 'avery|1234|BB-|555|@|token|cents' from o));
select test.eq('an offer waits for an answer', pg_temp.sale('offer') -> 'needs', '["offer"]');
select test.eq('a booked sale waits for the signature, the payout choice and the ID', pg_temp.sale('drop') -> 'needs', '["sign", "payout", "id"]');
insert into app.agreement (sale_id, template_version, body, sha256, signer_name, declarations) values (test.id('gl:drop'), 1, 'x', 'x', 'Avery Glance', '{}');
update app.seller set payout_method = 'etransfer' where id = test.id('gl:avery');
insert into app.identity_check (id, seller_id, sale_id, status) values (test.id('gl:id'), test.id('gl:avery'), test.id('gl:drop'), 'pending');
select test.eq('done, they wait no more: an ID in review is not the seller''s turn', pg_temp.sale('drop') -> 'needs', '[]');
update app.identity_check set status = 'rejected' where id = test.id('gl:id');
select test.eq('a refused ID is again', pg_temp.sale('drop') -> 'needs', '["id"]');

-- the photo of the model: only one that anybody may open now
insert into app.resale_item (id, model_id, title, condition, price_cents, status, listed_at) select test.id('gl:item'), id, name, 'good', 45000, 'listed', now() + interval '1 minute' from app.device_model where slug = 'iphone-13';
insert into app.resale_photo (id, item_id, key, content_type, bytes) values (test.id('gl:photo'), test.id('gl:item'), 'resale/2026/12/' || test.id('gl:photo') || '.jpg', 'image/jpeg', 2048);
select test.eq('a model that is in the shop has its photo', pg_temp.sale('drop') ->> 'photo', test.id('gl:photo')::text);
select test.ok('one that is not has none', pg_temp.sale('offer') -> 'photo' = 'null');
update app.resale_item set status = 'draft' where id = test.id('gl:item');
select test.ok('a draft is never shown', pg_temp.sale('drop') ->> 'photo' is distinct from test.id('gl:photo')::text);

-- the wrong person, and nobody
select test.eq('another seller sees only theirs', (select string_agg(x ->> 'id', ',') from jsonb_array_elements(pg_temp.o('seller', repeat('b', 64)) -> 'facts' -> 'sales') x), test.id('gl:other')::text);
select test.eq('another seller cannot speak for this phone', app.glance_card_of(jsonb_build_object('kind', 'seller', 'session', repeat('b', 64), 'token', repeat('g', 40), 'over', 'done')) ->> 'ok', 'false');
select test.eq('a seller session is no staff key', pg_temp.o('staff', repeat('a', 64)), '{"ok": false}');
select test.eq('no session, no facts', pg_temp.o('seller', repeat('c', 64)), '{"ok": false}');

-- the tick
select test.eq('the tick is handed the phone', pg_temp.whos('g'), 'seller:' || test.id('gl:avery'));
select test.ok('and not again at once', pg_temp.whos('g') is null);
update app.sale set status = 'received', received_at = now() where id = test.id('gl:drop');
select test.eq('the device arrives: looked at on the next minute', pg_temp.whos('g'), 'seller:' || test.id('gl:avery'));
select test.eq('a send is recorded', app.glance_result(jsonb_build_array(jsonb_build_object('token', repeat('g', 40), 'event', 'start', 'key', 'sale:' || test.id('gl:drop'), 'hash', 'h', 'outcome', 'sent'))), 1);
select test.eq('the card is one the phone was given', pg_temp.o('seller', repeat('a', 64), pg_temp.phone('g')) -> 'seen' ->> 0, 'sale:' || test.id('gl:drop'));
select app.glance_card_of(jsonb_build_object('kind', 'seller', 'session', repeat('a', 64), 'token', repeat('g', 40), 'over', 'swiped'));
select test.eq('swiped away, it is over and stays on the list', (select ended || ':' || (select count(*) from app.glance_phone where token = repeat('g', 40) and key is not null) from app.glance_card where token = repeat('g', 40)), 'swiped:0');
update app.sale set status = 'final_offer_sent', final_offer_at = now() where id = test.id('gl:drop');
select test.ok('a final offer waits for the seller, with its last day', pg_temp.sale('drop') -> 'needs' = '["final_offer"]' and (pg_temp.sale('drop') ->> 'answer_by')::timestamptz > now() + interval '1 day');
update app.sale set status = 'return_due' where id = test.id('gl:drop');
update app.sale set status = 'returned' where id = test.id('gl:drop');
select test.ok('a returned sale is gone from the phone', pg_temp.sale('drop') is null);

-- staff
select test.mk_staff('gl_admin', 'admin'); select test.mk_staff('gl_sales', 'sales'); select test.mk_staff('gl_intake', 'intake'); select test.mk_staff('gl_finance', 'finance'); select test.mk_staff('gl_owner', 'sales', true);
insert into app.api_key (id, staff_id, label, token_hash, tail, scope) select test.id('gl:key:' || r), test.id('staff:gl_' || r), 'phone', repeat(substr(r, 1, 1), 60) || 'gl' || length(r), 'tail', 'write' from unnest(array['admin', 'sales', 'intake', 'finance', 'owner']) r;
insert into app.lead (id, name, email, kind, source, device, created_at) values (test.id('gl:lead'), 'Casey Glance', 'gl-casey@example.test', 'sell', 'website', '{"model": "iphone-13", "quantity": 1}', '2020-01-01');
insert into app.sale (id, code, title, offer_cents, status, updated_at) values (test.id('gl:bench'), 'BB-GLAN05', 'Pixel 7', 51234, 'received', '2020-01-02');
insert into app.sale (id, code, title, offer_cents, final_cents, status) values (test.id('gl:pay'), 'BB-GLAN06', 'Pixel 7', 61234, 61234, 'final_offer_accepted');
insert into app.payout (sale_id, amount_cents, status, needs_approval, created_at) values (test.id('gl:pay'), 61234, 'ready', true, '2020-01-03');
create function pg_temp.s(p text) returns jsonb language sql as $$ select pg_temp.o('staff', test.id('gl:key:' || p)::text) -> 'facts' $$;
create function pg_temp.what(p text) returns text language sql as $$ select string_agg(x ->> 'what', ',') from jsonb_array_elements(pg_temp.s(p) -> 'first') x where x ->> 'since' like '2020%' $$;
select test.eq('Sales sees the oldest lead first, with its model', (select x ->> 'what' || ':' || (x ->> 'item') from (select pg_temp.s('sales') -> 'first' -> 0 x) y), 'lead:iPhone 13');
select test.eq('Intake sees the device to check, no lead and no payout', pg_temp.what('intake'), 'check');
select test.ok('Finance has done its part of a payout that waits for an Admin', pg_temp.what('finance') is null);
select test.eq('an Admin sees all three, the longest wait first', pg_temp.what('admin'), 'lead,check,approve');
select test.eq('the owner counts as an Admin', pg_temp.s('owner') ->> 'role', 'admin');
create function pg_temp.g(p text, p_g text) returns text language sql as $$ select (pg_temp.s(p) -> 'groups' -> p_g -> 'first' -> 0 ->> 'what') || ':' || (pg_temp.s(p) -> 'groups' -> p_g ->> 'late') $$;
create temp table gl_late as select (pg_temp.s('sales') ->> 'late')::integer n;
select test.eq('each kind of work has its own list', pg_temp.s('admin') -> 'groups' -> 'reply' -> 'first' -> 0 ->> 'id', test.id('gl:lead')::text);
update app.lead set first_reply_due_at = '2020-01-02' where id = test.id('gl:lead');
select test.eq('a lead past its first reply target is late', (pg_temp.s('sales') ->> 'late')::integer, (select n + 1 from gl_late));
select test.eq('the device to check is with the devices', pg_temp.g('intake', 'device'), 'check:0');
select test.ok('a role gets only its own groups', not (pg_temp.s('intake') -> 'groups') ?| array['reply', 'offer', 'payout', 'id'] and not (pg_temp.s('sales') -> 'groups') ?| array['device', 'payout', 'id'] and not (pg_temp.s('finance') -> 'groups') ?| array['reply', 'offer', 'device']);
select test.eq('the groups add up to what waits', (select sum((value ->> 'n')::integer) from jsonb_each(pg_temp.s('admin') -> 'groups')), (pg_temp.s('admin') ->> 'waiting')::bigint);
create temp table gl_back as select (pg_temp.s('intake') ->> 'late')::integer n;
insert into app.sale (id, code, title, offer_cents, status, return_due_by) values (test.id('gl:back'), 'BB-GLAN07', 'Pixel 7', 51234, 'return_due', app.today_toronto() - 1), (test.id('gl:back2'), 'BB-GLAN08', 'Pixel 7', 51234, 'return_due', app.today_toronto());
select test.eq('a device past the day it must go back is late, on the day itself it is not', (pg_temp.s('intake') ->> 'late')::integer, (select n + 1 from gl_back));
select test.ok('the count is of everything that waits', (pg_temp.s('admin') ->> 'waiting')::integer >= 3);
select test.eq('every role sees the next drop-off', pg_temp.s('intake') -> 'next' -> 0 ->> 'id', test.id('gl:other')::text);
select test.ok('no name, amount or code is in the facts of staff', regexp_replace(pg_temp.s('admin')::text, '[0-9a-f-]{36}|:[0-9]{2}\.[0-9]+', '', 'g') !~* 'glance|1234|BB-|@|cents');
select pg_temp.o('staff', test.id('gl:key:admin')::text, pg_temp.phone('s'));
select test.ok('a staff phone is never given a card', (select start_token is null from app.glance_phone where token = repeat('s', 40)));
update app.staff set suspended_at = now() where id = test.id('staff:gl_admin');
select test.eq('a suspended person is asked to sign in again', pg_temp.o('staff', test.id('gl:key:admin')::text, pg_temp.phone('s')), '{"ok": false}');
select test.eq('and their phone is forgotten', (select count(*) from app.glance_phone where token = repeat('s', 40)), 0::bigint);
update app.api_key set revoked_at = now() where id = test.id('gl:key:sales');
select test.eq('so is a phone key an Admin took away', pg_temp.o('staff', test.id('gl:key:sales')::text), '{"ok": false}');

-- the sign-in ends while the app is closed
select pg_temp.o('seller', repeat('b', 64), pg_temp.phone('b'));
select app.glance_card_of(jsonb_build_object('kind', 'seller', 'session', repeat('b', 64), 'token', repeat('b', 40), 'key', 'sale:' || test.id('gl:other'), 'activity', 'act-1', 'live', repeat('cd', 32)));
select app.seller_session_close(repeat('b', 64));
select test.eq('a running card is handed over once more, as nobody''s', pg_temp.whos('b'), 'nobody:0');
select test.eq('and nobody has nothing', app.glance_facts('nobody:0'), '{"kind": "nobody"}');
select app.glance_result(jsonb_build_array(jsonb_build_object('token', repeat('b', 40), 'event', 'end', 'key', 'sale:' || test.id('gl:other'), 'hash', '', 'outcome', 'sent')));
select pg_temp.look();
select test.eq('the card ended, the phone is forgotten', (select count(*) from app.glance_phone where token = repeat('b', 40)), 0::bigint);
select pg_temp.o('seller', repeat('a', 64), pg_temp.phone('g'));
update app.seller set deleted_at = now() where id = test.id('gl:avery');
select pg_temp.look();
select test.eq('a deleted account shows nothing from the next minute', (select count(*) from app.glance_phone where token = repeat('g', 40)), 0::bigint);
insert into app.glance_phone (token, who, platform) values (repeat('f', 40), 'seller:1', 'ios');
select test.eq('a phone nobody is signed in on is forgotten', app.glance_forget(repeat('f', 40)) ->> 'n', '1');

-- alerts open a page that exists, for a person who may open it
select test.ok('the company statement opens Money', pg_get_functiondef('app.statement_draft_job()'::regprocedure) ~ '/staff/money' and pg_get_functiondef('app.statement_draft_job()'::regprocedure) !~ '/admin/money');
select app.social_after('ready', '{"month": "2027-03-01", "count": 3}');
select test.ok('the social plan alert goes to Admins, who can approve it, not to Sales', (select bool_and(s.role = 'admin' or s.owner) and count(*) > 0 from app.alert a join app.staff s on s.id = a.staff_id where a.code = 'social_plan_ready' and a.url like '%2027-03-01'));
