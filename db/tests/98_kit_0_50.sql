-- 0096: seller payouts, the customer lookup, investor emails and a new academy section, on this site's own tables
-- (REQ-112). The kit tests every case of its own functions (src/sql/tests/30 to 37).
select test.suite('kit 0.50');
select test.mk_staff('k5adm', 'admin'); select test.mk_staff('k5fin', 'finance'); select test.mk_staff('k5sales', 'sales');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
select on_ as was_on from app.payout_switch \gset
update app.payout_switch set on_ = true;
insert into app.seller (id, email, name, id_verified_until) values (test.id('seller:k5'), 'k5-seller@example.test', 'Kay Example', now() + interval '1 year');
select app.seller_bank_save(test.id('seller:k5'), '{"account_holder": "Kay Example", "institution_no": "001", "transit_no": "12345", "account_no": "enc:v1:test", "account_last4": "4567"}');
select pg_temp.d('k5adm', 'admin_do', 'payout_bank_verify', jsonb_build_object('id', (select id from app.payout_bank where party_id = test.id('seller:k5'))));
-- a payout on Airwallex (fixture rows, flows skipped)
create function pg_temp.pay(p_label text, p_cents integer) returns void language plpgsql as $$
begin
  set local session_replication_role = replica;
  insert into app.sale (id, code, title, offer_cents, final_cents, status, seller_id) values (test.id('sale:' || p_label), 'BB-' || upper(p_label) || '000', 'iPhone 15', p_cents, p_cents, 'inspected', test.id('seller:k5'));
  insert into app.agreement (sale_id, template_version, body, sha256, signer_name, declarations) values (test.id('sale:' || p_label), 1, 'x', 'x', 'Kay Example', '{}');
  set local session_replication_role = origin;
  insert into app.payout (id, sale_id, seller_id, amount_cents, method) values (test.id('payout:' || p_label), test.id('sale:' || p_label), test.id('seller:k5'), p_cents, 'bank');
  perform pg_temp.d('k5fin', 'staff_do', 'payout_prepare', jsonb_build_object('id', test.id('payout:' || p_label)));
  update app.payout set status = 'approved' where id = test.id('payout:' || p_label) and needs_approval;
  perform pg_temp.d('k5fin', 'staff_do', 'payout_awx_queue', jsonb_build_object('id', test.id('payout:' || p_label)));
end $$;
select pg_temp.pay('k5a', 90050); select pg_temp.pay('k5b', 20000); select pg_temp.pay('k5c', 500);
create function pg_temp.fit(p_cents bigint, variadic p_l text[]) returns text language sql as $$
  select (select coalesce(string_agg(substr(o.sale_code, 6, 1), ''), '') from (select s.code sale_code from jsonb_array_elements_text(f -> 'send') with ordinality x (id, n) join app.payout y on y.id = x.id::uuid join app.sale s on s.id = y.sale_id order by n) o)
    || ' ' || (f ->> 'waiting') || ' ' || (f ->> 'waiting_cents')
  from app.payout_awx_fit(jsonb_build_object('available_cents', p_cents, 'ids', (select jsonb_agg(test.id('payout:' || l) order by n) from unnest(p_l) with ordinality u (l, n)))) f $$;
create function pg_temp.todos(p_like text) returns text language sql as $$ select string_agg(title, '|' order by title) from app.todo where source like p_like and done_at is null $$;

-- the wallet pays what fits
select test.eq('what fits goes, the rest waits', pg_temp.fit(25000, 'k5a', 'k5b', 'k5c'), 'BC 1 90050');
select test.eq('one To do says what is missing, to the cent', pg_temp.todos('payout_wallet'), 'Add $855.50 CAD to the Airwallex wallet: 1 payout waits for money and goes out in the next run after that');
select test.eq('an empty wallet sends nothing', pg_temp.fit(0, 'k5a', 'k5b', 'k5c'), ' 3 110550');
select test.eq('the same To do, with the new amount', pg_temp.todos('payout_wallet'), 'Add $1,105.50 CAD to the Airwallex wallet: 3 payouts wait for money and go out in the next run after that');
select test.eq('enough money: all go', pg_temp.fit(110550, 'k5a', 'k5b', 'k5c'), 'ABC 0 0');
select test.ok('and the To do closes', pg_temp.todos('payout_wallet') is null);
select test.throws('no wallet amount is not taken for an empty wallet', format($$select app.payout_awx_fit('{"ids": ["%s"]}')$$, test.id('payout:k5a')), 'No wallet amount');
select test.eq('nothing due needs no wallet amount', app.payout_awx_fit('{"ids": []}') ->> 'waiting', '0');

