-- Release 4: the device check provider's answers, a flagged device held until an Admin clears it with a reason, the
-- risk panel by role, and retention of what a device we did not buy leaves behind.
select test.suite('risk and retention');
select test.mk_staff('rk_admin', 'admin'); select test.mk_staff('rk_fin', 'finance'); select test.mk_staff('rk_sales', 'sales'); select test.mk_staff('rk_intake', 'intake');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
insert into app.sale (id, code, title, offer_cents, status) values (test.id('rk-sale'), 'BB-RISK01', 'iPhone 13', 30000, 'received');
insert into app.sale_device (id, sale_id, n, model_name, storage, quoted_condition, unit_cents, imei, graded_condition, graded_at, final_unit_cents) values
  (test.id('rk-dev1'), test.id('rk-sale'), 1, 'iPhone 13', '128GB', 'good', 30000, '353456789010000', 'good', now(), 30000),
  (test.id('rk-dev2'), test.id('rk-sale'), 2, 'iPhone 13', '128GB', 'good', 30000, '352099001761481', 'good', now(), 30000);
select test.ok('the provider work list has both recorded IMEIs', (select count(*) = 2 from jsonb_array_elements(app.imei_auto_take(10)) x where x ->> 'id' in (test.id('rk-dev1')::text, test.id('rk-dev2')::text)));
select app.imei_auto_result(jsonb_build_object('id', test.id('rk-dev1'), 'result', 'flagged', 'note', 'Reported lost or stolen'));
select app.imei_auto_result(jsonb_build_object('id', test.id('rk-dev2'), 'result', 'clear', 'note', 'No record'));
select test.ok('a flag holds the device and alerts Finance and Admin', (select imei_check = 'flagged' and check_source = 'provider' from app.sale_device where id = test.id('rk-dev1')) and exists (select 1 from app.notification_outbox where code = 'staff_risk_hold' and dedupe_key like 'imei-flag:' || test.id('rk-dev1') || '%'));
select test.ok('a provider answer is never repeated over a staff decision', not (app.imei_auto_result(jsonb_build_object('id', test.id('rk-dev1'), 'result', 'clear')) ->> 'ok')::boolean);
select test.ok('the payout stays blocked while a device is flagged', 'The IMEI check is not clear for every device' = any(app.payout_blockers(test.id('rk-sale'))));
select test.throws('Sales cannot see the risk panel', $$select pg_temp.d('rk_sales', 'staff_read', 'risk_list')$$, 'Finance and administrators');
select test.ok('Finance sees the hold on the risk panel', (select bool_or(r ->> 'device_id' = test.id('rk-dev1')::text and r ->> 'check' = 'flagged') from jsonb_array_elements(pg_temp.d('rk_fin', 'staff_read', 'risk_list') -> 'rows') r));
select test.throws('Intake cannot clear a flagged device', format($$select pg_temp.d('rk_intake', 'staff_do', 'imei_check_set', '{"device_id":"%s","result":"clear","note":"checked again"}')$$, test.id('rk-dev1')), 'Admin only');
select test.throws('an Admin clears only with a reason', format($$select pg_temp.d('rk_admin', 'staff_do', 'imei_check_set', '{"device_id":"%s","result":"clear","note":"checked again"}')$$, test.id('rk-dev1')), 'reason the hold can be lifted');
select pg_temp.d('rk_admin', 'staff_do', 'imei_check_set', jsonb_build_object('device_id', test.id('rk-dev1'), 'result', 'clear', 'note', 'Carrier record checked', 'reason', 'The owner showed the police report was withdrawn'));
select test.ok('the clearing is kept on the device and in the audit log', (select cleared_reason like 'The owner showed%' and cleared_by = test.id('staff:rk_admin') from app.sale_device where id = test.id('rk-dev1')) and exists (select 1 from app.audit_log where action = 'risk_cleared' and subject = test.id('rk-dev1')::text));
-- retention: a device we did not buy loses its identifiers after the set months; a bought one keeps them
insert into app.sale (id, code, title, offer_cents, status) values (test.id('rk-ret'), 'BB-RISK02', 'Pixel 7', 20000, 'requested');
insert into app.sale_device (id, sale_id, n, model_name, quoted_condition, unit_cents, imei, grade_note) values (test.id('rk-dev3'), test.id('rk-ret'), 1, 'Pixel 7', 'fair', 20000, '490154203237518', 'Back glass cracked');
update app.sale set status = 'cancelled', closed_at = now() - interval '7 months' where id = test.id('rk-ret');
select test.ok('the retention run counts the unbought device', (app.retention_run() ->> 'devices')::integer >= 1);
select test.ok('and clears what it left behind', (select imei is null and grade_note is null and ids_purged_at is not null from app.sale_device where id = test.id('rk-dev3')));
select test.ok('a device still in a live sale keeps its IMEI', (select imei is not null from app.sale_device where id = test.id('rk-dev2')));
select test.ok('the run is in the audit log', exists (select 1 from app.audit_log where action = 'retention_run'));
