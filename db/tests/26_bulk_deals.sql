-- Release 3 bulk deals: a business enquiry becomes one bulk deal; a pasted list is priced from the table with the bulk
-- change and unmatched lines are flagged; the offer needs every line priced and the minimum count; the company signs the
-- bulk agreement with the signer's role; intake marks a missing device; the payout sends one statement listing every device.
select test.suite('bulk deals');
update app.device_price set set_on = current_date, active = true where true;
-- the prices this file expects, whatever earlier files changed
update app.device_price dp set price_cents = v.c from (values ('iphone-13', '128GB', 'good', 30500), ('iphone-13', '128GB', 'like-new', 36000), ('iphone-13', '128GB', 'fair', 24500), ('iphone-12', '64GB', 'like-new', 25000)) v(slug, st, cond, c)
  where dp.model_id = (select id from app.device_model where slug = v.slug) and dp.storage = v.st and dp.condition = v.cond;
select test.mk_staff('bk_sales', 'sales'); select test.mk_staff('bk_intake', 'intake'); select test.mk_staff('bk_fin', 'finance'); select test.mk_staff('bk_admin', 'admin');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create temp table bl as select (app.lead_capture('{"kind":"bulk","name":"Pat Office","email":"pat@example.test","company":"Example Dental Group","dedupe_key":"bulk-1","device":{"device_count":"26 to 50","device_types":"iPhones"}}') ->> 'id')::uuid lead_id;

select test.throws('Intake cannot start a bulk deal', format($$select pg_temp.d('bk_intake', 'staff_do', 'bulk_deal_create', '{"lead_id":"%s"}')$$, (select lead_id from bl)), 'Sales and administrators');
create temp table bd as select (pg_temp.d('bk_sales', 'staff_do', 'bulk_deal_create', jsonb_build_object('lead_id', (select lead_id from bl))) ->> 'id')::uuid id;
select test.ok('the enquiry becomes a bulk sale with the company named', (select kind = 'bulk' and status = 'requested' and contact ->> 'company' = 'Example Dental Group' from app.sale where id = (select id from bd)));
select test.throws('one bulk deal per enquiry', format($$select pg_temp.d('bk_sales', 'staff_do', 'bulk_deal_create', '{"lead_id":"%s"}')$$, (select lead_id from bl)), 'already has its bulk deal');
select test.throws('a single offer cannot be made on a business enquiry', format($$select pg_temp.d('bk_sales', 'staff_do', 'offer_create', '{"lead_id":"%s"}')$$, (select lead_id from bl)), 'bulk deal');

create temp table imp as select pg_temp.d('bk_sales', 'staff_do', 'bulk_lines_import', jsonb_build_object('id', (select id from bd), 'text',
  E'Model,Storage,Condition,Qty,IMEI\niPhone 13, 128 gb, Good, 30\niphone-12;64GB;like new;10\nPhone 99 Ultra, 128GB, good, 4\niPhone 13, 128GB, mint, 3, 35-209900-176148-1')) r;
select test.ok('the header is skipped and every line is read', (select (r ->> 'lines')::integer = 4 and (r ->> 'devices')::integer = 47 and (r ->> 'flagged')::integer = 2 from imp));
select test.ok('a line is priced from the table', (select unit_cents = 30500 and problem is null from app.bulk_line where sale_id = (select id from bd) and n = 1));
select test.ok('an unknown model is flagged, never priced', (select problem = 'Model not in the price table' and unit_cents is null from app.bulk_line where sale_id = (select id from bd) and n = 3));
select test.ok('one IMEI on a line of three is flagged', (select problem like 'One IMEI is one device%' from app.bulk_line where sale_id = (select id from bd) and n = 4));
select test.throws('the offer cannot go while lines are flagged', format($$select pg_temp.d('bk_sales', 'staff_do', 'offer_send', '{"id":"%s"}')$$, (select id from bd)), 'flagged');
select test.throws('Sales cannot hand-price a line with no table price', format($$select pg_temp.d('bk_sales', 'staff_do', 'bulk_line_set', '{"id":"%s","unit_cents":5000}')$$, (select id from app.bulk_line where sale_id = (select id from bd) and n = 3)), 'Ask an Admin');
select pg_temp.d('bk_sales', 'staff_do', 'bulk_line_set', jsonb_build_object('id', (select id from app.bulk_line where sale_id = (select id from bd) and n = 3), 'remove', true));
select pg_temp.d('bk_sales', 'staff_do', 'bulk_line_set', jsonb_build_object('id', (select id from app.bulk_line where sale_id = (select id from bd) and n = 4), 'quantity', '1'));
select test.ok('a fixed line is priced', (select problem is null and unit_cents = 36000 and quantity = 1 from app.bulk_line where sale_id = (select id from bd) and n = 4));