-- one the claim refuses reserves nothing, and is told
update app.seller set id_verified_until = now() - interval '1 day' where id = test.id('seller:k5');
select test.eq('refused ones are passed on and reserve no money', pg_temp.fit(0, 'k5a', 'k5b'), 'AB 0 0');
select app.payout_awx_watch(); select app.payout_awx_watch();
select test.eq('each is one To do for the Admins', (select count(*) from app.todo where source like 'payout\_awx:%' and role = 'admin' and title like '%is not sent: The seller''s ID is not approved%' and done_at is null), 3::bigint);
update app.seller set id_verified_until = now() + interval '1 year' where id = test.id('seller:k5');
select app.payout_awx_watch();
select test.ok('cleared: they close by themselves', pg_temp.todos('payout\_awx:%') is null);

-- one that was tried
select app.payout_awx_claim(test.id('payout:k5b'));
select app.payout_awx_result(test.id('payout:k5b'), '{"error": "fetch failed", "final": false}');
select test.eq('tried before: goes on with an empty wallet, so its answer is looked up', pg_temp.fit(0, 'k5a', 'k5b'), 'B 1 90050');
select test.throws('never sent by hand while Airwallex may hold it', format($$select pg_temp.d('k5fin', 'staff_do', 'payout_send', '{"id": "%s", "reference": "ET123456"}')$$, test.id('payout:k5b')), 'being sent through Airwallex');
update app.payout_switch set on_ = false;
select app.payout_awx_watch();
select test.eq('switched off: a tried one is looked up first, a new one can be taken off', pg_temp.todos('payout\_awx:%'),
  'BB-K5A000: the payout waits on Airwallex, and Airwallex payouts are off. Turn them on, or take it off Airwallex and send it by hand|BB-K5B000: the payout was tried and Airwallex may hold it. Do not pay it by hand: look for the transfer in Airwallex, then take it off Airwallex|BB-K5C000: the payout waits on Airwallex, and Airwallex payouts are off. Turn them on, or take it off Airwallex and send it by hand');
update app.payout_switch set on_ = true;
select app.payout_awx_watch();
select test.eq('looked up again with the same request id', (select (c ->> 'recover') || ' ' || right(c ->> 'request_id', 2) from app.payout_awx_claim(test.id('payout:k5b')) c), 'true _1');
select app.payout_awx_result(test.id('payout:k5b'), '{"transfer_id": "tr_k5", "status": "APPROVAL_REJECTED"}');
select test.ok('a transfer refused in Airwallex approval stays with Airwallex, it can still be approved there', (select awx_queued_at is not null and transfer_id = 'tr_k5' from app.payout where id = test.id('payout:k5b')));
select app.payout_awx_watch();
select test.eq('and is told', pg_temp.todos('payout\_awx:%'), 'BB-K5B000: the payout was sent to Airwallex but is not paid. Look at the transfer in Airwallex before anything is sent again');
update app.payout set claimed_at = null where id = test.id('payout:k5b');
select test.throws('taken off only once it is cancelled there', format($$select pg_temp.d('k5adm', 'admin_do', 'payout_awx_release', '{"id": "%s"}')$$, test.id('payout:k5b')), 'Cancel the transfer tr_k5');
select pg_temp.d('k5adm', 'admin_do', 'payout_awx_release', jsonb_build_object('id', test.id('payout:k5b'), 'checked', true));
select pg_temp.d('k5fin', 'staff_do', 'payout_awx_queue', jsonb_build_object('id', test.id('payout:k5b')));
select test.eq('then it goes again under a new request id', (select (c ->> 'recover') || ' ' || right(c ->> 'request_id', 2) from app.payout_awx_claim(test.id('payout:k5b')) c), 'false _2');
select app.payout_awx_watch();
select test.ok('its To do closed', pg_temp.todos('payout\_awx:%') is null);

