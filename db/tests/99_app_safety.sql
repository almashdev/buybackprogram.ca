-- 0111: money codes set up by the person, calls a minute per phone, a phone key for yourself, private phone alerts.
select test.suite('app safety');
select test.mk_staff('as_admin', 'admin'), test.mk_staff('as_admin2', 'admin'), test.mk_staff('as_fin', 'finance'), test.mk_staff('as_sales', 'sales'), test.mk_staff('as_intake', 'intake'), test.mk_staff('as_owner', 'sales'), test.mk_staff('as_off', 'finance'), test.mk_staff('as_away', 'finance');
update app.staff set owner = true where id = test.id('staff:as_owner');
update app.staff set active = false where id = test.id('staff:as_off');
update app.staff set suspended_at = now() where id = test.id('staff:as_away');
create function pg_temp.acc(p_who text) returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', 'staff_read', 'staff_account') $$;
\set secret 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP'

-- 1. money codes
select test.throws('Sales cannot set up money codes', format($$select app.money_totp_self(%L, 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP', 100)$$, test.id('staff:as_sales')), 'Finance and Admins');
select test.throws('Intake cannot set up money codes', format($$select app.money_totp_self(%L, 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP', 100)$$, test.id('staff:as_intake')), 'Finance and Admins');
select test.throws('a person who left cannot', format($$select app.money_totp_self(%L, 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP', 100)$$, test.id('staff:as_off')), 'Finance and Admins');
select test.throws('a suspended person cannot', format($$select app.money_totp_self(%L, 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP', 100)$$, test.id('staff:as_away')), 'Finance and Admins');
select test.throws('an odd secret is refused', format($$select app.money_totp_self(%L, 'short', 100)$$, test.id('staff:as_fin')), 'Start again');
select test.throws('no step, no setup', format($$select app.money_totp_self(%L, 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP', null)$$, test.id('staff:as_fin')), 'Start again');
select test.ok('Finance reads that codes are possible and not set up', pg_temp.acc('as_fin') @> '{"money": true, "money_since": null}');
select test.ok('Sales reads that money codes are not for them', pg_temp.acc('as_sales') @> '{"money": false}');
select app.money_totp_self(test.id('staff:as_fin'), :'secret', 100);
select app.money_totp_self(test.id('staff:as_admin'), :'secret', 100);
select app.money_totp_self(test.id('staff:as_owner'), :'secret', 100);
select test.eq('Finance, an Admin and the owner have codes', (select count(*) from app.money_totp where staff_id in (test.id('staff:as_fin'), test.id('staff:as_admin'), test.id('staff:as_owner'))), 3::bigint);
select test.ok('the account page says since when and never the secret', pg_temp.acc('as_fin') ->> 'money_since' is not null and pg_temp.acc('as_fin')::text !~ 'JBSWY');
select test.eq('the code that confirmed the setup does not work again', app.money_totp_used(test.id('staff:as_fin'), 'k', 100, true), false);
select test.eq('the next code works', app.money_totp_used(test.id('staff:as_fin'), 'k', 101, true), true);
select test.throws('a second setup is refused', format($$select app.money_totp_self(%L, 'KRSXG5CTMVRXEZLUKRSXG5CTMVRXEZLU', 200)$$, test.id('staff:as_fin')), 'already set up');
select test.eq('and the first secret stays', app.money_totp_get(test.id('staff:as_fin')) ->> 'secret', :'secret');
select test.throws('Finance cannot clear codes', format($$select app.money_totp_clear(%L, %L)$$, test.id('staff:as_fin'), test.id('staff:as_admin')), 'Only an Admin');
select test.throws('Sales cannot clear codes', format($$select app.money_totp_clear(%L, %L)$$, test.id('staff:as_sales'), test.id('staff:as_fin')), 'Only an Admin');
select test.throws('an Admin cannot clear their own codes', format($$select app.money_totp_clear(%L, %L)$$, test.id('staff:as_admin'), test.id('staff:as_admin')), 'Another Admin');
select test.throws('nothing to clear is said', format($$select app.money_totp_clear(%L, %L)$$, test.id('staff:as_admin'), test.id('staff:as_admin2')), 'no money codes');
select test.ok('Staff access shows who has codes', (select bool_and((r ->> 'money_code')::boolean = (r ->> 'id' in (test.id('staff:as_fin')::text, test.id('staff:as_admin')::text, test.id('staff:as_owner')::text)))
  from jsonb_array_elements(app.door(test.id('staff:as_admin'), 'aal2', 'admin_read', 'staff_access') -> 'rows') r where r ->> 'id' in (select id::text from app.staff where id in (test.id('staff:as_fin'), test.id('staff:as_admin'), test.id('staff:as_admin2'), test.id('staff:as_owner'), test.id('staff:as_sales')))));
select app.money_totp_clear(test.id('staff:as_admin2'), test.id('staff:as_fin'));
select test.eq('another Admin clears them', app.money_totp_get(test.id('staff:as_fin')), null::jsonb);
select test.lives('and the person sets up new ones', format($$select app.money_totp_self(%L, 'KRSXG5CTMVRXEZLUKRSXG5CTMVRXEZLU', 200)$$, test.id('staff:as_fin')));
select test.ok('setting up and clearing are in the audit log', (select count(*) from app.audit_log where action = 'money.totp_set' and actor = test.id('staff:as_fin')::text) = 2
  and exists (select 1 from app.audit_log where action = 'money.totp_cleared' and actor = test.id('staff:as_admin2')::text and subject = test.id('staff:as_fin')::text));

-- 2 and 3. a phone key for each role, with that role only, and its limit
create temp table pk as select w, app.phone_key_new(test.id('staff:' || w), 'My phone') ->> 'token' t from unnest(array['as_sales', 'as_intake', 'as_fin', 'as_admin']) w;
select test.ok('each role gets a key that acts as that person with that role', (select bool_and(a ->> 'ok' = 'true' and a ->> 'staff_id' = test.id('staff:' || w)::text and a ->> 'scope' = 'write'
  and a ->> 'role' = case w when 'as_fin' then 'finance' else substr(w, 4) end) from (select w, app.api_auth(app.token_hash(t), true) a from pk) x));
select test.throws('a suspended person gets no key', format($$select app.phone_key_new(%L, 'My phone')$$, test.id('staff:as_away')), 'do not have access');
select test.throws('a person who left gets no key', format($$select app.phone_key_new(%L, 'My phone')$$, test.id('staff:as_off')), 'do not have access');
select test.throws('the door makes no phone key: it does not know the fresh second step', format($$select app.door(%L, 'aal2', 'staff_do', 'phone_key_new', '{"label":"My phone"}')$$, test.id('staff:as_sales')), 'not available');
select test.ok('Admin sees the keys of everyone', (select count(distinct r ->> 'who') >= 4 from jsonb_array_elements(app.door(test.id('staff:as_admin'), 'aal2', 'staff_read', 'api_keys_list') -> 'rows') r));
select test.throws('Sales cannot end the key of Intake', format($$select app.door(%L, 'aal2', 'staff_do', 'api_key_revoke', jsonb_build_object('id', %L))$$, test.id('staff:as_sales'), (select id from app.api_key where staff_id = test.id('staff:as_intake'))), 'not found');
update app.setting set value = '3' where key = 'phone_calls_per_minute'; update app.setting set value = '1' where key = 'api_calls_per_minute';
select app.api_auth(app.token_hash(t), true) from pk where w = 'as_sales'; select app.api_auth(app.token_hash(t), true) from pk where w = 'as_sales';
select test.eq('a phone stops at its own limit', (select app.api_auth(app.token_hash(t), true) ->> 'status' from pk where w = 'as_sales'), '429');
select test.eq('the same key outside the app has the other limit', (select app.api_auth(app.token_hash(t)) ->> 'ok' from pk where w = 'as_sales'), 'true');
select test.eq('and stops there', (select app.api_auth(app.token_hash(t)) ->> 'status' from pk where w = 'as_sales'), '429');
insert into app.oauth_client (id, name, redirect_uris) values ('as-client', 'Assistant', array['https://assistant.example.test/cb']);
create temp table ck as select app.api_token_new(test.id('staff:as_sales'), 'Assistant', 'write', 'as-client', 90) ->> 'token' t;
select app.api_auth(app.token_hash(t)) from ck;
select test.eq('a connected assistant keeps its own limit', (select app.api_auth(app.token_hash(t)) ->> 'status' from ck), '429');
update app.setting set value = '240' where key = 'phone_calls_per_minute'; update app.setting set value = '60' where key = 'api_calls_per_minute';
update app.staff set last_seen_at = now() - interval '4 days' where id = test.id('staff:as_intake');
select app.api_auth(app.token_hash(t), true) from pk where w = 'as_intake';
select test.ok('work in the app counts as use of the portal', (select last_seen_at > now() - interval '1 minute' from app.staff where id = test.id('staff:as_intake')));

-- 4. private alerts
select app.push_register(jsonb_build_object('staff_id', test.id('staff:as_sales'), 'key_id', (select id from app.api_key where staff_id = test.id('staff:as_sales') and client_id is null), 'platform', 'ios', 'token', 'tok-shared-aaaaaaaaaaaaaaaa'));
select app.push_register(jsonb_build_object('staff_id', test.id('staff:as_intake'), 'platform', 'ios', 'token', 'tok-intake-aaaaaaaaaaaaaaaa'));
create function pg_temp.waiting(p_token text) returns bigint language sql as $$ select count(*) from app.push_outbox o join app.push_device d on d.id = o.device_id where d.token = p_token and o.status = 'queued' $$;
select app.push_notify(null, test.id('staff:as_sales'), 'leads', 'A private lead', 'x', '/staff/leads');
select app.push_notify(null, test.id('staff:as_intake'), 'sales', 'Another phone', 'x', '/staff/sales');
select app.push_register(jsonb_build_object('staff_id', test.id('staff:as_sales'), 'platform', 'ios', 'token', 'tok-shared-aaaaaaaaaaaaaaaa'));
select test.eq('the same person registers again: the alert stays', pg_temp.waiting('tok-shared-aaaaaaaaaaaaaaaa'), 1::bigint);
select app.push_register(jsonb_build_object('staff_id', test.id('staff:as_fin'), 'platform', 'ios', 'token', 'tok-shared-aaaaaaaaaaaaaaaa'));
select test.eq('the phone changes hands: the waiting alert of the earlier person is gone', pg_temp.waiting('tok-shared-aaaaaaaaaaaaaaaa'), 0::bigint);
select test.eq('another phone keeps its alert', pg_temp.waiting('tok-intake-aaaaaaaaaaaaaaaa'), 1::bigint);
select test.eq('a new alert for the earlier person does not reach the phone', app.push_notify(null, test.id('staff:as_sales'), 'leads', 'Later', 'x', '/staff/leads'), 0);
insert into app.seller (email) values ('as-seller@example.test');
select app.push_notify(null, test.id('staff:as_fin'), 'alerts', 'For Finance', 'x', '/staff');
select app.push_register(jsonb_build_object('seller_id', (select id from app.seller where email = 'as-seller@example.test'), 'platform', 'ios', 'token', 'tok-shared-aaaaaaaaaaaaaaaa'));
select test.eq('from staff to a seller too', pg_temp.waiting('tok-shared-aaaaaaaaaaaaaaaa'), 0::bigint);
select test.eq('signing out takes the phone and its waiting alerts away', (app.push_unregister(jsonb_build_object('staff_id', test.id('staff:as_intake'), 'token', 'tok-intake-aaaaaaaaaaaaaaaa')) ->> 'n')::integer, 1);
select test.eq('no alert waits for a phone that is gone', pg_temp.waiting('tok-intake-aaaaaaaaaaaaaaaa'), 0::bigint);

select app.push_register(jsonb_build_object('staff_id', test.id('staff:as_intake'), 'platform', 'ios', 'token', 'tok-purge-aaaaaaaaaaaaaaaaa'));
insert into app.push_outbox (device_id, topic, payload, created_at, send_after) select id, 'late', '{}', now() - interval '20 days', now() + interval '1 day' from app.push_device where token = 'tok-purge-aaaaaaaaaaaaaaaaa';
insert into app.push_outbox (device_id, topic, payload, created_at, send_after) select id, 'old', '{}', now() - interval '20 days', now() - interval '15 days' from app.push_device where token = 'tok-purge-aaaaaaaaaaaaaaaaa';
select app.push_result('{"results": []}');
select test.eq('old alerts go by the time they were due, not the time they were written', (select string_agg(o.topic, ',') from app.push_outbox o join app.push_device d on d.id = o.device_id where d.token = 'tok-purge-aaaaaaaaaaaaaaaaa'), 'late');

-- the end of a key, and of a person
select app.push_register(jsonb_build_object('staff_id', test.id('staff:as_fin'), 'key_id', (select id from app.api_key where staff_id = test.id('staff:as_fin')), 'platform', 'ios', 'token', 'tok-fin-aaaaaaaaaaaaaaaaaaa'));
select app.door(test.id('staff:as_admin'), 'aal2', 'staff_do', 'api_key_revoke', jsonb_build_object('id', (select id from app.api_key where staff_id = test.id('staff:as_fin'))));
select test.eq('Admin ends the key of another person', (select app.api_auth(app.token_hash(t), true) ->> 'status' from pk where w = 'as_fin'), '401');
select test.eq('and that phone gets no more alerts', (select count(*) from app.push_device where token = 'tok-fin-aaaaaaaaaaaaaaaaaaa'), 0::bigint);
select app.staff_suspend(test.id('staff:as_sales'), false);
select test.ok('suspending a person ends every key at once, the assistant too', not exists (select 1 from app.api_key where staff_id = test.id('staff:as_sales') and revoked_at is null)
  and (select app.api_auth(app.token_hash(t), true) ->> 'status' from pk where w = 'as_sales') = '401');
select app.staff_suspend(test.id('staff:as_sales'), true);
select test.eq('access back does not bring an old key back', (select app.api_auth(app.token_hash(t), true) ->> 'status' from pk where w = 'as_sales'), '401');
update app.staff set suspended_at = now() where id = test.id('staff:as_intake');
select test.ok('days away end the key and the alerts of the phone as well', (select app.api_auth(app.token_hash(t), true) ->> 'status' from pk where w = 'as_intake') = '401'
  and not exists (select 1 from app.push_device where staff_id = test.id('staff:as_intake')));
select test.eq('the key of an Admin still works', (select app.api_auth(app.token_hash(t), true) ->> 'ok' from pk where w = 'as_admin'), 'true');
-- staff access follows the hub's list (0173): the message as the hub sends it
select test.mk_staff('sl_fin', 'finance');
create function pg_temp.hub(p jsonb) returns boolean language sql as $$ select app.staff_sync(jsonb_build_object('staff_id', test.id('staff:sl_fin'), 'email', 'sl_fin@example.test', 'name', 'Fin Test', 'role', 'finance', 'functions', '[]'::jsonb, 'mv', 4) || p) $$;
create function pg_temp.sl_in(p_sid text) returns void language sql as $$
  select app.staff_sign_in(jsonb_build_object('id', test.id('staff:sl_fin'), 'email', 'sl_fin@example.test', 'name', 'Fin Test', 'role', 'finance', 'sid', p_sid));
  select app.push_register(jsonb_build_object('staff_id', test.id('staff:sl_fin'), 'platform', 'ios', 'token', 'tok-list-' || p_sid || '-aaaaaaaaaaaa')) $$;
create function pg_temp.sl_state(p_sid text) returns text language sql as $$ select (app.session_state(p_sid, test.id('staff:sl_fin')) ->> 'ended') || ' ' || (select count(*) from app.push_device where staff_id = test.id('staff:sl_fin')) || ' ' || (select count(*) from app.api_key where staff_id = test.id('staff:sl_fin') and revoked_at is null) || ' ' || (select active from app.staff where id = test.id('staff:sl_fin')) $$;
insert into app.document (id, kind, storage_key, content_type, bytes, sha256) values (test.id('sl-doc'), 'id_front', 'id/sl-doc', 'image/jpeg', 10, 'x');
select pg_temp.sl_in('sl-1'), app.phone_key_new(test.id('staff:sl_fin'), 'Phone');
select test.eq('signed in: the session, the phone and its key are good', pg_temp.sl_state('sl-1'), 'false 1 1 true');
select app.staff_sessions_end(test.id('staff:sl_fin'));
select test.eq('a revoke by person ends the session, the phone and its key, and leaves them staff', pg_temp.sl_state('sl-1'), 'true 0 0 true');
select pg_temp.sl_in('sl-2');
select test.eq('the next sign-in works', pg_temp.sl_state('sl-2'), 'false 1 0 true');
select test.eq('ended at the hub: known here', pg_temp.hub('{"status": "ended"}'), true);
select test.eq('and out', pg_temp.sl_state('sl-2'), 'true 0 0 false');
select pg_temp.hub('{"status": "active", "role": "sales"}');
select test.eq('let back in with the role of now, and they sign in again', pg_temp.sl_state('sl-2') || (select role from app.staff where id = test.id('staff:sl_fin')), 'true 0 0 truesales');
create function pg_temp.sl_is() returns text language sql as $$ select concat_ws(' ', role, active::text, email, hub_mv) from app.staff where id = test.id('staff:sl_fin') $$;
select pg_temp.hub('{"status": "ended", "mv": 3}');
select test.eq('the message before the last one changes nothing', pg_temp.sl_is(), 'sales true sl_fin@example.test 4');
select pg_temp.hub('{"status": "ended", "mv": 5, "email": "other@example.test"}');
select test.eq('an end changes that only, not the email', pg_temp.sl_is(), 'sales false sl_fin@example.test 5');
select pg_temp.hub('{"status": "active", "role": "sales", "mv": 5}');
select pg_temp.sl_in('sl-new'), app.phone_key_new(test.id('staff:sl_fin'), 'New phone');
insert into app.audit_log (actor, action, subject, detail, at) values (test.id('staff:sl_fin')::text, 'sign_in', 'sso', '{"sid": "sl-old"}', now() - interval '2 hours');
select app.staff_sessions_end(test.id('staff:sl_fin'), now() - interval '1 hour');
select test.eq('a new authenticator ends the sessions from before it only', pg_temp.sl_state('sl-old') || ' / ' || pg_temp.sl_state('sl-new'), 'true 1 1 true / false 1 1 true');
update app.staff set hub_mv = 4, role = 'sales' where id = test.id('staff:sl_fin');
select pg_temp.hub('{"status": "active", "role": "pilot"}');
select test.eq('a role this business does not have opens nothing', (select role || active from app.staff where id = test.id('staff:sl_fin')), 'salesfalse');
select test.eq('somebody who never signed in here gets no row', pg_temp.hub(jsonb_build_object('status', 'active', 'staff_id', gen_random_uuid())), false);
-- a sign-in under way when the hub ended somebody opens nothing
create function pg_temp.sl_late(p_id uuid, p_mv integer) returns text language sql as $$
  select app.staff_sign_in(jsonb_build_object('id', p_id, 'email', 'late@example.test', 'name', 'Late Example', 'role', 'sales', 'sid', 'sl-late', 'mv', p_mv)) ->> 'refused' $$;
select test.eq('ended before the first sign-in: kept as ended', pg_temp.hub(jsonb_build_object('staff_id', test.id('sl-late'), 'status', 'ended', 'mv', 7, 'email', 'Late@example.test')), true);
select test.eq('so the sign-in under way is refused, with the old count and with the same', concat_ws(' ', pg_temp.sl_late(test.id('sl-late'), 6), pg_temp.sl_late(test.id('sl-late'), 7)), 'true true');
select test.eq('and nothing opened', app.session_ended('sl-late', test.id('sl-late')), true);
select test.eq('let back in: the next sign-in works and keeps the count', coalesce(pg_temp.sl_late(test.id('sl-late'), 8), 'in') || (select ' ' || active || ' ' || hub_mv from app.staff where id = test.id('sl-late')), 'in true 8');
select test.eq('an end from before that sign-in changes nothing', pg_temp.hub(jsonb_build_object('staff_id', test.id('sl-late'), 'status', 'ended', 'mv', 7)) and not app.session_ended('sl-late', test.id('sl-late')), true);
update app.staff set active = false where id = test.id('sl-late');
select test.throws('a message without a status is refused', $$select pg_temp.hub('{}')$$, 'active or ended');
select pg_temp.sl_in('sl-3');
select test.ok('Finance opens an ID picture', app.document_open(test.id('sl-doc'), test.id('staff:sl_fin'), null, null) is not null);
update app.staff set suspended_at = now() where id = test.id('staff:sl_fin');
select test.ok('a person whose access is paused opens no file', app.document_open(test.id('sl-doc'), test.id('staff:sl_fin'), null, null) is null);
select test.throws('reads no bug report', $$select app.bug_reports_read(test.id('staff:sl_fin'))$$, 'Bug reports are for staff');
select test.throws('and adds no phone', $$select app.push_register(jsonb_build_object('staff_id', test.id('staff:sl_fin'), 'platform', 'ios', 'token', 'tok-list-paused-aaaaaaaaaaaa'))$$, 'Sign in to continue');
select pg_temp.hub('{"status": "active"}');
select test.ok('the hub does not lift a pause for days away', (select suspended_at is not null from app.staff where id = test.id('staff:sl_fin')));
select pg_temp.hub('{"status": "ended"}');
select test.eq('no browser role can call the new functions', has_function_privilege('anon', 'app.money_totp_self(uuid, text, bigint)', 'execute') or has_function_privilege('authenticated', 'app.money_totp_clear(uuid, uuid)', 'execute') or has_function_privilege('authenticated', 'app.phone_key_new(uuid, text)', 'execute'), false);
update app.staff set active = false where id in (select test.id('staff:' || x) from unnest(array['as_admin', 'as_admin2', 'as_fin', 'as_sales', 'as_intake', 'as_owner', 'as_away']) x);
-- a key makes no key, a connected assistant is not a phone, and an old alert row ends with any key of its person
select test.ok('no door route makes a key', not exists (select 1 from app.door_route where route like '%api_key_create'));
select test.mk_staff('ks_admin', 'admin'); select test.mk_staff('ks_sales', 'sales');
select test.throws('Sales make no script key', $$select app.script_key_new(test.id('staff:ks_sales'), 'Mine', 'read')$$, 'administrators');
create temp table ks as select app.script_key_new(test.id('staff:ks_admin'), 'Report', 'write') ->> 'token' as t;
insert into app.oauth_client (id, name, redirect_uris) values ('ks-client', 'Test assistant', array['https://example.test/cb']) on conflict do nothing;
create temp table kc as select app.api_token_new(test.id('staff:ks_admin'), 'Assistant', 'write', 'ks-client', 90) ->> 'token' as t;
select test.eq('an assistant''s key is refused in the app', (select app.api_auth(app.token_hash(t), true) ->> 'status' from kc), '403');
select test.eq('and works at its own address', (select app.api_auth(app.token_hash(t), false) ->> 'ok' from kc), 'true');
insert into app.push_device (staff_id, platform, token) values (test.id('staff:ks_admin'), 'ios', repeat('k', 60));
update app.api_key set revoked_at = now() where token_hash = (select app.token_hash(t) from ks);
select test.ok('an alert row with no key ends with the key', not exists (select 1 from app.push_device where staff_id = test.id('staff:ks_admin')));