update app.setting set value = '-10' where key = 'bulk_adjust_pct';
select pg_temp.d('bk_sales', 'staff_do', 'bulk_line_set', jsonb_build_object('id', (select id from app.bulk_line where sale_id = (select id from bd) and n = 1), 'quantity', '30'));
select test.ok('the bulk change applies to the table price, to the dollar', (select unit_cents = 27500 from app.bulk_line where sale_id = (select id from bd) and n = 1));
update app.setting set value = '0' where key = 'bulk_adjust_pct';
select pg_temp.d('bk_sales', 'staff_do', 'bulk_line_set', jsonb_build_object('id', (select id from app.bulk_line where sale_id = (select id from bd) and n = 1), 'quantity', '30'));

select pg_temp.d('bk_sales', 'staff_do', 'offer_send', jsonb_build_object('id', (select id from bd)));
select test.ok('the offer is one price for the lot, one device row each', (select status = 'offered' and quantity = 41 and offer_cents = 30 * 30500 + 10 * 25000 + 36000 and route = 'pickup' from app.sale where id = (select id from bd))
  and (select count(*) = 41 from app.sale_device where sale_id = (select id from bd)));
select test.ok('the company is emailed the bulk offer and it lands in Updates once it has an account', exists (select 1 from app.notification_outbox where code = 'bulk_offer_ready' and to_address = 'pat@example.test'));
select test.throws('the list is locked while the offer is out', format($$select pg_temp.d('bk_sales', 'staff_do', 'bulk_lines_import', '{"id":"%s","text":"iPhone 13,128GB,good,1"}')$$, (select id from bd)), 'Withdraw it');
select test.ok('the agreement groups the list and names the company', (select app.bill_of_sale_text(s, 'X', 'Y', 'Z') like '%Seller: Example Dental Group%30 x iPhone 13 128GB (Good)%' from app.sale s where id = (select id from bd)));

select test.throws('the signer''s role is required', format($$select app.seller_act('%s', null, null, 'accept', '{"name":"Pat Q Office","address":{"line1":"1 Example St","city":"Toronto","province":"ON","postal":"M5V1A1"},"payout_method":"etransfer","payout_detail":"ap@example.test","declares":{"owner":true,"not_stolen":true,"signed_out":true,"truthful":true}}')$$, (select token from app.sale where id = (select id from bd))), 'role at the company');
select app.seller_act((select token from app.sale where id = (select id from bd)), null, null, 'accept', '{"name":"Pat Q Office","signer_title":"Office manager","address":{"line1":"1 Example St","city":"Toronto","province":"ON","postal":"M5V1A1"},"payout_method":"etransfer","payout_detail":"ap@example.test","declares":{"owner":true,"not_stolen":true,"signed_out":true,"truthful":true}}');
select test.ok('the bulk agreement is recorded with the signer''s role', (select kind = 'bulk_agreement' and signer_title = 'Office manager' and body like 'BULK SALE AGREEMENT%' from app.agreement where sale_id = (select id from bd)));
select test.ok('the pickup gets its own to-do', exists (select 1 from app.todo where source = 'sale_route:' || (select id from bd) and title like 'Book the courier pickup%'));

