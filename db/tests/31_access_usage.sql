-- Release 3, part 4: door routes, the usage guard, account merge, sign-in by Google and by texted code, API keys and
-- the connector, inbound email.
select test.suite('access and usage');
select test.mk_staff('au_admin', 'admin'); select test.mk_staff('au_sales', 'sales'); select test.mk_staff('au_intake', 'intake');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;

-- door routes
select test.throws('an unknown call is still refused', $$select pg_temp.d('au_admin', 'admin_read', 'no_such_call')$$, 'not available');
select test.throws('a routed Admin call is closed to Sales', $$select pg_temp.d('au_sales', 'admin_read', 'usage_view')$$, 'administrators');

-- usage guard
update app.usage_rule set daily_limit = 10 where service = 'texts';
select app.usage_set('texts', 8);
select test.ok('the warning share raises one Admin alert', (select count(*) = 1 from app.alert where code = 'staff_usage_alert' and staff_id = test.id('staff:au_admin')));
select app.usage_set('texts', 9);
select test.ok('a second figure above the warning share does not alert again', (select count(*) = 1 from app.alert where code = 'staff_usage_alert' and staff_id = test.id('staff:au_admin')));
select app.usage_set('texts', 10);
select test.ok('reaching the limit alerts again, urgent', exists (select 1 from app.alert where code = 'staff_usage_alert' and tier = 'urgent' and staff_id = test.id('staff:au_admin')));
select test.ok('Sales does not get usage alerts', not exists (select 1 from app.alert where code = 'staff_usage_alert' and staff_id = test.id('staff:au_sales')));
select test.ok('the banner shows the figure in money', (select bool_or(b ->> 'text' like 'Texts sent: 10 of 10 texts today, about 15 cents%') from jsonb_array_elements(pg_temp.d('au_admin', 'admin_read', 'usage_banner')) b));
select app.usage_set('maps', 1000, true);
select test.ok('a pausing service pauses at its limit', app.usage_paused('maps') and not app.usage_paused('texts'));
select test.ok('the server load past its limit asks for saved copies', (app.usage_collect('{"disk_pct": 40, "load_pct": 99}') ->> 'degrade')::boolean);
select test.ok('the email limit is read from the email setting', (select r ->> 'limit_text' = '500 emails' from jsonb_array_elements(pg_temp.d('au_admin', 'admin_read', 'usage_view') -> 'rows') r where r ->> 'service' = 'email'));
select test.throws('a rule needs a sensible warning share', $$select pg_temp.d('au_admin', 'admin_do', 'usage_rule_set', '{"service":"texts","warn_pct":"5","daily_limit":"10"}')$$, 'whole number');
select pg_temp.d('au_admin', 'admin_do', 'usage_rule_set', '{"service":"texts","warn_pct":"70","daily_limit":"250"}');
select test.ok('Admin changes a rule, kept in the audit log', (select warn_pct = 70 and daily_limit = 250 from app.usage_rule where service = 'texts') and exists (select 1 from app.audit_log where action = 'usage_rule_set'));

-- account merge and earlier requests
insert into app.seller (id, email, name, email_verified_at) values (test.id('au-keep'), 'keep@example.test', 'Robin Example', now()), (test.id('au-old'), 'old@example.test', null, null);
update app.seller set phone = '+15550100123' where id = test.id('au-old');
insert into app.lead (id, kind, form, email, name) values (test.id('au-lead'), 'sell', 'sell', 'old@example.test', 'Robin Example');
insert into app.sale (id, code, title, offer_cents, status, seller_id) values (test.id('au-sale'), 'BB-AU0001', 'iPhone 12', 20000, 'offered', test.id('au-old'));
select test.throws('a merge needs a reason', format($$select pg_temp.d('au_admin', 'admin_do', 'seller_merge', '{"keep_id":"%s","merge_email":"old@example.test"}')$$, test.id('au-keep')), 'same person');
select test.throws('Sales cannot merge accounts', format($$select pg_temp.d('au_sales', 'admin_do', 'seller_merge', '{"keep_id":"%s","merge_email":"old@example.test","reason":"asked by phone"}')$$, test.id('au-keep')), 'administrators');
select pg_temp.d('au_admin', 'admin_do', 'seller_merge', jsonb_build_object('keep_id', test.id('au-keep'), 'merge_email', 'OLD@example.test', 'reason', 'The seller asked by phone'));
select test.ok('the sale moves to the kept account', (select seller_id = test.id('au-keep') from app.sale where id = test.id('au-sale')));
select test.ok('missing details are filled from the merged account', (select phone = '+15550100123' from app.seller where id = test.id('au-keep')));
select test.ok('the old address now signs in to the kept account', app.seller_for_email('old@example.test') = test.id('au-keep') and (app.seller_auth('old@example.test') ->> 'id')::uuid = test.id('au-keep'));
select test.ok('both addresses are told', (select count(*) = 2 from app.notification_outbox where code = 'accounts_merged'));
select test.ok('the merge is in the audit log', exists (select 1 from app.audit_log where action = 'seller_merge' and subject = test.id('au-keep')::text));
insert into app.seller (id, email) values (test.id('au-late'), 'late@example.test');
insert into app.lead (id, kind, form, email) values (test.id('au-lead2'), 'sell', 'sell', 'late@example.test');
insert into app.sale (id, code, title, offer_cents, status, lead_id) values (test.id('au-sale2'), 'BB-AU0002', 'iPad Air', 15000, 'offered', test.id('au-lead2'));
select test.ok('an unproven address attaches nothing', app.seller_attach_earlier(test.id('au-late')) = 0);
select app.seller_link_use(app.seller_link_new(test.id('au-late'), 'sign_in', interval '30 minutes'), 'sign_in');
select test.ok('a sign-in link proves the address and attaches the earlier sale', (select seller_id = test.id('au-late') from app.sale where id = test.id('au-sale2')));

