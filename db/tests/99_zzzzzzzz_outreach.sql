-- 0177: outreach to shops and companies (platform REQ-150). Every time below is fixed: Tuesday January 5 2027 and the days after it.
select test.suite('outreach');
select test.mk_staff('or_sam', 'sales'); select test.mk_staff('or_ivy', 'intake'); select test.mk_staff('or_root', 'admin');
update app.staff set name = 'Robin Sample' where id = test.id('staff:or_sam');
-- the setting as it was comes back at the end
create temp table or_was as select key, value from app.setting where key like 'outreach%' or key in ('company_address', 'marketing_per_day');
create function pg_temp.set(p_key text, p_value jsonb) returns void language sql as $$ update app.setting set value = p_value where key = p_key $$;
create function pg_temp.by(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:or_' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.q(p_who text, p_call text, p_name text, p jsonb default '{}') returns text language sql as $$ select format('select app.door(%L, ''aal2'', %L, %L, %L)', test.id('staff:or_' || p_who), p_call, p_name, p) $$;
create function pg_temp.co(p_tag text, p_kind text default 'bulk', p_more jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('kind', p_kind, 'company', initcap(p_tag) || ' Example', 'place', 'Toronto', 'website', 'https://' || p_tag || '-or.example', 'email', 'info@' || p_tag || '-or.example', 'found_url', 'https://www.' || p_tag || '-or.example/contact', 'found_on', '2026-12-30', 'fits', 'They have many phones for their staff.', 'no_refusal', true) || p_more $$;
create function pg_temp.add(p_tag text, p_kind text default 'bulk') returns uuid language sql as $$ select (pg_temp.by('sam', 'staff_do', 'outreach_save', pg_temp.co(p_tag, p_kind)) ->> 'id')::uuid $$;
create function pg_temp.p(p_tag text) returns app.outreach_prospect language sql as $$ select o from app.outreach_prospect o where email = 'info@' || p_tag || '-or.example' $$;
create function pg_temp.mails(p_tag text, p_status text default 'queued') returns bigint language sql as $$ select count(*) from app.notification_outbox where to_address = 'info@' || p_tag || '-or.example' and code like 'outreach%' and status = p_status $$;
-- the mail sender reports
create function pg_temp.went(p_tag text, p_at timestamptz, p_status text default 'sent') returns void language sql as $$ update app.notification_outbox set status = p_status, sent_at = case when p_status = 'sent' then p_at end, claimed_at = null where to_address = 'info@' || p_tag || '-or.example' and code like 'outreach%' and status = 'queued' $$;
create function pg_temp.approved(variadic p_tags text[]) returns void language plpgsql as $$
declare t text; v uuid; begin
  v := (pg_temp.by('sam', 'staff_do', 'outreach_ask', jsonb_build_object('ids', (select jsonb_agg((pg_temp.p(x)).id) from unnest(p_tags) x))) ->> 'id')::uuid;
  perform pg_temp.by('root', 'admin_do', 'outreach_decide', jsonb_build_object('id', v, 'approve', true));
  foreach t in array p_tags loop update app.outreach_message set due_at = '2027-01-05 14:00+00' where prospect_id = (pg_temp.p(t)).id and step = 1; end loop; end $$;
\set tue '''2027-01-05 15:00+00'''

-- as shipped
select test.eq('the main switch is off as shipped', app.setting_bool('outreach_enabled', true), false);
select test.throws('Intake has no part in it', pg_temp.q('ivy', 'staff_read', 'outreach_board'), 'Sales and administrators');

-- 1. who may be on the list
select test.lives('Sales adds a company with its published address', pg_temp.q('sam', 'staff_do', 'outreach_save', pg_temp.co('acorn')));
select test.ok('the source and the day are kept, and the history says so', (select basis = 'published' and found_url like '%/contact' and found_on = '2026-12-30' and added_by = test.id('staff:or_sam') from pg_temp.p('acorn')) and exists (select 1 from app.outreach_event where prospect_id = (pg_temp.p('acorn')).id and what like '%2026-12-30%'));
select test.throws('no free mail', pg_temp.q('sam', 'staff_do', 'outreach_save', pg_temp.co('birch', 'bulk', '{"email":"birch.shop@gmail.com"}')), 'free or home address');
select test.throws('no home internet address', pg_temp.q('sam', 'staff_do', 'outreach_save', pg_temp.co('birch', 'bulk', '{"email":"birch@rogers.com"}')), 'free or home address');
select test.throws('no address of one person', pg_temp.q('sam', 'staff_do', 'outreach_save', pg_temp.co('birch', 'bulk', '{"email":"lee.sample@birch-or.example"}')), 'one person');
select test.ok('head.office is the company', not app.outreach_one_person('head.office@birch-or.example') and not app.outreach_one_person('sales@birch-or.example'));
select test.throws('not without the page it was on', pg_temp.q('sam', 'staff_do', 'outreach_save', pg_temp.co('birch') - 'found_url'), 'web page where you found');
select test.throws('not from a page of somebody else', pg_temp.q('sam', 'staff_do', 'outreach_save', pg_temp.co('birch', 'bulk', '{"found_url":"https://directory.example/birch"}')), 'published itself');
select test.throws('not without the day', pg_temp.q('sam', 'staff_do', 'outreach_save', pg_temp.co('birch') - 'found_on'), 'the day you found');
select test.throws('not when the page may refuse sales mail', pg_temp.q('sam', 'staff_do', 'outreach_save', pg_temp.co('birch') - 'no_refusal'), 'no sales email');
select test.throws('not without why it fits their work', pg_temp.q('sam', 'staff_do', 'outreach_save', pg_temp.co('birch') - 'fits'), 'fits the work');
select test.throws('a page on a social network is no website of their own', pg_temp.q('sam', 'staff_do', 'outreach_save', pg_temp.co('birch', 'bulk', '{"website":"https://www.facebook.com/birch"}')), 'own website');
select test.lives('a personal address with their consent noted', pg_temp.q('sam', 'staff_do', 'outreach_save', '{"kind":"partner","company":"Cedar Example","place":"Ottawa","email":"lee.cedar-or@gmail.com","fits":"They repair and buy phones.","consent_note":"Lee said yes on the phone","consent_on":"2026-12-29"}'));
select test.throws('consent needs its day', pg_temp.q('sam', 'staff_do', 'outreach_save', '{"kind":"partner","company":"Cedar Two","place":"Ottawa","email":"kim.cedar-or@gmail.com","fits":"They repair and buy phones.","consent_note":"Said yes on the phone"}'), 'which day');
select test.throws('the table itself refuses a published address with no source', $$insert into app.outreach_prospect (kind, company, place, email, basis, fits) values ('bulk', 'No Source', 'Toronto', 'info@nosource-or.example', 'published', 'many phones')$$, 'outreach_prospect_source');
-- duplicates
select test.throws('the same address twice', pg_temp.q('sam', 'staff_do', 'outreach_save', pg_temp.co('acorn')), 'on the list already');
select test.throws('another address of the same company', pg_temp.q('sam', 'staff_do', 'outreach_save', pg_temp.co('acorn', 'bulk', '{"email":"sales@acorn-or.example"}')), 'on the list already');
insert into app.lead (name, email, kind, form) values ('Dana Example', 'dana@dogwood-or.example', 'bulk', 'bulk');
select test.throws('a company that wrote to us', pg_temp.q('sam', 'staff_do', 'outreach_save', pg_temp.co('dogwood')), 'wrote to us already');
insert into app.seller (email, name) values ('info@elm-or.example', 'Elm Example');
select test.throws('a seller', pg_temp.q('sam', 'staff_do', 'outreach_save', pg_temp.co('elm')), 'sell to us already');
select app.unsubscribe_email('info@fir-or.example');
select test.throws('somebody who unsubscribed', pg_temp.q('sam', 'staff_do', 'outreach_save', pg_temp.co('fir')), 'asked for no email');
-- a pasted list
select test.eq('a list is looked at first', pg_temp.by('sam', 'staff_do', 'outreach_import_look', jsonb_build_object('rows', jsonb_build_array(pg_temp.co('ginkgo'), pg_temp.co('hazel', 'partner'), pg_temp.co('ginkgo', 'bulk', '{"email":"office@ginkgo-or.example"}'), pg_temp.co('acorn'), pg_temp.co('ivy', 'bulk', '{"email":"ivy@yahoo.ca"}')))) - 'ok', '{"good":2,"bad":3}'::jsonb);
select test.eq('nothing is added yet', (pg_temp.p('ginkgo')).id, null::uuid);
select test.eq('each line says why', (select string_agg(coalesce(left(x ->> 'why', 26), 'good'), '|' order by (x ->> 'line')::integer) from jsonb_array_elements(pg_temp.by('sam', 'staff_read', 'outreach_board', '{"view":"add"}') -> 'import') x), 'good|good|This company is in your li|This company is on the lis|That is a free or home add');
select test.eq('then the good ones are added', pg_temp.by('sam', 'staff_do', 'outreach_import_add') ->> 'added', '2');
select test.throws('once', pg_temp.q('sam', 'staff_do', 'outreach_import_add'), 'no list to add');

-- 2. the words
select test.ok('the words as shipped pass their own rules', (select bool_and(app.outreach_words_error(kind, subject || E'\n' || body) is null) and count(*) = 6 from app.outreach_words));
select test.throws('a shop never reads what we pay', pg_temp.q('root', 'admin_do', 'outreach_words_save', '{"kind":"partner","step":1,"subject":"Hello {company}","body":"We have the best price for every phone in town."}'), 'never reads what we pay');
select test.throws('nor an amount', pg_temp.q('root', 'admin_do', 'outreach_words_save', '{"kind":"partner","step":1,"subject":"Hello {company}","body":"An iPhone costs us $300 on a normal day."}'), 'never reads what we pay');
select test.throws('a company never reads of the shops', pg_temp.q('root', 'admin_do', 'outreach_words_save', '{"kind":"bulk","step":1,"subject":"Hello {company}","body":"We work with a network of wholesale partners here."}'), 'never reads about the shops');
select test.throws('no link in the words', pg_temp.q('root', 'admin_do', 'outreach_words_save', '{"kind":"bulk","step":1,"subject":"Hello {company}","body":"Read more on www.somewhere.example today please."}'), 'Leave links out');
select test.throws('only our three names between brackets', pg_temp.q('root', 'admin_do', 'outreach_words_save', '{"kind":"bulk","step":1,"subject":"Hello {company}","body":"Hello {first_name}, do you have old phones at the office?"}'), 'Use only');
select test.throws('Sales does not change the words', pg_temp.q('sam', 'admin_do', 'outreach_words_save', '{"kind":"bulk","step":1}'), 'administrators');

-- 3. approval
select pg_temp.set('company_address', '"1 Example St, Toronto"'), pg_temp.set('outreach_enabled', 'true'), pg_temp.set('outreach_batch_max', '3');
select test.throws('shops and companies are two batches', pg_temp.q('sam', 'staff_do', 'outreach_ask', jsonb_build_object('ids', jsonb_build_array((pg_temp.p('ginkgo')).id, (pg_temp.p('hazel')).id))), 'not both');
select pg_temp.add('juniper'), pg_temp.add('kauri'), pg_temp.add('larch');
select test.throws('a batch has its most', pg_temp.q('sam', 'staff_do', 'outreach_ask', jsonb_build_object('ids', jsonb_build_array((pg_temp.p('ginkgo')).id, (pg_temp.p('juniper')).id, (pg_temp.p('kauri')).id, (pg_temp.p('larch')).id))), '3 companies at most');
select pg_temp.by('sam', 'staff_do', 'outreach_ask', jsonb_build_object('ids', jsonb_build_array((pg_temp.p('ginkgo')).id, (pg_temp.p('juniper')).id))) ->> 'id' as b1 \gset
select test.eq('nothing leaves before an Admin approves', app.outreach_tick(:tue), 0);
select test.ok('the Admin has one To do', exists (select 1 from app.todo where source = 'outreach_batch:' || :'b1' and role = 'admin' and done_at is null and url = '/staff/outreach?view=approve'));
select test.ok('and reads the exact text for each company', (select (x ->> 'email') = 'info@ginkgo-or.example' and x #>> '{messages,0,subject}' = 'Used phones and laptops at Ginkgo Example' and x #>> '{messages,0,body}' like 'I am Robin from BuyBack Program.%' and jsonb_array_length(x -> 'messages') = 3
  from jsonb_array_elements(pg_temp.by('root', 'staff_read', 'outreach_board', '{"view":"approve"}') #> '{batches,0,people}') x order by x ->> 'company' limit 1));
select test.throws('Sales cannot approve', pg_temp.q('sam', 'admin_do', 'outreach_decide', jsonb_build_object('id', :'b1', 'approve', true)), 'administrators');
select test.throws('a company that waits is not changed', pg_temp.q('sam', 'staff_do', 'outreach_save', pg_temp.co('ginkgo') || jsonb_build_object('id', (pg_temp.p('ginkgo')).id)), 'cannot be changed');
select pg_temp.by('root', 'admin_do', 'outreach_leave_out', jsonb_build_object('id', (pg_temp.p('juniper')).id));
select test.eq('an Admin takes one out', (pg_temp.p('juniper')).status, 'ready');
select test.throws('sent back only with a reason', pg_temp.q('root', 'admin_do', 'outreach_decide', jsonb_build_object('id', :'b1', 'approve', false)), 'Write why');
-- the words change after the ask: what was read is what goes
select pg_temp.by('root', 'admin_do', 'outreach_words_save', '{"kind":"bulk","step":1,"subject":"Another subject here","body":"Another text for the same message, written later."}');
select pg_temp.by('root', 'admin_do', 'outreach_decide', jsonb_build_object('id', :'b1', 'approve', true));
select test.ok('approved once, and the To do is done', (select status from app.outreach_batch where id = :'b1') = 'approved' and not exists (select 1 from app.todo where source = 'outreach_batch:' || :'b1' and done_at is null));
select test.throws('not twice', pg_temp.q('root', 'admin_do', 'outreach_decide', jsonb_build_object('id', :'b1', 'approve', true)), 'decided already');
update app.outreach_message set due_at = '2027-01-05 14:00+00' where batch_id = :'b1' and step = 1;

-- 4. the gates: switch, address, weekday, hours
select pg_temp.set('outreach_enabled', 'false');
select test.eq('the switch is off: nothing', app.outreach_tick(:tue), 0);
select test.eq('and the screen says why', pg_temp.by('sam', 'staff_read', 'outreach_board') #>> '{state,block}', 'off');
select pg_temp.set('outreach_enabled', 'true'), pg_temp.set('company_address', '" "');
select test.eq('no mailing address: nothing', app.outreach_tick(:tue), 0);
select test.eq('and the screen says why', pg_temp.by('sam', 'staff_read', 'outreach_board') #>> '{state,block}', 'address');
select pg_temp.set('company_address', '"1 Example St, Toronto"');
select test.eq('not on a Saturday', app.outreach_tick('2027-01-09 15:00+00'), 0);
select test.eq('not at 8 in the morning', app.outreach_tick('2027-01-05 13:59+00'), 0);
select test.eq('not at 5 in the afternoon', app.outreach_tick('2027-01-05 22:00+00'), 0);
select test.eq('on a Tuesday at 10 it goes', app.outreach_tick(:tue), 1);
select test.ok('as marketing email with the approved text, an unsubscribe and our address', (select category = 'marketing' and unsubscribe_url is not null and vars ->> 'subject' = 'Used phones and laptops at Ginkgo Example' and vars ->> 'company_address' = '1 Example St, Toronto' and vars ->> 'contact_reason' like '%ginkgo-or.example'
  from app.notification_outbox where to_address = 'info@ginkgo-or.example' and code = 'outreach_bulk'));
-- an email still in the outbox when the switch goes off does not leave, and goes later
select pg_temp.set('outreach_enabled', 'false'); select app.outreach_tick(:tue);
select test.ok('switched off: the waiting email is taken back', pg_temp.mails('ginkgo') = 0 and (select status from app.outreach_message where batch_id = :'b1' and step = 1) = 'planned');
select pg_temp.set('outreach_enabled', 'true');
select test.eq('switched on: it goes again', app.outreach_tick(:tue), 1);
select pg_temp.went('ginkgo', :tue);
-- three at most, each some days after the one before
select test.eq('not again on the next day', app.outreach_tick('2027-01-06 15:00+00'), 0);
select test.eq('the follow-up waits for the weekday', app.outreach_tick('2027-01-10 16:00+00'), 0);
select test.eq('and goes after five days', app.outreach_tick('2027-01-11 15:00+00'), 1); select pg_temp.went('ginkgo', '2027-01-11 15:00+00');
select test.eq('then the last one', app.outreach_tick('2027-01-18 15:00+00'), 1); select pg_temp.went('ginkgo', '2027-01-18 15:00+00');
select test.eq('and never a fourth', app.outreach_tick('2027-02-18 15:00+00') + app.outreach_tick('2027-03-18 15:00+00'), 0);
select test.ok('it ends without an answer', (select status = 'done' and sent = 3 from pg_temp.p('ginkgo')));
select test.throws('and is not asked for again', pg_temp.q('sam', 'staff_do', 'outreach_ask', jsonb_build_object('id', (pg_temp.p('ginkgo')).id)), 'at least one company');
-- the daily limit
select pg_temp.set('outreach_per_day', '2');
select pg_temp.approved('juniper', 'kauri', 'larch');
select test.eq('two a day', app.outreach_tick('2027-01-12 15:00+00') + app.outreach_tick('2027-01-12 16:00+00'), 2);
select pg_temp.went(t, '2027-01-12 15:00+00') from unnest(array['juniper', 'kauri', 'larch']) t;
select test.eq('the third on the next day', app.outreach_tick('2027-01-13 15:00+00'), 1);
select pg_temp.went(t, '2027-01-13 15:00+00') from unnest(array['juniper', 'kauri', 'larch']) t;
select pg_temp.set('outreach_per_day', '50'), pg_temp.set('outreach_batch_max', '50');

-- 5. it ends at once
select app.unsubscribe_email('info@juniper-or.example');
select test.ok('an unsubscribe', (select status = 'unsubscribed' from pg_temp.p('juniper')) and not exists (select 1 from app.outreach_message where prospect_id = (pg_temp.p('juniper')).id and status in ('waiting', 'planned', 'queued')));
select app.email_suppress('info@kauri-or.example', 'bounce');
select test.eq('a bounce', (pg_temp.p('kauri')).status, 'bounced');
select app.inbound_email_take('{"from":"lee@larch-or.example","name":"Lee Example","subject":"Re: phones","text":"Yes, we have about forty phones. Call me.","message_id":"<or1@x.example>"}');
select test.ok('an answer, even from a colleague, makes the lead and joins it', (select status = 'lead' and lead_id = (select id from app.lead where email = 'lee@larch-or.example') from pg_temp.p('larch')));
select test.ok('the lead says where it came from', exists (select 1 from app.lead_note n join app.lead l on l.id = n.lead_id where l.email = 'lee@larch-or.example' and n.body = 'From our outreach: Larch Example, Toronto, a company with many devices. We wrote to them once.'));
select pg_temp.add('maple'), pg_temp.add('nutmeg'), pg_temp.add('oak'), pg_temp.add('pine'), pg_temp.add('quince'), pg_temp.add('rowan'), pg_temp.add('spruce');
select pg_temp.approved('maple', 'nutmeg', 'oak', 'pine', 'quince', 'rowan');
select app.outreach_tick('2027-01-14 15:00+00');
select app.lead_capture('{"kind":"bulk","form":"bulk","name":"Max Example","company":"Maple Example","email":"max@maple-or.example","device_count":"26 to 50"}');
select test.ok('a filled form, and the email still in the outbox is stopped', (select status = 'lead' and lead_id is not null from pg_temp.p('maple')) and pg_temp.mails('maple') = 0 and pg_temp.mails('maple', 'suppressed') = 1);
select pg_temp.went(t, '2027-01-14 15:00+00') from unnest(array['nutmeg', 'oak', 'pine', 'rowan']) t;
select test.eq('an automatic answer ends nothing', app.inbound_email_take('{"from":"info@nutmeg-or.example","subject":"Out of office","text":"I am away.","auto":true,"message_id":"<or2@x.example>"}') ->> 'matched' || ' ' || (pg_temp.p('nutmeg')).status, 'set_aside writing');
select app.inbound_email_take('{"from":"info@oak-or.example","subject":"Re: phones","text":"Please remove us from your list.","message_id":"<or3@x.example>"}');
select test.ok('"remove us" unsubscribes: no lead and no email back', (pg_temp.p('oak')).status = 'unsubscribed' and not app.email_may_send('info@oak-or.example', 'marketing') and not exists (select 1 from app.lead where email = 'info@oak-or.example') and not exists (select 1 from app.notification_outbox where to_address = 'info@oak-or.example' and category = 'transactional'));
select test.eq('only a line that says nothing else unsubscribes', (select string_agg(app.outreach_reply_stop('info@oak-or.example', 'Re: phones', b)::text, ' ' order by n) from unnest(array['Stop by our office Tuesday at 2, we have 40 laptops for you.', 'Don''t email, call me about 40 laptops', 'Stop.', E'STOP\n\nSent from my phone', 'please stop emailing us, thank you', 'Don''t contact us again.', 'Take us off your mailing list please']) with ordinality x(b, n)), 'false false true true true true true');
select app.inbound_email_take('{"from":"info@pine-or.example","subject":"Our services","text":"Happy to talk. We also offer repairs.","why":"pitch","message_id":"<or4@x.example>"}');
select test.eq('an answer is never set aside as a sales pitch', (pg_temp.p('pine')).status, 'lead');
select pg_temp.went('quince', null, 'failed');
select test.eq('an email that cannot be delivered', (pg_temp.p('quince')).status, 'bounced');
select pg_temp.by('sam', 'staff_do', 'outreach_stop', jsonb_build_object('id', (pg_temp.p('rowan')).id, 'why', 'They called and said no'));
select test.ok('a person stops it, and it stays stopped', (pg_temp.p('rowan')).status = 'stopped'); select test.throws('we wrote to them already', pg_temp.q('sam', 'staff_do', 'outreach_again', jsonb_build_object('id', (pg_temp.p('rowan')).id)), 'wrote to this company already');
select pg_temp.by('sam', 'staff_do', 'outreach_stop', jsonb_build_object('id', (pg_temp.p('spruce')).id)), pg_temp.by('sam', 'staff_do', 'outreach_again', jsonb_build_object('id', (pg_temp.p('spruce')).id));
select test.eq('one never written to can come back', (pg_temp.p('spruce')).status, 'ready');
select test.eq('no second message to anybody who ended', app.outreach_tick('2027-01-21 15:00+00'), (select count(*)::integer from app.outreach_prospect where status = 'writing' and email like '%-or.example'));
-- a company that became a lead while its batch waits leaves the batch
select pg_temp.by('sam', 'staff_do', 'outreach_ask', jsonb_build_object('id', (pg_temp.p('spruce')).id)) ->> 'id' as b2 \gset
insert into app.lead (name, email, kind, form) values ('Sky Example', 'sky@spruce-or.example', 'bulk', 'bulk');
select test.ok('the batch is over and its To do is done', (select status from app.outreach_batch where id = :'b2') = 'refused' and not exists (select 1 from app.todo where source = 'outreach_batch:' || :'b2' and done_at is null));
-- a shop
select pg_temp.approved('hazel'); select app.outreach_tick('2027-01-22 15:00+00');
select test.ok('a shop gets the message for shops', (select vars ->> 'subject' = 'Working with Hazel Example' from app.notification_outbox where to_address = 'info@hazel-or.example' and code = 'outreach_partner'));
select app.lead_erase('info@hazel-or.example', null);
select test.eq('erased on request', (pg_temp.p('hazel')).id, null::uuid);
select test.ok('the history shows each step', (select count(*) >= 5 from jsonb_array_elements(pg_temp.by('sam', 'staff_read', 'outreach_get', jsonb_build_object('id', (pg_temp.p('ginkgo')).id)) -> 'history')));

delete from app.outreach_batch where true; delete from app.outreach_prospect where email like '%-or%';
update app.setting s set value = w.value from or_was w where w.key = s.key; drop table or_was;