-- the hub's lookup
insert into app.lead (id, kind, name, email, phone, company, status) values (test.id('lead:k5'), 'contact', 'Lou Example', 'k5-lead@example.test', '+15550105050', ' Example Traders ', 'new');
update app.sale set lead_id = test.id('lead:k5') where id = test.id('sale:k5a');
select test.eq('the phone lookup carries the id and the company', (select (r ->> 'id') || ' ' || (r ->> 'company') || ' ' || (r #>> '{items,0,open}') from app.customer_lookup('+15550105050') r), test.id('lead:k5') || ' Example Traders true');
select test.eq('by id: who it is and their open sale', (select concat_ws(' ', r ->> 'id', r ->> 'name', r ->> 'company', r ->> 'kind', r ->> 'open_orders', r #>> '{open_items,0,number}') from app.customer_get(jsonb_build_object('id', test.id('lead:k5'))) r), test.id('lead:k5') || ' Lou Example Example Traders lead 1 BB-K5A000');
select test.eq('by email, any case', app.customer_get('{"email": "K5-Lead@example.test"}') ->> 'id', test.id('lead:k5')::text);
select test.eq('a sale with no lead, by its id', (select concat_ws(' ', r ->> 'id', r ->> 'name', r ->> 'kind') from app.customer_get(jsonb_build_object('id', test.id('sale:k5c'))) r), test.id('sale:k5c') || ' Kay Example customer');
select test.ok('nobody: null', app.customer_get('{"id": "00000000-0000-4000-8000-00000000dead"}') is null and app.customer_get('{"email": "nobody@example.test"}') is null and app.customer_get('{}') is null);

-- investor emails leave
select app.investor_mail_put('k5-investor@example.test', 'K5 update', '<p>Hi</p>', 'Hi');
select test.ok('an investor email is picked up by the sender', exists (select 1 from jsonb_array_elements(app.outbox_due(100) -> 'rows') r where r ->> 'to' = 'k5-investor@example.test'));

-- a new academy section does not close the portal to staff who had finished
begin;
create function pg_temp.seed(p_sections jsonb) returns jsonb language sql as $$
  select app.learn_seed(jsonb_build_object('academy', jsonb_build_object(
    'paths', jsonb_build_array(jsonb_build_object('code', 'k5', 'title', 'K5', 'roles', '["sales", "finance"]'::jsonb, 'sections', p_sections)),
    'sections', (select jsonb_agg(jsonb_build_object('slug', x, 'title', x, 'lessons', '[]'::jsonb, 'questions',
      (select jsonb_agg(jsonb_build_object('prompt', 'Question ' || i, 'options', '["Right", "Wrong"]'::jsonb, 'answer', 0)) from generate_series(1, 5) i))) from unnest(array['k5-one', 'k5-new']) x)))) $$;
select pg_temp.seed('["k5-one"]');
update app.learn_setting set gate = true;
select app.learn_attempt(test.id('staff:k5sales'), 'k5-one', '{"answers": [0, 0, 0, 0, 0]}');
select pg_temp.seed('["k5-one", "k5-new"]');
select app.learn_gate(test.id('staff:k5sales')) ->> 'blocked' as k5_done, app.learn_gate(test.id('staff:k5fin')) ->> 'blocked' as k5_not \gset
rollback;
select test.eq('finished before: open after a new section; not finished: held', :'k5_done' || ' ' || :'k5_not', 'false true');

-- leave nothing behind
delete from app.notification_outbox where to_address in ('k5-investor@example.test', 'k5-seller@example.test');
delete from app.todo where source in (select 'payout_awx:' || id from app.payout where seller_id = test.id('seller:k5')) or source = 'payout_wallet';
delete from app.payout where seller_id = test.id('seller:k5');
delete from app.payout_bank where party_id = test.id('seller:k5');
begin;
set local session_replication_role = replica;
delete from app.agreement where sale_id in (select id from app.sale where seller_id = test.id('seller:k5'));
delete from app.sale where seller_id = test.id('seller:k5');
delete from app.lead where id = test.id('lead:k5');
delete from app.seller where id = test.id('seller:k5');
commit;
update app.payout_switch set on_ = :'was_on';