-- sign-in by texted code
select test.ok('a number with no account gets no text, and the answer is the same', (app.phone_code_start('+15550100999', '123456') ->> 'ok')::boolean and not exists (select 1 from app.text_outbox where to_phone = '+15550100999'));
select app.phone_code_start('+15550100123', '481516');
select test.ok('the code goes by text with no business name', exists (select 1 from app.text_outbox where to_phone = '+15550100123' and body like 'Your sign-in code is 481516%' and body !~* 'buyback'));
select test.ok('only the hash of the code is kept', not exists (select 1 from app.seller_phone_code where code_hash like '%481516%'));
select test.ok('a wrong code is refused', app.phone_code_verify('+15550100123', '000000') is null);
select test.ok('and counted', (select tries = 1 from app.seller_phone_code where phone = '+15550100123' and used_at is null));
select test.ok('the right code signs in to the account', app.phone_code_verify('+15550100123', '481516') = test.id('au-keep'));
select test.throws('a code works once', $$select app.phone_code_verify('+15550100123', '481516')$$, 'expired');
select app.phone_code_start('+15550100123', '111111'); select app.phone_code_start('+15550100123', '222222');
select test.throws('a number may ask for a few codes an hour', $$select app.phone_code_start('+15550100123', '333333')$$, 'Wait an hour');

-- Google
select test.ok('a verified Google address signs in to the existing account', app.seller_oauth('{"sub":"g-1000001","email":"keep@example.test","email_verified":"true","name":"Robin Example"}') = test.id('au-keep'));
select test.ok('and links the Google id to it', (select google_sub = 'g-1000001' from app.seller where id = test.id('au-keep')));
select test.ok('the Google id finds the account next time, whatever the address', app.seller_oauth('{"sub":"g-1000001","email":"other@example.test","email_verified":"false"}') = test.id('au-keep'));
select test.throws('an unverified Google address is refused', $$select app.seller_oauth('{"sub":"g-1000002","email":"new@example.test","email_verified":"false"}')$$, 'not verified');
select test.ok('a new verified address gets a new account', app.seller_oauth('{"sub":"g-1000003","email":"new@example.test","email_verified":"true","name":"Ari Example"}') is not null);
select test.ok('and a welcome', exists (select 1 from app.notification_outbox where code = 'seller_account_created' and to_address = 'new@example.test'));

