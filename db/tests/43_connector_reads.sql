-- 0066: connector read tools (comms, ID checks, tax, photos) through the door, by role.
select test.suite('43 connector reads');
insert into app.staff (id, email, name, role) values (test.id('staff:cx_fin'), 'cx-fin@example.test', 'Fay Finance', 'finance'),
  (test.id('staff:cx_sam'), 'cx-sam@example.test', 'Sam Sales', 'sales'), (test.id('staff:cx_other'), 'cx-oli@example.test', 'Oli Sales', 'sales'),
  (test.id('staff:cx_int'), 'cx-ivy@example.test', 'Ivy Intake', 'intake') on conflict (id) do nothing;
insert into app.seller (id, email, name, phone) values (test.id('seller:cx'), 'cx-seller@example.test', 'Cory Seller', '+15550100977');
insert into app.sale (id, code, title, offer_cents, status, seller_id, owner_id) values (test.id('sale:cx'), app.sale_code(), 'iPhone 13 128GB', 30000, 'received', test.id('seller:cx'), test.id('staff:cx_sam'));
insert into app.phone_thread (id, phone) values (test.id('thread:cx'), '+15550100977');
insert into app.phone_call (id, thread_id, direction, started_at, answered_at, ended_at, answered_by) values ('cx-call-1', test.id('thread:cx'), 'in', now() - interval '1 hour', now() - interval '59 minutes', now() - interval '55 minutes', test.id('staff:cx_sam'));
insert into app.phone_message (id, thread_id, direction, at, body) values ('cx-msg-1', test.id('thread:cx'), 'in', now() - interval '50 minutes', 'Is my phone there yet?');
insert into app.sale_note (sale_id, body, author) values (test.id('sale:cx'), 'Called about the arrival', test.id('staff:cx_sam'));
insert into app.document (id, kind, sale_id, seller_id, storage_key, content_type, bytes, sha256) values
  (test.id('doc:cx_id'), 'id_front', test.id('sale:cx'), test.id('seller:cx'), 'id/cx-front.jpg', 'image/jpeg', 10, repeat('a', 64)),
  (test.id('doc:cx_ph'), 'intake_photo', test.id('sale:cx'), test.id('seller:cx'), 'intake/cx-1.jpg', 'image/jpeg', 10, repeat('b', 64));
insert into app.identity_check (seller_id, sale_id, doc_id) values (test.id('seller:cx'), test.id('sale:cx'), test.id('doc:cx_id'));
insert into app.expense (spent_on, category, amount_cents, vendor, tax_cents) values ((now() at time zone 'America/Toronto')::date, 'repairs', 11300, 'Tool shop', 1300);

create temp table cx as select app.door(test.id('staff:cx_sam'), 'aal2', 'staff_read', 'cx_comms', jsonb_build_object('sale_id', test.id('sale:cx'))) r;
select test.eq('the call on the shared line', (select r -> 'calls' -> 0 ->> 'seconds' from cx), '240');
select test.eq('the text', (select r -> 'texts' -> 0 ->> 'body' from cx), 'Is my phone there yet?');
select test.eq('the note on the sale', (select r -> 'notes' -> 0 ->> 'body' from cx), 'Called about the arrival');
select test.eq('no phone number in the answer', (select r::text like '%5550100977%' from cx), false);
select test.throws('another salesperson cannot read it', format($$select app.door(%L, 'aal2', 'staff_read', 'cx_comms', jsonb_build_object('sale_id', %L))$$, test.id('staff:cx_other'), test.id('sale:cx')), 'Only the person who holds');
select test.throws('intake cannot read conversations', format($$select app.door(%L, 'aal2', 'staff_read', 'cx_comms', jsonb_build_object('sale_id', %L))$$, test.id('staff:cx_int'), test.id('sale:cx')), 'Conversations are for Sales');
select test.eq('Finance reads ID checks with the image as a file reference', app.door(test.id('staff:cx_fin'), 'aal2', 'staff_read', 'cx_id_checks', jsonb_build_object('sale_id', test.id('sale:cx'))) -> 0 -> 'images' -> 0 -> 'file' ->> '_file', test.id('doc:cx_id')::text);
select test.throws('Sales cannot read ID checks', format($$select app.door(%L, 'aal2', 'staff_read', 'cx_id_checks', '{}')$$, test.id('staff:cx_sam')), 'Finance and Admin');
select test.eq('the expense HST', (select x ->> 'hst_cents' from jsonb_array_elements(app.door(test.id('staff:cx_fin'), 'aal2', 'staff_read', 'cx_tax', '{}') -> 'expenses') x where x ->> 'vendor' = 'Tool shop'), '1300');
select test.throws('a range backwards is refused', format($$select app.door(%L, 'aal2', 'staff_read', 'cx_tax', '{"from": "2026-02-01", "to": "2026-01-01"}')$$, test.id('staff:cx_fin')), 'at most 400 days');
select test.eq('intake reads the photos, not the ID', (select string_agg(x ->> 'kind', ',') from jsonb_array_elements(app.door(test.id('staff:cx_int'), 'aal2', 'staff_read', 'cx_photos', jsonb_build_object('sale_id', test.id('sale:cx'))) -> 'photos') x), 'intake_photo');
select test.eq('a browser role cannot run them', has_function_privilege('anon', 'app.cx_comms(jsonb)', 'execute') or has_function_privilege('authenticated', 'app.cx_tax(jsonb)', 'execute'), false);
