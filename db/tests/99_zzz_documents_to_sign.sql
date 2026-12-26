-- Documents to sign (REQ-112). The rules and the evidence are the kit's own test; here is what BuyBack adds: who sees what, whom
-- each role may pick, the limits of Settings, the emails, and what happens when an account is deleted or merged.
select test.suite('documents to sign');
select test.mk_staff('sal99', 'sales') as sal, test.mk_staff('oth99', 'sales') as oth, test.mk_staff('int99', 'intake') as "int", test.mk_staff('fin99', 'finance') as fin, test.mk_staff('adm99', 'admin') as adm \gset
insert into app.seller (email, name, phone) values ('guest99@example.test', 'Gina Signseller', '+15550100991') returning id as gid \gset
insert into app.seller (email, name) values ('owes99@example.test', 'Olaf Signseller') returning id as oid \gset
insert into app.lead (kind, name, email, company, owner_id, status) values ('bulk', 'Bea Signbulk', 'bulk99@example.test', 'Example Clinic', :'sal', 'contacted') returning id as bid \gset
insert into app.partner (name, slug, contact_email) values ('Pia Signpartner', 'sign99', 'partner99@example.test') returning id as pid \gset
create function pg_temp.door(p_staff uuid, p_call text, p_name text, p jsonb) returns jsonb language sql as $$ select app.door(p_staff, 'aal2', p_call, p_name, p) $$;
create function pg_temp.new(p_staff uuid, p_kind text, p_party text, p_email text, p_after text default null) returns uuid language plpgsql as $$
declare d uuid := (pg_temp.door(p_staff, 'staff_do', 'sign_doc_new', jsonb_build_object('title', 'Site waiver', 'file_key', 'sign/2026/12/' || gen_random_uuid() || '.pdf', 'file_sha256', repeat('a', 64), 'bytes', 1000, 'pages', 2,
    'signers', jsonb_build_array(jsonb_build_object('name', 'Sid Signer', 'email', p_email, 'party_kind', p_kind, 'party_id', p_party)))) ->> 'id')::uuid;
begin
  perform pg_temp.door(p_staff, 'staff_do', 'sign_doc_save', jsonb_build_object('id', d, 'after_note', p_after, 'fields', jsonb_build_array(jsonb_build_object('id', 'a', 'kind', 'signature', 'who', 'signer', 'n', 0, 'page', 1, 'x', 0.1, 'y', 0.1, 'w', 0.3, 'h', 0.05))));
  return d;
end $$;
create function pg_temp.send(p_staff uuid, p_doc uuid) returns jsonb language sql as $$
  select pg_temp.door(p_staff, 'staff_do', 'sign_doc_send', jsonb_build_object('id', p_doc, 'updated_at', pg_temp.door(p_staff, 'staff_read', 'sign_doc', jsonb_build_object('id', p_doc)) ->> 'updated_at', 'sent_key', 'sign/2026/12/' || gen_random_uuid() || '.pdf', 'sent_sha256', repeat('b', 64))) $$;
create function pg_temp.finds(p_staff uuid) returns text language sql as $$ select string_agg(x ->> 'kind', ',' order by x ->> 'kind') from jsonb_array_elements(pg_temp.door(p_staff, 'staff_read', 'sign_people', '{"q": "99@example.test"}')) x where x ->> 'name' like '%Sign%' $$;
create function pg_temp.sees(p_staff uuid, variadic p uuid[]) returns bigint language sql as $$ select count(*) from jsonb_array_elements(pg_temp.door(p_staff, 'staff_read', 'sign_docs', '{}')) x where (x ->> 'id')::uuid = any (p) $$;
create function pg_temp.page(p_token text) returns jsonb language sql as $$ select app.sign_page(p_token, false) $$;

select test.eq('a desk finds sellers, Sales also its own business leads, an Admin partners too', concat_ws('|', pg_temp.finds(:'int'), pg_temp.finds(:'fin'), pg_temp.finds(:'sal'), pg_temp.finds(:'oth'), pg_temp.finds(:'adm')), 'seller,seller|seller,seller|business,seller,seller|seller,seller|business,partner,seller,seller');
select test.throws('Intake cannot send to a partner by its id', format('select pg_temp.new(%L, ''partner'', %L, ''partner99@example.test'')', :'int', :'pid'), 'Type their name');

