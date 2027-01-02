-- 0181: what a person wrote and how hot they are reach the hub, hottest first where the list is cut, an agent's To do opens its
-- record, and money keeps its cents.
select test.suite('staff tools');
select test.mk_staff('st_sal', 'sales'), test.mk_staff('st_int', 'intake'), test.mk_staff('st_fin', 'finance');
create function pg_temp.lead_feed(p_id uuid) returns jsonb language sql as $$ select x from jsonb_array_elements(app.internal_list('leads', 200, null, null)) x where x ->> 'id' = p_id::text $$;
create function pg_temp.sale_feed(p_id uuid) returns jsonb language sql as $$ select x from jsonb_array_elements(app.internal_orders(200, null, null)) x where x ->> 'id' = p_id::text $$;
create function pg_temp.list(p_scope text) returns jsonb language sql as $$ select app.door(test.id('staff:st_sal'), 'aal2', 'staff_read', 'leads_list', jsonb_build_object('scope', p_scope)) -> 'rows' $$;

insert into app.lead (id, name, email, kind, brand_id, message, device, intent_score, intent_level, status, created_at) values
  (test.id('st:words'), 'Wanda Words', 'st-words@example.test', 'sell', 'buyback', E'  Do you take\n\n a cracked one?  ' || repeat('x', 600), '{"model_name":"iPhone 14"}', 33, 'warm', 'new', now()),
  (test.id('st:device'), 'Dan Device', 'st-device@example.test', 'sell', 'buyback', E' \n ', '{"model_name":"iPhone 14","storage":"128GB","condition_label":"Good"}', 99, 'hot', 'new', now() - interval '60 days'),
  (test.id('st:bulk'), 'Bo Bulk', 'st-bulk@example.test', 'bulk', 'buyback', null, '{"device_count":"26 to 50","device_types":"iPads"}', 45, 'warm', 'new', now()),
  (test.id('st:none'), 'Nell None', 'st-none@example.test', 'contact', 'buyback', '', '{}', 5, 'cold', 'new', now()),
  (test.id('st:lost'), 'Lou Lost', 'st-lost@example.test', 'contact', 'buyback', 'Too low', '{}', 88, 'hot', 'lost', now());
select test.eq('the words on one line', left(pg_temp.lead_feed(test.id('st:words')) ->> 'message', 30), 'Do you take a cracked one? xxx');
select test.eq('at most 500 characters', length(pg_temp.lead_feed(test.id('st:words')) ->> 'message'), 500);
select test.eq('without words, what they want to sell', pg_temp.lead_feed(test.id('st:device')) ->> 'message', 'Wants to sell: iPhone 14, 128GB, Good');
select test.eq('a company with many', pg_temp.lead_feed(test.id('st:bulk')) ->> 'message', 'Wants to sell: 26 to 50 devices, iPads');
select test.ok('nothing at all reads as null, and the field is there', pg_temp.lead_feed(test.id('st:none')) -> 'message' = 'null'::jsonb);
select test.eq('the heat is the intent score', (pg_temp.lead_feed(test.id('st:words')) ->> 'heat')::int, 33);
select test.eq('a lost lead has none', (pg_temp.lead_feed(test.id('st:lost')) ->> 'heat')::int, 0);

insert into app.sale (id, code, title, offer_cents, lead_id, contact) values (test.id('st:sale'), app.sale_code(), 'iPhone 14, 128GB', 30000, test.id('st:words'), '{}'), (test.id('st:sale2'), app.sale_code(), 'iPad Air', 20000, null, '{}');
select test.ok('a sale carries the words of its request', pg_temp.sale_feed(test.id('st:sale')) ->> 'message' like 'Do you take a cracked one? xxx%');
select test.eq('or the device', pg_temp.sale_feed(test.id('st:sale2')) ->> 'message', 'Wants to sell: iPad Air');