select pg_temp.d('bk_intake', 'staff_do', 'intake_receive', jsonb_build_object('code', (select code from app.sale where id = (select id from bd))));
select test.throws('Sales cannot mark a device missing', format($$select pg_temp.d('bk_sales', 'staff_do', 'intake_missing', '{"device_id":"%s"}')$$, (select id from app.sale_device where sale_id = (select id from bd) and n = 41)), 'Intake and administrators');
select pg_temp.d('bk_intake', 'staff_do', 'intake_missing', jsonb_build_object('device_id', (select id from app.sale_device where sale_id = (select id from bd) and n = 41)));
select test.throws('a missing device cannot be graded until it turns up', format($$select pg_temp.d('bk_intake', 'staff_do', 'intake_grade', '{"device_id":"%s","condition":"good","serial":"ABC12345","lock_state":"none"}')$$, (select id from app.sale_device where sale_id = (select id from bd) and n = 41)), 'marked missing');
update app.sale_device set graded_condition = quoted_condition, final_unit_cents = unit_cents, graded_at = now(), wiped = true, imei_check = 'clear', serial = 'SN' || lpad(n::text, 6, '0') where sale_id = (select id from bd) and not missing;
update app.sale_device set graded_condition = 'fair', final_unit_cents = 24500, grade_note = 'Cracked camera lens', lock_state = 'none' where sale_id = (select id from bd) and n = 1;
-- release 5: the lower price carries its evidence (two photos of that device)
select app.document_add(jsonb_build_object('kind', 'intake_photo', 'sale_id', (select id from bd), 'device_id', d.id, 'key', 'intake/2026/11/bulk-d1-' || g, 'content_type', 'image/jpeg', 'bytes', 1000, 'sha256', 'd' || g, 'staff_id', test.id('staff:bk_intake')))
  from app.sale_device d, generate_series(1, 2) g where d.sale_id = (select id from bd) and d.n = 1;
select app.document_add(jsonb_build_object('kind', 'intake_photo', 'sale_id', (select id from bd), 'key', 'intake/2026/11/bulk.jpg', 'content_type', 'image/jpeg', 'bytes', 1000, 'sha256', 'b', 'staff_id', test.id('staff:bk_intake')));
select pg_temp.d('bk_intake', 'staff_do', 'intake_finish', jsonb_build_object('id', (select id from bd), 'reason', 'One device has a cracked camera lens and one was not in the shipment.'));
select test.ok('a missing device and a lower grade make one final offer for the lot', (select status = 'final_offer_sent' and final_cents = offer_cents - 36000 - 6000 from app.sale where id = (select id from bd)));
select test.ok('the statement lists every device with the change and the missing one', (select jsonb_array_length(st -> 'devices') = 41 and (st ->> 'missing')::integer = 1 and (st ->> 'lowered')::integer = 1
  and (select (x ->> 'change_cents')::integer = -6000 and x ->> 'note' = 'Cracked camera lens' from jsonb_array_elements(st -> 'devices') x where (x ->> 'n')::integer = 1)
  and (select x ->> 'note' = 'Not in the shipment' and (x ->> 'final_cents')::integer = 0 from jsonb_array_elements(st -> 'devices') x where (x ->> 'n')::integer = 41) from (select app.bulk_statement((select id from bd)) st) z));

select app.seller_act((select token from app.sale where id = (select id from bd)), null, null, 'final_accept', '{"name": "Test Signer", "declares": {"seen": true}}');
update app.seller set id_verified_at = now(), id_verified_until = now() + interval '1 year' where email = 'pat@example.test';
update app.setting set value = '100000000' where key = 'payout_finance_limit_cents';
select pg_temp.d('bk_fin', 'staff_do', 'payout_prepare', jsonb_build_object('id', (select id from app.payout where sale_id = (select id from bd) and kind = 'payout')));
select pg_temp.d('bk_admin', 'staff_do', 'payout_approve', jsonb_build_object('id', (select id from app.payout where sale_id = (select id from bd) and kind = 'payout'))) where (select needs_approval from app.payout where sale_id = (select id from bd) and kind = 'payout');
select pg_temp.d('bk_fin', 'staff_do', 'payout_send', jsonb_build_object('id', (select id from app.payout where sale_id = (select id from bd) and kind = 'payout'), 'reference', 'CA7788ZZ'));
select test.ok('after the payout the company gets its statement and the payout notice', (select count(*) from app.notification_outbox where to_address = 'pat@example.test' and code in ('bulk_statement_ready', 'payout_sent')) = 2);
select test.ok('the statement shows the amount paid and the wipe count', (select (st ->> 'paid_cents')::integer = (select final_cents from app.sale where id = (select id from bd)) and (st ->> 'wiped')::integer = 40 from (select app.bulk_statement((select id from bd)) st) z));
select test.ok('the statement reaches the account under Updates', exists (select 1 from app.seller_notice n join app.seller x on x.id = n.seller_id where x.email = 'pat@example.test' and n.code = 'bulk_statement_ready'));
select test.ok('the business inbox lists the deal', (select bool_or(r ->> 'sale_id' = (select id::text from bd)) from jsonb_array_elements(pg_temp.d('bk_sales', 'staff_read', 'business_list', '{"view":"all"}') -> 'rows') r));
update app.setting set value = '100000' where key = 'payout_finance_limit_cents';
