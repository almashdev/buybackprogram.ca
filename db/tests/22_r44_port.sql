-- Release 44 port (0021): a Sales person reads the leads they hold and the open pool, never a lead another person holds;
-- the hub's list follows the same rule for a Sales actor; a Call reads the number only for the person who holds the lead.
select test.suite('r44 port');
select test.mk_staff('r44admin', 'admin'); select test.mk_staff('r44sam', 'sales'); select test.mk_staff('r44sol', 'sales');
create temp table r44 as select
  (app.lead_capture('{"kind":"contact","name":"Pat Pool","email":"pat@example.test","phone":"+15550100111","dedupe_key":"r44a"}') ->> 'id')::uuid as pool,
  (app.lead_capture('{"kind":"contact","name":"Hal Held","email":"hal@example.test","phone":"+15550100112","dedupe_key":"r44b"}') ->> 'id')::uuid as held;
update app.lead set owner_id = test.id('staff:r44sol'), claimed_at = now() where id = (select held from r44);
select test.ok('Sales sees the open pool',
  exists (select 1 from jsonb_array_elements(app.door(test.id('staff:r44sam'), 'aal2', 'staff_read', 'leads_list', '{}') -> 'rows') x where x ->> 'name' = 'Pat Pool'));
select test.ok('but never a lead another person holds',
  not exists (select 1 from jsonb_array_elements(app.door(test.id('staff:r44sam'), 'aal2', 'staff_read', 'leads_list', '{}') -> 'rows') x where x ->> 'name' = 'Hal Held'));
select test.ok('the holder sees it', exists (select 1 from jsonb_array_elements(app.door(test.id('staff:r44sol'), 'aal2', 'staff_read', 'leads_list', '{"scope":"mine"}') -> 'rows') x where x ->> 'name' = 'Hal Held'));
select test.ok('Admin sees every lead', exists (select 1 from jsonb_array_elements(app.door(test.id('staff:r44admin'), 'aal2', 'staff_read', 'leads_list', '{}') -> 'rows') x where x ->> 'name' = 'Hal Held'));
select test.ok('the lead does not open for another Sales person', app.door(test.id('staff:r44sam'), 'aal2', 'staff_read', 'lead_get', jsonb_build_object('id', (select held from r44))) is null);
select test.throws('nor takes their note', format($$select app.door(%L, 'aal2', 'staff_do', 'lead_note_add', '{"id":"%s","body":"x","kind":"note"}')$$, test.id('staff:r44sam'), (select held from r44)), 'not found');
select test.throws('nor their status', format($$select app.door(%L, 'aal2', 'staff_do', 'lead_set_status', '{"id":"%s","status":"won"}')$$, test.id('staff:r44sam'), (select held from r44)), 'not found');
select test.throws('a Call needs the lead claimed', format($$select app.door(%L, 'aal2', 'staff_read', 'lead_call_target', '{"id":"%s"}')$$, test.id('staff:r44sam'), (select pool from r44)), 'Claim the lead');
select test.eq('the holder''s Call reads the number on the server', app.door(test.id('staff:r44sol'), 'aal2', 'staff_read', 'lead_call_target', jsonb_build_object('id', (select held from r44))) ->> 'phone', '+15550100112');
select test.ok('the hub list for a Sales actor leaves out other people''s leads',
  not exists (select 1 from jsonb_array_elements(app.internal_list('leads', 100, null, null, jsonb_build_object('only_owner', test.id('staff:r44sam')))) x where x ->> 'name' = 'Hal Held')
  and exists (select 1 from jsonb_array_elements(app.internal_list('leads', 100, null, null, jsonb_build_object('only_owner', test.id('staff:r44sam')))) x where x ->> 'name' = 'Pat Pool'));
-- Release 46 port (0025): an Admin shows a lead's phone to one salesperson, audited, hidden again or on reassignment;
-- Sales ask for it with one Admin to-do per lead.
create temp table r46 as select app.lead_capture(jsonb_build_object('kind', 'contact', 'name', 'Una Lock', 'email', 'una-' || gen_random_uuid() || '@example.test', 'phone', '+15550107777', 'message', 'Call me')) ->> 'id' as id;
select test.ok('a pool lead shows Sales a masked number', app.door(test.id('staff:r44sam'), 'aal2', 'staff_read', 'lead_get', jsonb_build_object('id', (select id from r46))) ->> 'phone' like '%•••%');
select app.door(test.id('staff:r44sam'), 'aal2', 'staff_do', 'lead_phone_ask', jsonb_build_object('id', (select id from r46)));
select app.door(test.id('staff:r44sam'), 'aal2', 'staff_do', 'lead_phone_ask', jsonb_build_object('id', (select id from r46)));
select test.eq('asking twice makes one Admin to-do', (select count(*) from app.todo where source = 'lead_phone_ask:' || (select id from r46) || ':' || test.id('staff:r44sam') and done_at is null and role = 'admin'), 1::bigint);
select test.throws('Sales cannot show a number', format($$select app.door(test.id('staff:r44sam'), 'aal2', 'admin_do', 'lead_phone_unlock', '{"id":"%s","to":"%s"}')$$, (select id from r46), test.id('staff:r44sam')), 'administrators');
select app.door(test.id('staff:r44admin'), 'aal2', 'admin_do', 'lead_phone_unlock', jsonb_build_object('id', (select id from r46), 'to', test.id('staff:r44sam'), 'reason', 'Seller asked for a call back'));
select test.eq('the unlocked person sees the full number', app.door(test.id('staff:r44sam'), 'aal2', 'staff_read', 'lead_get', jsonb_build_object('id', (select id from r46))) ->> 'phone', '+15550107777');
select test.ok('another salesperson still sees it masked', app.door(test.id('staff:r44sol'), 'aal2', 'staff_read', 'lead_get', jsonb_build_object('id', (select id from r46))) ->> 'phone' like '%•••%');
select test.ok('the ask is done, the person has an alert and the unlock is audited', not exists (select 1 from app.todo where source like 'lead_phone_ask:%' and done_at is null)
  and exists (select 1 from app.alert where staff_id = test.id('staff:r44sam') and code = 'lead_phone_shown') and exists (select 1 from app.audit_log where action = 'lead_phone_unlock'));
select app.door(test.id('staff:r44admin'), 'aal2', 'admin_do', 'lead_phone_hide', jsonb_build_object('id', (select id from r46), 'to', test.id('staff:r44sam')));
select test.ok('Hide it again masks it and is audited', app.door(test.id('staff:r44sam'), 'aal2', 'staff_read', 'lead_get', jsonb_build_object('id', (select id from r46))) ->> 'phone' like '%•••%' and exists (select 1 from app.audit_log where action = 'lead_phone_hide'));
select app.door(test.id('staff:r44admin'), 'aal2', 'admin_do', 'lead_phone_unlock', jsonb_build_object('id', (select id from r46), 'to', test.id('staff:r44sam')));
select app.door(test.id('staff:r44sol'), 'aal2', 'staff_do', 'lead_claim', jsonb_build_object('id', (select id from r46)));
select test.ok('the unlock is hidden by itself when the lead goes to someone else', exists (select 1 from app.lead_phone_unlock where lead_id = (select id from r46)::uuid and hidden_why = 'reassigned') and not app.phone_unlocked_for(test.id('staff:r44sam'), (select id from r46)::uuid));