select pg_temp.new(:'int', 'seller', :'gid', 'guest99@example.test') as d1, pg_temp.new(:'fin', 'other', '', 'other99@example.test') as d2, pg_temp.new(:'sal', 'seller', :'oid', 'owes99@example.test', 'Open the calendar') as d3, pg_temp.new(:'adm', 'business', :'bid', 'bulk99@example.test') as d4 \gset
select test.eq('each desk sees its own and an Admin sees all', concat_ws(',', pg_temp.sees(:'int', :'d1', :'d2', :'d3', :'d4'), pg_temp.sees(:'fin', :'d1', :'d2', :'d3', :'d4'), pg_temp.sees(:'sal', :'d1', :'d2', :'d3', :'d4'), pg_temp.sees(:'adm', :'d1', :'d2', :'d3', :'d4')), '1,1,2,4');
select test.eq('only an Admin gets the phone number filled in', concat_ws('|', pg_temp.door(:'int', 'staff_read', 'sign_doc', jsonb_build_object('id', :'d1')) #> '{signers,0,known}' ->> 'phone', pg_temp.door(:'adm', 'staff_read', 'sign_doc', jsonb_build_object('id', :'d1')) #> '{signers,0,known}' ->> 'phone'), '+15550100991');
select test.throws('another desk cannot open it by its address', format('select pg_temp.door(%L, ''staff_read'', ''sign_doc'', %L)', :'fin', jsonb_build_object('id', :'d1')), 'not found');
select test.throws('nor without the second step', format('select app.door(%L, ''aal1'', ''staff_read'', ''sign_docs'', ''{}'')', :'int'));

select pg_temp.send(:'int', :'d1') as sent \gset
select substr(:'sent'::jsonb -> 'mail' -> 0 -> 'vars' ->> 'path', 7) as token \gset
select test.eq('the email goes to the signer, with a link', (:'sent'::jsonb -> 'mail' -> 0 ->> 'to') || ' ' || length(:'token'), 'guest99@example.test 64');
select test.eq('the activity list has it, with who did it', (select count(*) from app.activity where url = '/staff/documents/' || :'d1' and summary like '%sent to be signed' and actor = :'int'), 1::bigint);
select test.eq('the site opens the page by the link', pg_temp.page(:'token') ->> 'status', 'open');
select test.eq('a wrong link shows nothing', pg_temp.page(repeat('0', 64)), null::jsonb);
set role anon;
select test.throws('a browser reads no table of it', 'select 1 from app.sign_doc_signer', 'permission denied');
select test.throws('and calls no function of it, not even with a link', format('select app.sign_page(%L)', :'token'), 'permission denied');
reset role;
set role service_role;
select test.eq('the site opens the page with its own role', app.sign_page(:'token', false) ->> 'status', 'open');
select test.throws('and reads no table of it', 'select 1 from app.sign_doc_signature', 'permission denied');
select test.throws('nor calls the door part past the door', format('select app.d_sign_doc(%L)', jsonb_build_object('id', :'d1')), 'permission denied');
reset role;

-- signed, with what we asked for afterwards as a To do of the desk
select substr(pg_temp.send(:'sal', :'d3') -> 'mail' -> 0 -> 'vars' ->> 'path', 7) as t3 \gset
select app.sign_sign(:'t3', jsonb_build_object('method', 'typed', 'signed_name', 'Sid Signer', 'consent', true, 'consent_text', 'I agree to sign electronically.', 'file_sha256', repeat('b', 64), 'values', '{}'::jsonb)) is not null;
select test.eq('it is signed, at the time of the database', (select status || ' ' || (signed_at > now() - interval '1 minute') from app.sign_doc where id = :'d3'), 'signed true');
select test.eq('the desk has its To do', (select role || '|' || url from app.todo where source like 'sign_doc:%' and title like '%Open the calendar' and done_at is null), 'sales|/staff/documents/' || :'d3');
select test.throws('a signed one cannot be withdrawn', format('select pg_temp.door(%L, ''staff_do'', ''sign_doc_act'', %L)', :'adm', jsonb_build_object('id', :'d3', 'what', 'withdraw', 'note', 'Wrong')), 'signed');
select app.sign_doc_todo(:'d2', 'Look at this one', 'finance'); select app.sign_doc_todo(:'d2', 'Look at this one', 'finance');
select test.eq('the same To do is not made twice', (select count(*) from app.todo where title = 'Look at this one'), 1::bigint);
select app.sign_doc_todo(:'d4', 'An Admin document', 'admin');
select test.eq('the To do of an Admin''s own document stays with the Admin', (select role from app.todo where title = 'An Admin document'), 'admin');

-- the emails: a bounced address is told to staff, no notice carries the link, and the outbox forgets it once it is sent
select test.eq('an email to sign is queued', app.sign_tell('document_to_sign', 'guest99@example.test', '{"first_name": "Gina", "document_number": "DOC-1", "sign_url": "https://x.example.test/sign/secret"}', 'sd99-1'), true);
select id as mail from app.notification_outbox where dedupe_key = 'sd99-1' \gset
select test.eq('the seller''s account shows no notice of it', (select count(*) from app.notification_type where code like 'document\_%' and notice_title is not null), 0::bigint);
update app.notification_outbox set html = 'https://x.example.test/sign/secret', body_text = 'https://x.example.test/sign/secret' where id = :'mail';
select app.outbox_result(jsonb_build_array(jsonb_build_object('id', :'mail', 'status', 'retry', 'error', 'busy')));
select test.eq('a try that failed keeps the link', (select html like '%secret' and vars::text like '%secret%' from app.notification_outbox where id = :'mail'), true);
select app.outbox_result(jsonb_build_array(jsonb_build_object('id', :'mail', 'status', 'sent')));
select test.eq('a sent one keeps no link', (select status || (concat(vars, html, body_text) like '%secret%') from app.notification_outbox where id = :'mail'), 'sentfalse');
insert into app.email_suppression (address, reason) values ('bounce99@example.test', 'bounce');
select test.eq('an address that bounced gets nothing, and the answer says so', app.sign_tell('document_to_sign', 'bounce99@example.test', '{"first_name": "Bo"}', 'sd99-2'), false);
select test.throws('the entry sends these five emails only', $$select app.sign_tell('offer_ready', 'bounce99@example.test', '{}', 'sd99-3')$$, 'Unknown email');
select app.sign_tell('staff_document_signed', (select email from app.staff where id = :'sal'), jsonb_build_object('first_name', 'Sal', 'document_number', 'DOC-3', 'document_title', 'Site form', 'sign_url', 'https://x.example.test/staff/documents/' || :'d3'), 'sd99-4');
select test.eq('the person who made it has an alert that opens the document', (select title || ' ' || url from app.alert where staff_id = :'sal' and code = 'staff_document_signed'), 'Signed: DOC-3, Site form /staff/documents/' || :'d3');

-- the daily limit, and accounts that are merged or deleted
update app.setting set value = '1' where key = 'sign_daily_emails';
select pg_temp.send(:'fin', :'d2') is not null;
select test.throws('the daily limit of Settings holds', format('select pg_temp.send(%L, pg_temp.new(%L, ''other'', '''', ''more99@example.test''))', :'fin', :'fin'), 'limit');
update app.setting set value = '60' where key = 'sign_daily_emails';
insert into app.seller (email, name) values ('guest99b@example.test', 'Gina Signseller') returning id as g2 \gset
select pg_temp.new(:'int', 'seller', :'g2', 'guest99b@example.test') as d5 \gset
select pg_temp.door(:'adm', 'admin_do', 'seller_merge', jsonb_build_object('keep_id', :'gid', 'merge_id', :'g2', 'reason', 'The same person asked'));
select test.eq('two accounts of one person: the document follows', (select party_id::text from app.sign_doc_signer where doc_id = :'d5'), :'gid');
select app.seller_delete(:'gid'); select app.seller_delete(:'oid');
select test.eq('a deleted account: the unsigned ones are withdrawn, the signed one stays', (select string_agg(status, ',' order by status) from app.sign_doc where id in (:'d1', :'d3', :'d5')), 'signed,withdrawn,withdrawn');
select test.eq('and its link opens nothing', pg_temp.page(:'token'), null::jsonb);
select test.eq('the chain of signatures is whole', app.sign_docs_chain_check(), null::bigint);
select test.eq('the activity list of every desk does not say who signed', (select count(*) filter (where summary ~ '^DOC-[0-9]+: signed$') > 0 and count(*) filter (where summary ~ 'DOC-[0-9]+: (signed|opened) by') = 0 from app.activity), true);

-- gaps closed: an email that was stopped, or failed a day ago, keeps no link either; one that just failed can still be sent again
insert into app.notification_outbox (to_address, subject, html, body_text, category, code, vars) values ('stop-gap@example.test', 'Sign', '/sign/secret', '/sign/secret', 'transactional', 'document_to_sign', '{"sign_url": "https://x.example.test/sign/secret"}'), ('fail-gap@example.test', 'Sign', '/sign/secret', '/sign/secret', 'transactional', 'document_to_sign', '{"sign_url": "https://x.example.test/sign/secret"}'), ('old-gap@example.test', 'Sign', '/sign/secret', '/sign/secret', 'transactional', 'document_to_sign', '{"sign_url": "https://x.example.test/sign/secret"}');
update app.notification_outbox set status = 'suppressed' where to_address = 'stop-gap@example.test';
update app.notification_outbox set status = 'failed', last_error = 'timeout' where to_address in ('fail-gap@example.test', 'old-gap@example.test');
update app.notification_outbox set created_at = now() - interval '25 hours' where to_address = 'old-gap@example.test';
select app.sign_notices_take(1) is not null;
create function pg_temp.links() returns text language sql as $$ select string_agg(split_part(to_address, '@', 1) || ' ' || (to_jsonb(o)::text like '%secret%'), ', ' order by to_address) from app.notification_outbox o where to_address like '%-gap@example.test' $$;
select test.eq('only the email that may go out again keeps its link', pg_temp.links(), 'fail-gap true, old-gap false, stop-gap false');
update app.notification_outbox set status = 'queued' where to_address = 'fail-gap@example.test'; update app.notification_outbox set status = 'sent' where to_address = 'fail-gap@example.test';
select test.eq('and loses it when it is sent', pg_temp.links(), 'fail-gap false, old-gap false, stop-gap false');

-- a deleted account: what waited for the same address under a typed name goes too, but only when the address is proved
insert into app.seller (email, name) values ('gone1@example.test', 'Gia Gone') returning id as g_1 \gset
insert into app.seller (email, name) values ('gone2@example.test', 'Gia Gone') returning id as g_2 \gset
update app.seller set email_verified_at = now() where id = :'g_1'; update app.seller set email_verified_at = null where id = :'g_2';
select pg_temp.new(:'fin', 'other', '', 'gone1@example.test') as w1, pg_temp.new(:'fin', 'other', '', 'gone2@example.test') as w2 \gset
select app.seller_delete(:'g_1'); select app.seller_delete(:'g_2');
select test.eq('the proved address: withdrawn and cleared; the one nobody proved: untouched', (select string_agg(d.status || ' ' || s.email, ', ' order by d.id = :'w2') from app.sign_doc d join app.sign_doc_signer s on s.doc_id = d.id where d.id in (:'w1', :'w2')), 'withdrawn deleted@example.test, draft gone2@example.test');

-- the activity list: a link for the desk of the document, an Admin and an owner; only the words for the others
create function pg_temp.act(p_staff uuid, p_doc uuid) returns text language sql as $$ select string_agg(distinct coalesce(x ->> 'url', 'no link'), ',') from jsonb_array_elements(pg_temp.door(p_staff, 'staff_read', 'activity_list', '{}')) x where x ->> 'summary' like (select number from app.sign_doc where id = p_doc) || ':%' $$;
select test.eq('the desk and an Admin have the link, another desk does not', concat_ws('|', pg_temp.act(:'fin', :'w2') = '/staff/documents/' || :'w2', pg_temp.act(:'adm', :'w2') = '/staff/documents/' || :'w2', pg_temp.act(:'int', :'w2')), 't|t|no link');
update app.staff set owner = true where id = :'int';
select test.eq('an owner has it, whatever their role', pg_temp.act(:'int', :'w2'), '/staff/documents/' || :'w2');
