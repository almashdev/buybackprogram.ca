-- 0173: one inbox for Sales and Admin, mail set aside, slow pages, failed jobs.
select test.suite('inbox');
select test.mk_staff('ib_ada', 'sales'); select test.mk_staff('ib_ben', 'sales'); select test.mk_staff('ib_ivy', 'intake'); select test.mk_staff('ib_fin', 'finance'); select test.mk_staff('ib_root', 'admin');
create function pg_temp.rd(p_who text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:ib_' || p_who), 'aal2', 'staff_read', 'inbox', p) $$;
create function pg_temp.act(p_who text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:ib_' || p_who), 'aal2', 'staff_do', 'inbox', p) $$;
create function pg_temp.q(p_who text, p_call text, p_name text, p jsonb) returns text language sql as $$ select format('select app.door(%L, ''aal2'', %L, %L, %L)', test.id('staff:ib_' || p_who), p_call, p_name, p) $$;
create function pg_temp.mail(p_who text, p_id text, p_to text, p_body text) returns jsonb language sql as $$ select app.door(test.id('staff:ib_' || p_who), 'aal2', 'staff_do', 'inbox_email', jsonb_build_object('id', p_id, 'to', p_to, 'subject', 'Your question', 'body', p_body, 'html', '<p>x</p>', 'text', 'x')) $$;
-- of one conversation in the list: waits, or not there
create function pg_temp.row(p_who text, p_c text, p_tab text default 'all') returns jsonb language sql as $$ select r from jsonb_array_elements(pg_temp.rd(p_who, jsonb_build_object('what', 'list', 'tab', p_tab)) -> 'rows') r where r ->> 'c' = p_c $$;
create function pg_temp.th(p_who text, p_c text) returns jsonb language sql as $$ select pg_temp.rd(p_who, jsonb_build_object('what', 'thread', 'c', p_c)) $$;
create function pg_temp.lead(p_tag text, p_kind text, p_email text, p_phone text default null, p_owner text default null) returns uuid language plpgsql as $$
begin
  insert into app.lead (id, name, email, phone, message, source, brand_id, kind, form, owner_id, first_reply_due_at) values (test.id('ib:' || p_tag), initcap(p_tag) || ' Example', p_email, p_phone, 'I have a question about ' || p_tag, 'website', 'buyback', p_kind, p_kind, case when p_owner is not null then test.id('staff:ib_' || p_owner) end, now() + interval '2 hours');
  return test.id('ib:' || p_tag);
end $$;
update app.lead set status = 'contacted' where status = 'new'; update app.chat set status = 'closed', closed_at = now() where status <> 'closed';   -- what the other files left
delete from app.sale_message where true; delete from app.inbound_email where true;

-- who gets in
select test.throws('Intake does not read the inbox', pg_temp.q('ivy', 'staff_read', 'inbox', '{"what":"list"}'), 'This is for Sales and administrators.');
select test.throws('Finance does not write in the inbox', pg_temp.q('fin', 'staff_do', 'inbox', '{"do":"take","c":"chat:x"}'), 'This is for Sales and administrators.');
select test.throws('Finance does not email from the inbox', pg_temp.q('fin', 'staff_do', 'inbox_email', '{"id":"x"}'), 'This is for Sales and administrators.');

-- a chat: a person is asked for, it waits; the answer ends it and its To do; "thanks" waits for nobody
select app.chat_send('{"body":"My screen is broken, what is it worth?","visitor":"ib-visitor-1"}') ->> 'token' as tok \gset
select id as chat from app.chat where token = :'tok' \gset
select test.ok('a chat the assistant answers does not wait', (pg_temp.row('ada', 'chat:' || :'chat') ->> 'waits')::boolean is false);
select app.chat_handoff(:'tok', null);
select test.ok('a chat that asks for a person waits', (pg_temp.row('ada', 'chat:' || :'chat', 'waiting') ->> 'waits')::boolean);
select test.eq('the list shows what the visitor wrote, not the hand over', pg_temp.row('ada', 'chat:' || :'chat') ->> 'words', 'My screen is broken, what is it worth?');
select app.inbox_wait_fill();
select test.ok('the number in the menu counts it, for Sales and not for Intake', (app.door(test.id('staff:ib_ada'), 'aal2', 'staff_read', 'today') ->> 'inbox')::int = 1 and (app.door(test.id('staff:ib_ivy'), 'aal2', 'staff_read', 'today') ->> 'inbox')::int = 0);
select test.eq('the thread has the words and one way to answer', (select string_agg(w ->> 'channel', ',') from jsonb_array_elements(pg_temp.th('ada', 'chat:' || :'chat') -> 'ways') w), 'chat');
select pg_temp.act('ada', jsonb_build_object('do', 'reply', 'c', 'chat:' || :'chat', 'channel', 'chat', 'id', :'chat', 'body', 'It is worth a look. Bring it in.'));
select test.ok('an answer ends the wait and the To do, and the chat is theirs', (select status = 'open' and waiting_since is null and owner_id = test.id('staff:ib_ada') from app.chat where id = :'chat')
  and not (pg_temp.row('ada', 'chat:' || :'chat') ->> 'waits')::boolean and not exists (select 1 from app.todo where source = 'sale_chat:' || :'chat' and done_at is null) and not exists (select 1 from app.inbox_wait where key = 'chat:' || :'chat'));
update app.chat_message set at = at - interval '5 minutes' where chat_id = :'chat'; 
select app.chat_send(jsonb_build_object('body', 'Thank you!', 'token', :'tok'));
select test.ok('"Thank you!" waits for nobody', not (pg_temp.row('ada', 'chat:' || :'chat') ->> 'waits')::boolean);
select app.chat_send(jsonb_build_object('body', 'Are you open today?', 'token', :'tok'));
select test.ok('a new question in a chat somebody took waits', (pg_temp.row('ben', 'chat:' || :'chat') ->> 'waits')::boolean);
select pg_temp.act('ben', jsonb_build_object('do', 'take', 'c', 'chat:' || :'chat'));
select test.ok('a colleague can take it over', (select owner_id = test.id('staff:ib_ben') from app.chat where id = :'chat') and (pg_temp.th('ben', 'chat:' || :'chat') ->> 'mine')::boolean);
select pg_temp.act('ben', jsonb_build_object('do', 'done', 'c', 'chat:' || :'chat'));
select test.ok('No answer needed: it waits no longer, also not for an agent', not (pg_temp.row('ben', 'chat:' || :'chat') ->> 'waits')::boolean and not exists (select 1 from app._agent_inbox() where ref like :'chat' || '%'));
select pg_temp.act('ben', jsonb_build_object('do', 'undone', 'c', 'chat:' || :'chat'));
select test.ok('undone: it waits for a person again', (select status = 'waiting' and waiting_since is not null from app.chat where id = :'chat') and (pg_temp.row('ben', 'chat:' || :'chat') ->> 'waits')::boolean);
select pg_temp.act('ben', jsonb_build_object('do', 'done', 'c', 'chat:' || :'chat'));
select pg_temp.act('ben', jsonb_build_object('do', 'release', 'c', 'chat:' || :'chat'));
select test.ok('given back: nobody has it', (select owner_id is null from app.chat where id = :'chat'));
select app.chat_close_one(:'chat');
select test.throws('a closed chat with no address cannot be answered', pg_temp.q('ben', 'staff_do', 'inbox', jsonb_build_object('do', 'reply', 'c', 'chat:' || :'chat', 'channel', 'chat', 'id', :'chat', 'body', 'Hello?')), 'the visitor left no email address');
-- No answer needed leaves a message that came in while they read
select app.chat_send('{"body":"Hello, is a person there?","visitor":"ib-visitor-2"}') ->> 'token' as tok2 \gset
select id as chat2 from app.chat where token = :'tok2' \gset
select app.chat_handoff(:'tok2', null);
select pg_temp.act('ada', jsonb_build_object('do', 'done', 'c', 'chat:' || :'chat2', 'at', now() - interval '1 minute'));
select test.ok('a message after the last one they saw still waits', (select status from app.chat where id = :'chat2') = 'waiting' and (pg_temp.row('ada', 'chat:' || :'chat2') ->> 'waits')::boolean);
-- the same chat leaves an address: the lead it makes is the same conversation
select app.chat_send(jsonb_build_object('body', 'write to ib-chat@people.example', 'token', :'tok2'));
select lead_id as clead from app.chat where id = :'chat2' \gset
select test.ok('a chat and the lead it made are one conversation, for every colleague of Sales', pg_temp.row('ben', 'lead:' || :'clead') is not null and pg_temp.row('ben', 'chat:' || :'chat2') is null and pg_temp.th('ben', 'chat:' || :'chat2') ->> 'c' = 'lead:' || :'clead');
select test.eq('its words are not shown twice', (select count(*) from jsonb_array_elements(pg_temp.th('ada', 'chat:' || :'chat2') -> 'lines') l where l ->> 'body' like '%is a person there%'), 1::bigint);
select pg_temp.act('ada', jsonb_build_object('do', 'reply', 'c', 'chat:' || :'chat2', 'channel', 'chat', 'id', :'chat2', 'body', 'Yes, I am here.'));
select test.ok('the answer in the chat answers the lead too', (select status = 'contacted' and first_reply_at is not null and owner_id = test.id('staff:ib_ada') from app.lead where id = :'clead') and not (pg_temp.row('ada', 'lead:' || :'clead') ->> 'waits')::boolean);

select test.ok('an open chat can be closed from the conversation, and their visit is one press away', (select t -> 'chats' = jsonb_build_array(:'chat2') and t #>> '{card,records,0,label}' = 'See what they looked at' and t #>> '{card,records,0,url}' = '/staff/visitors?vid=ib-visitor-2' from pg_temp.th('ada', 'chat:' || :'chat2') t));
select app.door(test.id('staff:ib_ada'), 'aal2', 'staff_do', 'chat_close', jsonb_build_object('id', :'chat2'));
select test.ok('closed: the transcript goes out once, and there is nothing left to close', pg_temp.th('ada', 'chat:' || :'chat2') -> 'chats' = '[]' and (select count(*) from app.notification_outbox where code = 'chat_transcript' and to_address = 'ib-chat@people.example') = 1);

-- forms
select pg_temp.lead('form', 'contact', 'ib-form@people.example'), pg_temp.lead('call', 'sell', 'ib-call@people.example', '+1 555 010 4477'), pg_temp.lead('held', 'sell', 'ib-held@people.example', null, 'ada'), pg_temp.lead('half', 'unfinished', 'ib-half@people.example');
select test.ok('a new form waits; a half-filled one is no message', (pg_temp.row('ada', 'lead:' || test.id('ib:form')) ->> 'waits')::boolean and pg_temp.row('root', 'lead:' || test.id('ib:half')) is null);
select test.ok('the lead of a colleague is not shown to Sales, and is to Admin', pg_temp.row('ben', 'lead:' || test.id('ib:held')) is null and pg_temp.row('ada', 'lead:' || test.id('ib:held')) is not null and pg_temp.row('root', 'lead:' || test.id('ib:held')) is not null);
select test.throws('nor opened by its key', pg_temp.q('ben', 'staff_read', 'inbox', jsonb_build_object('what', 'thread', 'c', 'lead:' || test.id('ib:held'))), 'That conversation was not found.');
select test.throws('nor taken', pg_temp.q('ben', 'staff_do', 'inbox', jsonb_build_object('do', 'take', 'c', 'lead:' || test.id('ib:held'))), 'That conversation was not found.');
select pg_temp.lead('done', 'sell', 'ib-done@people.example', '+1 555 010 4488');
update app.lead set created_at = now() - interval '5 hours', first_reply_due_at = now() - interval '3 hours', unassigned_alerted_at = now() - interval '4 hours' where id = test.id('ib:done');
select app.leads_tick();
create function pg_temp.state(p text) returns text language sql as $$ select concat_ws(' ', l.status, case when l.owner_id is not null then 'owned' end, case when app.door(test.id('staff:ib_root'), 'aal2', 'staff_read', 'unanswered_list')::text like '%' || l.id || '%' then 'unanswered' end,
  case when exists (select 1 from app.todo where source = 'lead_unanswered:' || l.id and done_at is null) then 'to do' end, case when exists (select 1 from app._agent_inbox() i where i.ref like '%' || l.id || '%') then 'agent' end, case when l.first_reply_at is not null then 'replied' end,
  case when (pg_temp.row('root', 'lead:' || l.id) ->> 'waits')::boolean then 'waits' end) from app.lead l where l.id = test.id('ib:' || p) $$;
select test.eq('a new lead waits everywhere', pg_temp.state('done'), 'new unanswered to do agent waits');
select pg_temp.act('ada', jsonb_build_object('do', 'take', 'c', 'lead:' || test.id('ib:done')));
select test.eq('Take it claims it on Leads too', pg_temp.state('done'), 'new owned unanswered to do waits');
select test.throws('a lead a colleague holds is refused in the words of Leads', pg_temp.q('root', 'staff_do', 'inbox', jsonb_build_object('do', 'take', 'c', 'lead:' || test.id('ib:done'))), 'This lead is already claimed.');
select pg_temp.act('ada', jsonb_build_object('do', 'done', 'c', 'lead:' || test.id('ib:done')));
select app.leads_tick();
select test.eq('No answer needed: not on Unanswered, no To do, no reminder, no agent, and no reply is counted', pg_temp.state('done'), 'contacted owned');
select pg_temp.act('ada', jsonb_build_object('do', 'undone', 'c', 'lead:' || test.id('ib:done')));
select test.eq('and back, with its To do', pg_temp.state('done'), 'new owned unanswered to do waits');
select pg_temp.act('ada', jsonb_build_object('do', 'done', 'c', 'lead:' || test.id('ib:done'), 'at', now() - interval '6 hours'));
select test.eq('not when it came after what they read', pg_temp.state('done'), 'new owned unanswered to do waits');
select pg_temp.act('ada', jsonb_build_object('do', 'release', 'c', 'lead:' || test.id('ib:done')));
select test.eq('Give back puts it in the pool', pg_temp.state('done'), 'new unanswered to do agent waits');
select test.ok('Sales see the address and the number hidden until they hold the lead', (select t ->> 'email' = 'i•••@people.example' and t ->> 'phone' like '+1 ••• ••• %' and t #>> '{ways,0,to}' = 'i•••@people.example' and t #>> '{card,url}' = '/staff/leads/' || test.id('ib:call') and t::text not like '%ib-call@%' and t::text not like '%010 4477%' from pg_temp.th('ada', 'lead:' || test.id('ib:call')) t));
select test.ok('Admin sees both', (select t ->> 'email' = 'ib-call@people.example' and t ->> 'phone' = '+1 555 010 4477' from pg_temp.th('root', 'lead:' || test.id('ib:call')) t));
select test.throws('calls first, also from the inbox', format('select pg_temp.mail(''ada'', %L, ''i•••@people.example'', ''We can help you with that.'')', test.id('ib:call')), 'Call this seller first');
select test.throws('another hidden address is refused', format('select pg_temp.mail(''ada'', %L, ''x•••@people.example'', ''We can help you with that.'')', test.id('ib:form')), 'The address of this conversation changed');
select pg_temp.mail('ada', test.id('ib:form')::text, 'i•••@people.example', 'We can help you with that.');
select test.ok('an email answers the form: it is theirs, contacted, and waits no longer', (select owner_id = test.id('staff:ib_ada') and status = 'contacted' from app.lead where id = test.id('ib:form')) and not (pg_temp.row('ada', 'lead:' || test.id('ib:form')) ->> 'waits')::boolean
  and (select count(*) from app.notification_outbox where to_address = 'ib-form@people.example' and subject = 'Your question') = 1);
select test.eq('what we wrote stands in the conversation once', (select count(*) from jsonb_array_elements(pg_temp.th('ada', 'lead:' || test.id('ib:form')) -> 'lines') l where l ->> 'body' like '%We can help you with that.%'), 1::bigint);
select test.ok('and the holder sees the address', pg_temp.th('ada', 'lead:' || test.id('ib:form')) ->> 'email' = 'ib-form@people.example');

-- a typed number joins nobody: Ann left her number, a stranger types it with another address
select pg_temp.lead('ann', 'contact', 'ib-ann@people.example', '+1 555 010 4481', 'ada'), pg_temp.lead('stranger', 'contact', 'ib-stranger@people.example', '+1 555 010 4481', 'ada');
select test.eq('the page of the lead asks if it is the same person', (select duplicate_of from app.lead where id = test.id('ib:stranger')), test.id('ib:ann'));
select test.ok('the inbox does not join them: two conversations, and the answer to Ann goes to Ann', (select t ->> 'c' = 'lead:' || test.id('ib:ann') and t #>> '{ways,0,to}' = 'ib-ann@people.example' and t::text not like '%ib-stranger@%' from pg_temp.th('root', 'lead:' || test.id('ib:ann')) t)
  and pg_temp.th('root', 'lead:' || test.id('ib:stranger')) ->> 'c' = 'lead:' || test.id('ib:stranger'));
select app.door(test.id('staff:ib_root'), 'aal2', 'staff_do', 'lead_merge', jsonb_build_object('keep', test.id('ib:ann'), 'drop', test.id('ib:stranger')));
select test.eq('merged by a person, they are one conversation', pg_temp.th('root', 'lead:' || test.id('ib:stranger')) ->> 'c', 'lead:' || test.id('ib:ann'));
-- an unsent form goes into the sent one by itself, also on the number alone: with another address it stays apart
select pg_temp.lead('typing', 'unfinished', 'ib-typing@people.example', '+1 555 010 4482'), pg_temp.lead('bea', 'contact', 'ib-bea@people.example', '+1 555 010 4482');
update app.lead set source = 'unfinished_form' where id = test.id('ib:typing');
insert into app.lead_note (lead_id, author, kind, body) values (test.id('ib:typing'), test.id('staff:ib_root'), 'call', 'No answer.');
select app.lead_form_sent(test.id('ib:typing'));
select test.ok('an unsent form merged on a typed number brings its address into no conversation', (select merged_into from app.lead where id = test.id('ib:typing')) = test.id('ib:bea') and pg_temp.th('root', 'lead:' || test.id('ib:typing')) ->> 'c' = 'lead:' || test.id('ib:typing')
  and pg_temp.th('root', 'lead:' || test.id('ib:bea'))::text not like '%ib-typing@%');

-- emails that come in
update app.notification_outbox set status = 'sent', message_id = '0100019ib-form-message-0001', created_at = now() - interval '1 hour' where to_address = 'ib-form@people.example' and subject = 'Your question';
update app.lead_note set at = now() - interval '1 hour' where lead_id = test.id('ib:form'); update app.lead_email_sent set sent_at = now() - interval '1 hour' where lead_id = test.id('ib:form')::text;
update app.inbox_state set done_at = null where true; update app.lead set first_reply_at = now() - interval '1 hour' where id = test.id('ib:form');
insert into app.lead (id, name, email, source, brand_id, kind, form, status, owner_id, created_at) values (test.id('ib:newer'), 'Form Example', 'ib-form@people.example', 'website', 'buyback', 'sell', 'sell', 'contacted', test.id('staff:ib_ada'), now());
select app.inbox_mail_in('{"from":"ib-form@people.example","to":"hello@example.test","subject":"Re: Your question","text":"When can I come?\n\nOn Monday you wrote:\n> We can help","words":"When can I come?","message_id":"<ib-1@people.example>","in_reply_to":"<0100019ib-form-message-0001@email.example>"}');
select test.eq('an answer goes to the lead our email was about, not to their newest one', (select lead_id from app.inbound_email where message_id = '<ib-1@people.example>'), test.id('ib:form'));
select test.ok('it waits, and shows what they wrote now', (select (r ->> 'waits')::boolean and r ->> 'words' = 'When can I come?' from pg_temp.row('ada', 'lead:' || test.id('ib:form')) r)
  and (select count(*) from jsonb_array_elements(pg_temp.th('ada', 'lead:' || test.id('ib:form')) -> 'lines') l where l ->> 'body' like '%When can I come?%') = 1);
select test.ok('the alert opens the conversation', exists (select 1 from app.alert where url = '/staff/inbox?c=lead:' || test.id('ib:form') and staff_id = test.id('staff:ib_root') and read_at is not null));
select test.ok('an alert that opens a conversation still says who it is about', (select email is not null from app.alert_about('/staff/inbox?c=lead:' || test.id('ib:form'))));
-- unanswered_list answers builds of the app from before the inbox, which know only the old address
select test.eq('no function or rule sends staff to the old pages', (select count(*)::int from pg_proc where pronamespace = 'app'::regnamespace and proname not in ('chat_send', 'alert_about', 'unanswered_list') and prosrc ~ '/staff/(chats|unanswered)') + (select count(*)::int from app.todo_rule where url ~ '^/staff/(chats|unanswered)'), 0);
select app.inbox_mail_in('{"from":"ib-new@people.example","to":"hello@example.test","name":"Nia Example","subject":"My tablet","text":"Do you take tablets?","message_id":"<ib-2@people.example>"}');
select lead_id as mlead from app.inbound_email where message_id = '<ib-2@people.example>' \gset
select test.ok('an email of somebody new is a lead and waits, its words once', (pg_temp.row('ben', 'lead:' || :'mlead') ->> 'waits')::boolean and (select count(*) from jsonb_array_elements(pg_temp.th('ben', 'lead:' || :'mlead') -> 'lines') l) = 1);
select test.eq('the same email twice is one', app.inbox_mail_in('{"from":"ib-new@people.example","subject":"My tablet","text":"Do you take tablets?","message_id":"<ib-2@people.example>"}') ->> 'matched', 'ignored');

-- set aside
select app.inbox_mail_in('{"from":"codes@shop.example","subject":"Your code is 123456","text":"123456","why":"code","message_id":"<ib-3@x.example>"}'), app.inbox_mail_in('{"from":"notice@bank.example","subject":"Transfer received","text":"An amount arrived","why":"bank","message_id":"<ib-4@x.example>"}'),
  app.inbox_mail_in('{"from":"ib-pitch@people.example","name":"Pat Example","subject":"Hello","text":"Can I sell you my old phone?","why":"pitch","message_id":"<ib-5@x.example>"}');
select test.ok('mail set aside is no conversation', not exists (select 1 from jsonb_array_elements(pg_temp.rd('root', '{"what":"list","tab":"all"}') -> 'rows') r where r ->> 'words' like '%old phone%') and not exists (select 1 from jsonb_array_elements(pg_temp.rd('ada', '{"what":"list","tab":"aside"}') -> 'rows') r));
select test.eq('Sales read what was set aside, not the notices of a bank', (select string_agg(e ->> 'why', ',' order by e ->> 'why') from jsonb_array_elements(app.door(test.id('staff:ib_ada'), 'aal2', 'staff_read', 'emails_set_aside')) e), 'code,pitch');
select test.eq('Admin reads those too', (select string_agg(e ->> 'why', ',' order by e ->> 'why') from jsonb_array_elements(app.door(test.id('staff:ib_root'), 'aal2', 'staff_read', 'emails_set_aside')) e), 'bank,code,pitch');
select test.throws('Sales cannot pass on a notice of a bank', pg_temp.q('ada', 'staff_do', 'email_to_lead', jsonb_build_object('id', (select id from app.inbound_email where why = 'bank'))), 'That email was not found.');
select app.door(test.id('staff:ib_ada'), 'aal2', 'staff_do', 'email_to_lead', jsonb_build_object('id', (select id from app.inbound_email where why = 'pitch')));
select test.ok('"This is a customer" makes it a conversation that waits', (pg_temp.row('ada', 'lead:' || (select lead_id from app.inbound_email where from_address = 'ib-pitch@people.example')) ->> 'waits')::boolean);

-- a seller: messages on a sale, and what only looks like theirs
insert into app.seller (id, email, name, phone) values (test.id('ib:sel'), 'ib-sel@people.example', 'Sam Example', '+15550104499'), (test.id('ib:sel2'), 'ib-sel2@people.example', 'Sam Second', null);
insert into app.sale (id, code, title, status, seller_id, contact, offer_cents, token) values (test.id('ib:sale'), app.sale_code(), 'iPhone 13', 'received', test.id('ib:sel'), '{}', 10000, md5('ibsale') || md5('elasbi'));
select app.sale_message_from_seller(test.id('ib:sale'), 'Did my parcel arrive?');
select test.ok('a message on a sale waits under the seller', (pg_temp.row('ben', 'seller:' || test.id('ib:sel')) ->> 'waits')::boolean and (pg_temp.row('ben', 'seller:' || test.id('ib:sel')) ->> 'name') = 'Sam Example');
select test.ok('its To do and its alert open the conversation', (select url from app.todo where source = 'sale_message:' || test.id('ib:sale') and done_at is null) = '/staff/inbox?c=sale:' || test.id('ib:sale') and exists (select 1 from app.alert where url = '/staff/inbox?c=sale:' || test.id('ib:sale'))
  and pg_temp.th('ben', 'sale:' || test.id('ib:sale')) ->> 'c' = 'seller:' || test.id('ib:sel'));
select test.ok('and that alert says who it is about', (select email is not null from app.alert_about('/staff/inbox?c=sale:' || test.id('ib:sale'))));
select test.ok('Sales get the sale and no page of the account; Admin gets both', (select t #>> '{card,url}' is null and t #>> '{card,email}' is null and t #>> '{card,records,0,url}' = '/staff/sales/' || test.id('ib:sale') from pg_temp.th('ben', 'seller:' || test.id('ib:sel')) t)
  and pg_temp.th('root', 'seller:' || test.id('ib:sel')) #>> '{card,url}' = '/admin/sellers/' || test.id('ib:sel'));
select pg_temp.mail('ben', 'inbox:sale:' || test.id('ib:sale'), 'ib-sel@people.example', 'It arrived this morning.');
select test.ok('an answer is an email and a message of the sale, and ends the To do', (select count(*) from app.sale_message where sale_id = test.id('ib:sale') and sender = 'staff' and body = 'It arrived this morning.') = 1 and (select count(*) from app.notification_outbox where to_address = 'ib-sel@people.example') = 1
  and not exists (select 1 from app.todo where source = 'sale_message:' || test.id('ib:sale') and done_at is null) and not (pg_temp.row('ben', 'seller:' || test.id('ib:sel')) ->> 'waits')::boolean);
select test.eq('and stands in the conversation once', (select count(*) from jsonb_array_elements(pg_temp.th('ben', 'seller:' || test.id('ib:sel')) -> 'lines') l where l ->> 'body' = 'It arrived this morning.'), 1::bigint);
select pg_temp.lead('typed', 'contact', 'ib-sel@people.example');
select test.ok('a form with their address is only suggested', (select t ->> 'person' is null and t #>> '{guess,key}' = 'seller:' || test.id('ib:sel') and t #>> '{guess,label}' = 'Sam Example' from pg_temp.th('ben', 'lead:' || test.id('ib:typed')) t));
select pg_temp.act('ben', jsonb_build_object('do', 'link', 'c', 'lead:' || test.id('ib:typed'), 'to', 'seller:' || test.id('ib:sel')));
select test.ok('a person says yes: one conversation', pg_temp.row('ben', 'lead:' || test.id('ib:typed')) is null and pg_temp.th('ben', 'lead:' || test.id('ib:typed')) ->> 'c' = 'seller:' || test.id('ib:sel'));
select pg_temp.act('ben', jsonb_build_object('do', 'unlink', 'c', 'lead:' || test.id('ib:typed'), 'conv', 'lead:' || test.id('ib:typed')));
select test.ok('and it can be undone', pg_temp.th('ben', 'lead:' || test.id('ib:typed')) ->> 'c' = 'lead:' || test.id('ib:typed'));
select pg_temp.act('ben', jsonb_build_object('do', 'link', 'c', 'lead:' || test.id('ib:typed'), 'to', 'seller:' || test.id('ib:sel')));
select test.ok('found by the code of the sale, with no address in the answer', (select f ->> 'key' = 'seller:' || test.id('ib:sel') and f::text not like '%@%' from jsonb_array_elements(pg_temp.rd('ben', jsonb_build_object('what', 'find', 'q', (select code from app.sale where id = test.id('ib:sale'))))) f));
select test.ok('the history of a seller has the sale and the messages', (select count(*) filter (where r ->> 'kind' = 'message') >= 3 from jsonb_array_elements(pg_temp.rd('ben', jsonb_build_object('what', 'history', 'person', 'seller:' || test.id('ib:sel'))) -> 'rows') r));
select test.ok('a seller nobody wrote with has a history too', jsonb_typeof(pg_temp.rd('ben', jsonb_build_object('what', 'history', 'person', 'seller:' || test.id('ib:sel2'))) -> 'rows') = 'array');
-- two accounts become one, and an account goes
select app.door(test.id('staff:ib_root'), 'aal2', 'admin_do', 'seller_merge', jsonb_build_object('keep_id', test.id('ib:sel2'), 'merge_id', test.id('ib:sel'), 'reason', 'The seller asked by phone'));
select test.ok('the conversations go along with the account', pg_temp.th('ben', 'sale:' || test.id('ib:sale')) ->> 'c' = 'seller:' || test.id('ib:sel2') and pg_temp.th('ben', 'lead:' || test.id('ib:typed')) ->> 'c' = 'seller:' || test.id('ib:sel2'));
alter table app.sale disable trigger user; update app.sale set status = 'cancelled' where id = test.id('ib:sale'); alter table app.sale enable trigger user;
select app.inbox_mail_in('{"from":"ib-sel2@people.example","subject":"One more thing","text":"Here is my old address","message_id":"<ib-6@people.example>"}');
select app.seller_delete(test.id('ib:sel2'));
select test.ok('an account that goes takes its emails away', not exists (select 1 from app.inbound_email where from_address = 'ib-sel2@people.example') and not exists (select 1 from app.inbox_state where link_to = 'seller:' || test.id('ib:sel2')) and not exists (select 1 from app.lead where email = 'ib-sel2@people.example') and not exists (select 1 from app.lead_email_sent where lead_id = 'inbox:sale:' || test.id('ib:sale')));

-- an agent has its own tools
insert into app.lead (id, name, email, source, brand_id, kind, form) values (test.id('ib:old'), 'Old Example', 'ib-old@people.example', 'website', 'buyback', 'contact', 'contact');
update app.lead set created_at = now() - interval '9 days' where id = test.id('ib:old');
select app.inbox_start();
select test.ok('what is older than a week does not wait on the first day, the rest does', not (pg_temp.th('ada', 'lead:' || test.id('ib:old')) ->> 'waits')::boolean and (pg_temp.th('ada', 'lead:' || :'mlead') ->> 'waits')::boolean);
select test.throws('an agent does not read the inbox', format('select app.inbox_read(%L, ''{"what":"list"}'')', (select staff_id from app.agent_role where staff_id is not null limit 1)), 'The inbox is for people.');

-- slow pages
select app.page_time_add((select jsonb_agg(jsonb_build_object('route', '/staff/sales/[id]', 'ms', 6000)) from generate_series(1, 5)) || '[{"route":"/staff/todos","ms":9000},{"route":"no route","ms":1}]');
select test.eq('only routes are kept', (select count(*) from app.page_time), 6::bigint);
select test.eq('a page is slow when it was opened often enough', app.slow_pages_tick(now() + interval '1 day'), 1);
select test.ok('one To do for an Admin names it', (select role = 'admin' and url = '/admin/self-healing' and title like 'Slow staff pages on %: /staff/sales/[id] 6.0 s (opened 5 times)' from app.todo where source = 'slow_pages' and done_at is null));
select test.eq('a day is not told twice', app.slow_pages_tick(now() + interval '1 day'), 0);
-- failed jobs
select app.heal_tick_report('[{"plan":["ib_a","ib_b"]},{"name":"ib_a","ok":false,"error":"x"},{"name":"ib_b","ok":false,"error":"y"}]', now() - interval '5 hours');
select test.eq('a job that failed hours ago stays visible', (select count(*) from app.heal_signals() where key in ('ib_a', 'ib_b')), 2::bigint);
select app.heal_tick_report('[{"plan":["ib_a"]}]');
select test.eq('a job that is not in the plan any more is forgotten', (select string_agg(key, ',') from app.heal_signals() where key in ('ib_a', 'ib_b')), 'ib_a');

-- ---- a large inbox is kept in app.inbox_row: for everybody and every tab it says the same as one built from everything. All of it is rolled back
select coalesce(max(id), 0) as mark from test.results \gset
begin;
create function pg_temp.large_list(p_who text, p jsonb) returns jsonb language plpgsql as $$ begin return app.door(test.id('staff:ib_' || p_who), 'aal2', 'staff_read', 'inbox', p); exception when insufficient_privilege or raise_exception then return to_jsonb(sqlerrm); end $$;
create function pg_temp.large_same() returns text language plpgsql as $$
declare r record; a jsonb; b jsonb; n int := 0; v_was timestamptz := (select ticked_at from app.inbox_sync);
begin
  if not app._inbox_ready() then return 'not the large way'; end if;
  for r in select w, jsonb_build_object('what', 'list', 'tab', t, 'from', f, 'q', q) as p from unnest(array['root', 'ada', 'fin']) w, unnest(array['waiting', 'mine', 'link', 'all', 'aside']) t, unnest(array[0, 50]) f, unnest(array[null, 'large', 'e']) q where q is null or t = 'all' loop
    delete from app.inbox_links where true;
    a := pg_temp.large_list(r.w, r.p);
    update app.inbox_sync set ticked_at = null where one; b := pg_temp.large_list(r.w, r.p); update app.inbox_sync set ticked_at = v_was where one;
    if a is distinct from b then return r.w || ' ' || r.p || ' ' || coalesce((select x::text || ' / ' || y::text from jsonb_array_elements(a -> 'rows') with ordinality i(x, o) full join jsonb_array_elements(b -> 'rows') with ordinality j(y, o) using (o) where x is distinct from y order by o limit 1), (a - 'rows')::text || ' / ' || (b - 'rows')::text); end if;
    if jsonb_typeof(a) = 'object' and jsonb_array_length(a -> 'rows') > 0 then n := n + 1; end if;
  end loop;
  return case when n > 5 then 'same' else 'only ' || n || ' looks with rows' end;
end $$;
create function pg_temp.large_mail(n int, p_from int, p_at interval) returns void language sql as $$
  select app.inbox_mail_in(jsonb_build_object('message_id', '<large-' || n || '>', 'from', 'large' || p_from || '@people.example', 'to', 'desk@example.test', 'subject', 'Large', 'body', 'Large words ' || n, 'words', 'Large words ' || n, 'received_at', now() - p_at, 'why', case when n % 7 = 0 then 'pitch' end)) $$;
-- no two at the same moment: then the newest one is not open to choice
create function pg_temp.large_spread() returns void language sql as $$
  update app.lead l set created_at = now() - x.o * interval '3 seconds' from (select i.id, row_number() over (order by i.id) as o from app.lead i where i.created_at = now()) x where x.id = l.id;
  update app.inbound_email m set created_at = now() - x.o * interval '3 seconds' - interval '1 second' from (select i.id, row_number() over (order by i.id) as o from app.inbound_email i where i.created_at = now()) x where x.id = m.id $$;
create function pg_temp.large_do(p_do text, p_c text) returns void language plpgsql as $$ begin perform app.door(test.id('staff:ib_root'), 'aal2', 'staff_do', 'inbox', jsonb_build_object('do', p_do, 'c', p_c)); exception when raise_exception then null; end $$;
create function pg_temp.large_top(p_tab text, n int) returns text language sql as $$ select pg_temp.large_list('root', jsonb_build_object('what', 'list', 'tab', p_tab)) -> 'rows' -> n ->> 'c' $$;
create or replace function app._inbox_big() returns integer language sql immutable set search_path = pg_catalog as $$ select 0 $$;
update app.lead l set created_at = l.created_at - x.o * interval '1 millisecond' from (select i.id, row_number() over (order by i.id) as o from app.lead i) x where x.id = l.id;
select pg_temp.large_mail(n, n % 23, n * interval '40 minutes') from generate_series(1, 90) n;
select pg_temp.large_spread();
select app.inbox_minute();
select test.eq('a large inbox: as it is', pg_temp.large_same(), 'same');
select pg_temp.large_mail(91, 3, interval '1 second'), pg_temp.large_mail(92, 99, interval '2 seconds'), pg_temp.large_mail(98, 98, interval '3 seconds');
select pg_temp.large_spread();
select test.eq('what came in since the last minute is there at once', pg_temp.large_same(), 'same');
select pg_temp.large_do('done', pg_temp.large_top('waiting', 0)), pg_temp.large_do('take', pg_temp.large_top('waiting', 2)), pg_temp.large_do('take', pg_temp.large_top('all', 9));
select pg_temp.large_do('release', pg_temp.large_top('mine', 0));
select test.eq('what staff do too', pg_temp.large_same(), 'same');
update app.lead set merged_into = (select id from app.lead where email = 'large3@people.example' order by created_at desc, id limit 1) where id = (select id from app.lead where email = 'large2@people.example' order by created_at desc, id limit 1);
update app.lead set name = 'Large renamed' where email = 'large5@people.example';
select app.inbox_minute();
select test.eq('and what changes on another page, within a minute', pg_temp.large_same(), 'same');
select test.eq('row by row', (select count(*) from ((select to_jsonb(r) - 'guess' from app.inbox_row r except all select to_jsonb(a) from app._inbox_all() a) union all (select to_jsonb(a) from app._inbox_all() a except all select to_jsonb(r) - 'guess' from app.inbox_row r)) q)::int, 0);
select app.inbox_forget('large4@people.example', null);
select test.eq('nothing is kept of somebody who is forgotten', (select count(*) from app.inbox_row where email = 'large4@people.example')::int, 0);
update app.inbox_sync set ticked_at = now() - interval '6 minutes' where one;
select pg_temp.large_mail(93, 97, interval '0');
select test.ok('the list does not stand still when the minute job does', not app._inbox_ready() and pg_temp.large_list('root', '{"what": "list", "tab": "all", "q": "large97@people.example"}')::text like '%Large words 93%');
select coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]') as large from test.results r where r.id > :mark \gset
rollback;
select test.ok(r ->> 'name', (r ->> 'passed')::boolean, r ->> 'detail') from jsonb_array_elements(:'large'::jsonb) r;
select test.ok('the public reads none of what is kept', not (has_table_privilege('anon', 'app.inbox_row', 'select') or has_table_privilege('authenticated', 'app.inbox_row', 'select') or has_table_privilege('authenticated', 'app.inbox_links', 'select')));