-- 210 newer cool leads do not push the old hot one off the list of 200
insert into app.lead (name, email, kind, brand_id, intent_score, created_at) select 'Cool ' || n, 'st-cool-' || n || '@example.test', 'contact', 'buyback', 1, now() from generate_series(1, 210) n;
select test.eq('200 rows', jsonb_array_length(pg_temp.list('open')), 200);
select test.eq('the old hot lead stands first', pg_temp.list('open') #>> '{0,id}', test.id('st:device')::text);
select test.ok('hottest first all the way', (select bool_and(h >= coalesce(n, 0)) from (select (x ->> 'intent_score')::int h, lead((x ->> 'intent_score')::int) over (order by o) n from jsonb_array_elements(pg_temp.list('pool')) with ordinality t(x, o)) q));
select test.ok('closed ones stay newest first', (select bool_and(c >= coalesce(n, '-infinity')) from (select (x ->> 'created_at')::timestamptz c, lead((x ->> 'created_at')::timestamptz) over (order by o) n from jsonb_array_elements(app.leads_list('{"scope":"closed"}') -> 'rows') with ordinality t(x, o)) q));
select test.throws('Intake reads no leads', $$select app.door(test.id('staff:st_int'), 'aal2', 'staff_read', 'leads_list', '{}')$$);
select test.throws('nor does Finance', $$select app.door(test.id('staff:st_fin'), 'aal2', 'staff_read', 'leads_list', '{}')$$);
delete from app.lead where email like 'st-cool-%@example.test';

-- an agent's To do
create function pg_temp.back(p_kind text, p_ref text) returns text language plpgsql as $$ declare i app.agent_item; begin
  insert into app.agent_item (role, source, source_ref, kind, title, outcome) values ('sales', 'inbox', p_ref, p_kind, 'Needs a person', 'I cannot do this') returning * into i;
  perform app._agent_handback(i);
  return (select url from app.todo where source = left('agent_handback:sales:' || split_part(p_ref, '@', 1), 200) and done_at is null); end $$;
select test.eq('a lead', pg_temp.back('lead_sell', test.id('st:words') || '@1'), '/staff/leads/' || test.id('st:words'));
select test.eq('a follow-up of a lead', pg_temp.back('follow_up', 'lead:' || test.id('st:bulk') || '@follow-1'), '/staff/leads/' || test.id('st:bulk'));
select test.eq('a sale', pg_temp.back('sale_message', test.id('st:sale') || '@1'), '/staff/sales/' || test.id('st:sale'));
select test.eq('a chat', pg_temp.back('chat', test.id('st:chat') || '@1'), '/staff/inbox?c=chat:' || test.id('st:chat'));
select test.eq('other work has no record to open', pg_temp.back('other', 'daily-2027-01-02'), null::text);

-- money
select test.eq('cents when there are any', (select string_agg(app.money(c), ' ' order by o) from unnest(array[28499, 28500, 5, 0, 125000050]) with ordinality x(c, o)), '$284.99 $285 $0.05 $0 $1,250,000.50');
select test.eq('no amount is no text', app.money(null), null::text);
select test.ok('the second name gives the same', app.money_exact(28499) = '$284.99' and app.money_exact(28500) = '$285');
insert into app.seller (id, email, name) values (test.id('st:seller'), 'st-seller@example.test', 'Sia Seller');
update app.sale set seller_id = test.id('st:seller') where id = test.id('st:sale');
insert into app.payout (id, sale_id, seller_id, amount_cents, method, status) values (test.id('st:pay'), test.id('st:sale'), test.id('st:seller'), 28499, 'etransfer', 'sent');
select app.door(test.id('staff:st_fin'), 'aal2', 'staff_do', 'payout_fail', jsonb_build_object('id', test.id('st:pay'), 'reason', 'Wrong address'));
select test.eq('an email names the payout to the cent', (select vars ->> 'amount' from app.notification_outbox where code = 'payout_failed' and dedupe_key like 'payout-failed:' || test.id('st:pay') || '%'), '$284.99');
select test.eq('nobody but the database calls the new functions', (select count(*) from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('_lead_words', '_agent_url')
  and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('service_role', p.oid, 'execute'))), 0::bigint);