-- API keys, the connector and previews
select test.throws('Sales cannot make an API key', $$select pg_temp.d('au_sales', 'admin_do', 'api_key_create', '{"label":"My key","scope":"read"}')$$, 'administrators');
create temp table k as select (pg_temp.d('au_admin', 'admin_do', 'api_key_create', '{"label":"Reports","scope":"read"}') ->> 'token') t;
select test.ok('the key is shown once and only its hash is kept', (select t like 'bbk_%' from k) and not exists (select 1 from app.api_key where token_hash = (select t from k)));
select test.ok('a new key tells Admin', exists (select 1 from app.notification_outbox where code = 'staff_api_access'));
select test.ok('the key signs in as its person', (select (app.api_auth(app.token_hash(t)) ->> 'staff_id')::uuid = test.id('staff:au_admin') from k));
update app.staff set active = false where id = test.id('staff:au_admin');
select test.ok('a suspended person''s key stops at once', (select not (app.api_auth(app.token_hash(t)) ->> 'ok')::boolean from k));
update app.staff set active = true where id = test.id('staff:au_admin');
update k set t = pg_temp.d('au_admin', 'admin_do', 'api_key_create', '{"label":"Reports","scope":"read"}') ->> 'token' where true; -- 0111: the end of access ends the key for good
update app.setting set value = '2' where key = 'api_calls_per_minute';
select app.api_auth(app.token_hash(t)) from k; select app.api_auth(app.token_hash(t)) from k;
select test.ok('the per-minute limit holds', (select (app.api_auth(app.token_hash(t)) ->> 'status') = '429' from k));
update app.setting set value = '60' where key = 'api_calls_per_minute';
create temp table c as select app.oauth_client_register('{"client_name":"Assistant","redirect_uris":["https://assistant.example.test/callback"]}') ->> 'client_id' id;
select test.throws('a plain http redirect is refused', $$select app.oauth_client_register('{"redirect_uris":["http://evil.example.test/cb"]}')$$, 'https');
create temp table o as select app.oauth_code_new(jsonb_build_object('client_id', (select id from c), 'staff_id', test.id('staff:au_sales'), 'redirect_uri', 'https://assistant.example.test/callback',
  'challenge', 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM', 'scope', 'write')) code;
select test.ok('a wrong PKCE proof gets nothing', app.oauth_code_use(jsonb_build_object('code', (select code from o), 'client_id', (select id from c), 'redirect_uri', 'https://assistant.example.test/callback', 'verifier_s256', 'x')) ->> 'error' = 'invalid_grant');
select test.ok('a code is single use, even after a wrong proof', app.oauth_code_use(jsonb_build_object('code', (select code from o), 'client_id', (select id from c), 'redirect_uri', 'https://assistant.example.test/callback',
  'verifier_s256', 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')) ->> 'error' = 'invalid_grant');
create temp table o2 as select app.oauth_code_new(jsonb_build_object('client_id', (select id from c), 'staff_id', test.id('staff:au_sales'), 'redirect_uri', 'https://assistant.example.test/callback',
  'challenge', 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM', 'scope', 'write')) code;
create temp table tok as select app.oauth_code_use(jsonb_build_object('code', (select code from o2), 'client_id', (select id from c), 'redirect_uri', 'https://assistant.example.test/callback', 'verifier_s256', 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')) j;
select test.ok('the connector gets a token that acts as the person, with their role', (select (app.api_auth(app.token_hash(j ->> 'token')) ->> 'role') = 'sales' from tok));
create temp table pv as select app.api_preview_new((select id from app.api_key where client_id = (select id from c)), 'lead_note_add', '{"id":"x","body":"Called back"}') id;
select test.ok('a change is done only with its own preview', not app.api_preview_use((select id from app.api_key where client_id = (select id from c)), (select id from pv), 'lead_note_add', '{"id":"x","body":"Something else"}')
  and app.api_preview_use((select id from app.api_key where client_id = (select id from c)), (select id from pv), 'lead_note_add', '{"id":"x","body":"Called back"}')
  and not app.api_preview_use((select id from app.api_key where client_id = (select id from c)), (select id from pv), 'lead_note_add', '{"id":"x","body":"Called back"}'));
select test.ok('Sales sees only their own keys', (select bool_and((r ->> 'mine')::boolean) from jsonb_array_elements(pg_temp.d('au_sales', 'staff_read', 'api_keys_list') -> 'rows') r));

-- inbound email
select test.ok('a reply from the seller lands on their open sale', app.inbound_email_take('{"from":"Old@example.test","subject":"Re: Your offer","text":"Can I drop it off on Friday?","message_id":"<m1@example.test>"}') ->> 'matched' = 'sale');
select test.ok('as a seller message', exists (select 1 from app.sale_message where sale_id = test.id('au-sale') and sender = 'seller' and body like 'Can I drop it off%'));
select test.ok('the same email twice is kept once', (app.inbound_email_take('{"from":"old@example.test","text":"Can I drop it off on Friday?","message_id":"<m1@example.test>"}') ->> 'repeat')::boolean);
insert into app.lead (id, kind, form, email, name, status) values (test.id('au-lead3'), 'contact', 'contact', 'asker@example.test', 'Kai Example', 'new');
select test.ok('a reply from a lead becomes a note and alerts Sales', app.inbound_email_take('{"from":"asker@example.test","text":"Do you buy Pixel tablets?","message_id":"<m2@example.test>"}') ->> 'matched' = 'lead');
select test.ok('as a note, with a Sales alert', exists (select 1 from app.lead_note where lead_id = test.id('au-lead3') and kind = 'email') and exists (select 1 from app.alert where code = 'staff_lead_email'));
select test.ok('a stranger becomes a contact request', app.inbound_email_take('{"from":"stranger@example.test","subject":"Selling 12 laptops","text":"We have 12 laptops to sell.","message_id":"<m3@example.test>"}') ->> 'matched' = 'new_lead');
select test.ok('as a lead', exists (select 1 from app.lead where email = 'stranger@example.test' and kind = 'contact'));
select test.ok('automatic replies and our own addresses are ignored', app.inbound_email_take('{"from":"robot@example.test","text":"Out of office","auto":true}') ->> 'matched' = 'ignored'
  and app.inbound_email_take('{"from":"sales@buybackprogram.ca","text":"loop"}') ->> 'matched' = 'ignored');
