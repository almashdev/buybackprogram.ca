-- 0187: calls first from the inbox, one answer, who has a conversation, the fast list, links, a reply sent twice, the search, one order, and a payout that is sent again.
select test.suite('inbox repairs');
select test.mk_staff('ir_ada', 'sales'); select test.mk_staff('ir_ben', 'sales'); select test.mk_staff('ir_ivy', 'intake'); select test.mk_staff('ir_fin', 'finance'); select test.mk_staff('ir_root', 'admin');
create function pg_temp.door(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:ir_' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.says(p_who text, p_call text, p_name text, p jsonb) returns text language plpgsql as $$ begin perform pg_temp.door(p_who, p_call, p_name, p); return 'ok'; exception when others then return sqlerrm; end $$;
create function pg_temp.act(p_who text, p jsonb) returns text language sql as $$ select pg_temp.says(p_who, 'staff_do', 'inbox', p) $$;
create function pg_temp.th(p_who text, p_c text) returns jsonb language sql as $$ select pg_temp.door(p_who, 'staff_read', 'inbox', jsonb_build_object('what', 'thread', 'c', p_c)) $$;
create function pg_temp.rows(p_who text, p jsonb) returns jsonb language sql as $$ select pg_temp.door(p_who, 'staff_read', 'inbox', '{"what":"list","tab":"all"}'::jsonb || p) -> 'rows' $$;
create function pg_temp.in_list(p_who text, p_c text, p jsonb default '{}') returns boolean language sql as $$ select exists (select 1 from jsonb_array_elements(pg_temp.rows(p_who, p)) r where r ->> 'c' = p_c) $$;
create function pg_temp.mail(p_who text, p_id text, p_body text default 'We can help you with that.') returns text language plpgsql as $$
begin return pg_temp.says(p_who, 'staff_do', 'inbox_email', jsonb_build_object('id', p_id, 'subject', 'Your question', 'body', p_body, 'html', '<p>x</p>', 'text', 'x')); end $$;
create function pg_temp.lead(p_tag text, p_kind text, p_phone text default null, p_owner text default null, p_status text default 'new') returns text language plpgsql as $$
begin
  insert into app.lead (id, name, email, phone, message, source, brand_id, kind, form, owner_id, status, first_reply_at, created_at) values (test.id('ir:' || p_tag), initcap(p_tag) || ' Repair', 'ir-' || p_tag || '@people.example', p_phone, 'A question about ' || p_tag, 'website', 'buyback', p_kind, p_kind,
    case when p_owner is not null then test.id('staff:ir_' || p_owner) end, p_status, case when p_status <> 'new' then now() - interval '2 hours' end, now() - interval '3 hours');
  return 'lead:' || test.id('ir:' || p_tag);
end $$;
create function pg_temp.chat(p_tag text, p_lead text default null, p_owner text default null) returns text language plpgsql as $$
begin
  insert into app.chat (id, visitor, status, channel, lead_id, owner_id, waiting_since, created_at, last_at) values (test.id('ir:c:' || p_tag), 'ir-' || p_tag, 'waiting', 'site', case when p_lead is not null then test.id('ir:' || p_lead) end, case when p_owner is not null then test.id('staff:ir_' || p_owner) end, now() - interval '20 minutes', now() - interval '1 hour', now() - interval '20 minutes');
  insert into app.chat_message (chat_id, sender, body, at) values (test.id('ir:c:' || p_tag), 'visitor', 'A chat about ' || p_tag, now() - interval '20 minutes');
  return 'chat:' || test.id('ir:c:' || p_tag);
end $$;
create function pg_temp.sale(p_tag text, p_status text, p_seller text, p_lead text default null, p_owner text default null) returns text language plpgsql as $$
begin
  insert into app.sale (id, code, title, status, seller_id, lead_id, owner_id, contact, offer_cents) values (test.id('ir:s:' || p_tag), app.sale_code(), 'iPhone 13', p_status, case when p_seller is not null then test.id('ir:y:' || p_seller) end, case when p_lead is not null then test.id('ir:' || p_lead) end, case when p_owner is not null then test.id('staff:ir_' || p_owner) end, '{}', 10000);
  return 'sale:' || test.id('ir:s:' || p_tag);
end $$;
insert into app.seller (id, email, name, phone) values (test.id('ir:y:one'), 'ir-one@people.example', 'Ona Repair', '+15550105501'), (test.id('ir:y:two'), 'ir-two@people.example', 'Tess Repair', null), (test.id('ir:y:tre'), 'ir-tre@people.example', 'Una Repair', null), (test.id('ir:y:mail'), 'ir-mail@people.example', 'ir-hidden@people.example', '+15550105599');

-- ---- 1. calls first
select pg_temp.lead('call', 'sell', '+1 555 010 5510'), pg_temp.lead('cchat', 'sell', '+1 555 010 5511'), pg_temp.lead('csale', 'sell', '+1 555 010 5512'), pg_temp.lead('cgoes', 'sell', '+1 555 010 5513');
select pg_temp.chat('call', 'cchat'); update app.chat set email = 'ir-cchat@people.example' where id = test.id('ir:c:call');
select pg_temp.sale('call', 'requested', 'one', 'csale'), pg_temp.sale('goes', 'received', 'tre', 'cgoes');
select test.ok('the page of the lead says: call first', pg_temp.says('ada', 'staff_do', 'lead_email', jsonb_build_object('id', test.id('ir:call'), 'subject', 'Your question', 'body', 'We can help you.', 'html', '<p>x</p>', 'text', 'x')) like 'Call this seller first%');
select test.ok('so does the inbox, for the lead', pg_temp.mail('ada', 'inbox:lead:' || test.id('ir:call')) like 'Call this seller first%');
select test.ok('for the chat the lead came from', pg_temp.mail('ada', 'inbox:chat:' || test.id('ir:c:call')) like 'Call this seller first%');
select test.ok('for the page of the seller', pg_temp.mail('ada', 'inbox:seller:' || test.id('ir:y:one')) like 'Call this seller first%');
select test.eq('nothing went out', (select count(*) from app.notification_outbox where to_address in ('ir-call@people.example', 'ir-cchat@people.example', 'ir-one@people.example')), 0::bigint);
select test.eq('a seller whose sale goes on can be written to', pg_temp.mail('ada', 'inbox:seller:' || test.id('ir:y:tre')), 'ok');
select test.eq('after the call the email goes', pg_temp.says('ada', 'staff_do', 'lead_note_add', jsonb_build_object('id', test.id('ir:csale'), 'kind', 'call', 'body', 'Spoke to her.')) || ' ' || pg_temp.mail('ada', 'inbox:seller:' || test.id('ir:y:one')), 'ok ok');
select test.eq('an Admin may write first, as on the page of the lead', pg_temp.mail('root', 'inbox:lead:' || test.id('ir:call')), 'ok');

select test.ok('inbox:lead:<id> is the lead: a note on it, and what was sent is under the lead', exists (select 1 from app.lead_note where lead_id = test.id('ir:call') and kind = 'email') and exists (select 1 from app.lead_email_sent where lead_id = test.id('ir:call')::text) and not exists (select 1 from app.lead_email_sent where lead_id like 'inbox:lead:%'));

-- ---- 2. one answer is an answer
create function pg_temp.agent_sees(p_id uuid) returns boolean language sql as $$ select exists (select 1 from app._agent_inbox() i where i.ref like p_id || '@%') or exists (select 1 from app._lead_mail_waits() w where w.lead_id = p_id) $$;
create function pg_temp.mail_in(p_tag text, p_n int, p_at interval) returns void language sql as $$ insert into app.inbound_email (from_address, subject, body, matched, lead_id, created_at, message_id) values ('ir-' || p_tag || '@people.example', 'Hello', 'Are you there? ' || p_n, 'lead', test.id('ir:' || p_tag), now() - p_at, '<ir-' || p_tag || p_n || '@x.example>') $$;
select pg_temp.lead('both', 'contact', null, null, 'contacted'), pg_temp.chat('both', 'both'), pg_temp.mail_in('both', 1, '30 minutes');
insert into app.todo (title, source, url) values ('A lead wrote', 'lead_mail:' || test.id('ir:both'), '/staff/inbox?c=lead:' || test.id('ir:both'));
select test.ok('the email of a lead waits for an agent', pg_temp.agent_sees(test.id('ir:both')));
select test.eq('a person answers in the chat', pg_temp.act('ada', jsonb_build_object('do', 'reply', 'c', 'chat:' || test.id('ir:c:both'), 'channel', 'chat', 'id', test.id('ir:c:both'), 'body', 'Yes, I am here.')), 'ok');
select test.ok('the email waits for nobody: no agent, no To do', not pg_temp.agent_sees(test.id('ir:both')) and not exists (select 1 from app.todo where source = 'lead_mail:' || test.id('ir:both') and done_at is null));
select app._lead_mail_turn(now() + interval '2 hours');
select test.ok('and it does not come back an hour later', not pg_temp.agent_sees(test.id('ir:both')) and not exists (select 1 from app.todo where source = 'lead_mail:' || test.id('ir:both') and done_at is null));
select test.ok('the lead is hers, as after an email', (select owner_id = test.id('staff:ir_ada') from app.lead where id = test.id('ir:both')));
update app.inbox_state set answered_at = answered_at - interval '10 minutes' where conv = 'lead:' || test.id('ir:both');
select pg_temp.mail_in('both', 2, '5 minutes');
select test.ok('a later email waits again', exists (select 1 from app._lead_mail_waits() w where w.lead_id = test.id('ir:both')));
select pg_temp.sale('wrote', 'received', 'two'); insert into app.sale_message (sale_id, sender, body, at) values (test.id('ir:s:wrote'), 'seller', 'Did it arrive?', now() - interval '30 minutes');
insert into app.chat (id, visitor, status, channel, seller_id, waiting_since, last_at) values (test.id('ir:c:two'), 'ir-two', 'waiting', 'site', test.id('ir:y:two'), now(), now()); insert into app.chat_message (chat_id, sender, body, at) values (test.id('ir:c:two'), 'visitor', 'Hello? Did it arrive?', now() - interval '1 minute');
select test.ok('a message on a sale waits for an agent', pg_temp.agent_sees(test.id('ir:s:wrote')));
select test.eq('the seller is answered in the chat', pg_temp.act('ada', jsonb_build_object('do', 'reply', 'c', 'seller:' || test.id('ir:y:two'), 'channel', 'chat', 'id', test.id('ir:c:two'), 'body', 'It arrived this morning.')), 'ok');
select test.ok('no agent answers the same seller on the sale', not pg_temp.agent_sees(test.id('ir:s:wrote')));
select pg_temp.lead('addr', 'contact', null, null, 'contacted'), pg_temp.mail_in('addr', 1, '30 minutes'); update app.seller set email = 'ir-addr@people.example' where id = test.id('ir:y:tre');
select test.eq('an email from the page of a customer goes to the address a lead wrote from', pg_temp.mail('ada', 'inbox:seller:' || test.id('ir:y:tre'), 'Here is your answer.'), 'ok');
select test.ok('and answers that lead, though nobody linked the two', not pg_temp.agent_sees(test.id('ir:addr')));

-- ---- 3. who has a conversation
create function pg_temp.owner(p_tag text) returns text language sql volatile as $$ select coalesce((select substr(split_part(t.email, '@', 1), 4) from app.sale s join app.staff t on t.id = s.owner_id where s.id = test.id('ir:s:' || p_tag)), 'nobody') $$;
create function pg_temp.has(p_who text, p_c text) returns text language sql as $$ select concat_ws(' ', x ->> 'with', case when (x ->> 'mine')::boolean then 'mine' end, case when pg_temp.in_list(p_who, x ->> 'c', '{"tab":"mine"}') then 'listed' end) from pg_temp.th(p_who, p_c) x $$;
update app.staff set name = initcap(split_part(split_part(email, '@', 1), '_', 2)) where id in (test.id('staff:ir_ada'), test.id('staff:ir_ben'));
select name as ada from app.staff where id = test.id('staff:ir_ada') \gset
select pg_temp.lead('own', 'contact'), pg_temp.chat('own'), pg_temp.sale('own', 'received', 'mail'); insert into app.sale_message (sale_id, sender, body, at) values (test.id('ir:s:own'), 'seller', 'A question about own', now() - interval '9 minutes');
select pg_temp.says('ada', 'staff_do', 'lead_claim', jsonb_build_object('id', test.id('ir:own')));
update app.chat set owner_id = test.id('staff:ir_ada') where id = test.id('ir:c:own');
select pg_temp.says('root', 'admin_do', 'sale_assign', jsonb_build_object('id', test.id('ir:s:own'), 'staff_id', test.id('staff:ir_ada')));
select test.eq('a lead claimed on Leads, a chat taken, a sale given to her: all hers in the inbox', concat_ws(', ', pg_temp.has('ada', 'lead:' || test.id('ir:own')), pg_temp.has('ada', 'chat:' || test.id('ir:c:own')), pg_temp.has('ada', 'sale:' || test.id('ir:s:own'))), :'ada' || ' mine listed, ' || :'ada' || ' mine listed, ' || :'ada' || ' mine listed');
select test.ok('a colleague reads her name', pg_temp.th('ben', 'sale:' || test.id('ir:s:own')) ->> 'with' = :'ada');
select test.ok('and does not take her sale: the commission goes with it', pg_temp.act('ben', jsonb_build_object('do', 'take', 'c', 'sale:' || test.id('ir:s:own'))) like :'ada' || ' has sale BB-%An Admin can give it to you.' and (select owner_id from app.sale where id = test.id('ir:s:own')) = test.id('staff:ir_ada'));
select pg_temp.says('ada', 'staff_do', 'lead_release', jsonb_build_object('id', test.id('ir:own')));
select test.eq('given back on Leads, nobody has it here', pg_temp.has('ada', 'lead:' || test.id('ir:own')), '');
select test.eq('given back here, nobody has the sale there', pg_temp.act('ada', jsonb_build_object('do', 'release', 'c', 'sale:' || test.id('ir:s:own'))) || ' ' || pg_temp.owner('own'), 'ok nobody');
select test.eq('then a colleague takes it, on both', pg_temp.act('ben', jsonb_build_object('do', 'take', 'c', 'sale:' || test.id('ir:s:own'))) || ' ' || pg_temp.owner('own'), 'ok ben');
select test.eq('an Admin takes it from him', pg_temp.act('root', jsonb_build_object('do', 'take', 'c', 'sale:' || test.id('ir:s:own'))) || ' ' || pg_temp.owner('own'), 'ok root');
select pg_temp.sale('paid', 'received', 'tre', null, 'ada'); insert into app.sale_message (sale_id, sender, body, at) values (test.id('ir:s:paid'), 'seller', 'Thanks, one more question', now() - interval '8 minutes');
alter table app.sale disable trigger user; update app.sale set status = 'paid_out', paid_at = now() where id = test.id('ir:s:paid'); alter table app.sale enable trigger user;
select test.eq('a sale that is paid keeps its owner when the conversation is taken', pg_temp.act('ben', jsonb_build_object('do', 'take', 'c', 'sale:' || test.id('ir:s:paid'))) || ' ' || pg_temp.owner('paid') || ' ' || pg_temp.has('ben', 'sale:' || test.id('ir:s:paid')), 'ok ada ' || (select name from app.staff where id = test.id('staff:ir_ben')) || ' mine listed');
select pg_temp.sale('nobody', 'received', null, null, null); update app.sale set contact = '{"email":"ir-nobody@people.example","name":"Nora Repair"}' where id = test.id('ir:s:nobody'); insert into app.sale_message (sale_id, sender, body, at) values (test.id('ir:s:nobody'), 'seller', 'Hello', now() - interval '8 minutes'), (test.id('ir:s:nobody'), 'seller', 'Is it there?', now() - interval '7 minutes');
select test.eq('an answer alone does not make a sale theirs', pg_temp.mail('ben', 'inbox:sale:' || test.id('ir:s:nobody')) || ' ' || pg_temp.owner('nobody'), 'ok nobody');

-- ---- 4. the number in the menu: one query, and the same as asking the rule for each lead
select app.inbox_wait_fill();
create function pg_temp.slow(p_who text) returns bigint language plpgsql as $$ begin perform set_config('app.staff_role', case p_who when 'root' then 'admin' when 'ivy' then 'intake' else 'sales' end, true); perform set_config('app.staff_id', test.id('staff:ir_' || p_who)::text, true);
  return (select count(*) from (select 1 from app.inbox_wait w where app._inbox_sees(test.id('staff:ir_' || p_who), case when app._inbox_is_person(w.key) then w.key end, nullif(w.lead, '')) group by w.key having max(w.in_at) > coalesce(max(w.out_at), '-infinity')) t); end $$;
create function pg_temp.fast(p_who text) returns bigint language sql as $$ select (pg_temp.door(p_who, 'staff_read', 'today') ->> 'inbox')::bigint $$;
select pg_temp.lead('hers', 'contact', null, 'ada'); select app.inbox_wait_fill();
begin; select pg_temp.slow('ada') as a, pg_temp.slow('ben') as b, pg_temp.slow('root') as r \gset
rollback;
select test.eq('the number for her, him and the Admin', concat_ws(' ', pg_temp.fast('ada'), pg_temp.fast('ben'), pg_temp.fast('root')), concat_ws(' ', :a, :b, :r));
select test.ok('a lead of hers counts for her and not for him, and there is something to count', :a = :b + 1 and :b > 0 and :r >= :a);

-- ---- 6. the To do and the alert open for the person who has the sale
select pg_temp.sale('bench', 'received', 'one', null, 'ivy'), pg_temp.sale('desk', 'received', 'one', null, 'ada');
select app.sale_message_from_seller(test.id('ir:s:bench'), 'Is my tablet fine?'), app.sale_message_from_seller(test.id('ir:s:desk'), 'Is my phone fine?');
select test.eq('Intake has the sale: the page of the sale', (select string_agg(distinct url, ' ') from (select url from app.todo where source = 'sale_message:' || test.id('ir:s:bench') union all select url from app.alert where url like '%' || test.id('ir:s:bench')) u), '/staff/sales/' || test.id('ir:s:bench'));
select test.eq('Sales has it: the conversation', (select string_agg(distinct url, ' ') from (select url from app.todo where source = 'sale_message:' || test.id('ir:s:desk') union all select url from app.alert where url like '%' || test.id('ir:s:desk')) u), '/staff/inbox?c=sale:' || test.id('ir:s:desk'));

-- ---- 7. a reply sent twice
select pg_temp.chat('twice');
create function pg_temp.reply(p_who text, p_body text) returns text language sql as $$ select pg_temp.act(p_who, jsonb_build_object('do', 'reply', 'c', 'chat:' || test.id('ir:c:twice'), 'channel', 'chat', 'id', test.id('ir:c:twice'), 'body', p_body)) $$;
create function pg_temp.said() returns bigint language sql as $$ select count(*) from app.chat_message where chat_id = test.id('ir:c:twice') and sender = 'staff' $$;
select test.eq('Send pressed twice is one message', concat_ws(' ', pg_temp.reply('ada', 'Yes, we do.'), pg_temp.reply('ada', 'Yes, we do. '), pg_temp.said()), 'ok ok 1');
select test.eq('also on the page of the chat', pg_temp.says('ada', 'staff_do', 'chat_reply', jsonb_build_object('id', test.id('ir:c:twice'), 'body', 'Yes, we do.')) || ' ' || pg_temp.said(), 'ok 1');
select test.eq('other words, and the same words of a colleague, are messages', concat_ws(' ', pg_temp.reply('ada', 'Until 6.'), pg_temp.reply('ben', 'Until 6.'), pg_temp.said()), 'ok ok 3');
insert into app.chat_message (chat_id, sender, body) values (test.id('ir:c:twice'), 'visitor', 'On Sunday too?');
select test.eq('the same words after a new question are a new answer', pg_temp.reply('ben', 'Until 6.') || ' ' || pg_temp.said(), 'ok 4');
update app.chat_message set at = at - interval '3 minutes' where chat_id = test.id('ir:c:twice');
select test.eq('and after two minutes', pg_temp.reply('ben', 'Until 6.') || ' ' || pg_temp.said(), 'ok 5');

-- ---- 8. the search
select pg_temp.lead('secret', 'contact', '+1 555 010 5577'); update app.lead set name = 'Zed Repair', email = 'ir-zq7secret@people.example' where id = test.id('ir:secret');
create function pg_temp.finds(p_who text, p_q text) returns text language sql as $$ select concat_ws(' ', case when pg_temp.in_list(p_who, 'lead:' || test.id('ir:secret'), jsonb_build_object('q', p_q)) then 'list' end,
  case when pg_temp.door(p_who, 'staff_read', 'inbox', jsonb_build_object('what', 'find', 'q', p_q))::text like '%' || test.id('ir:secret') || '%' then 'find' end) $$;
select test.eq('Sales find nobody by a piece of an address or a number', concat_ws('|', pg_temp.finds('ada', 'ir-zq7'), pg_temp.finds('ada', 'zq7secret@people.exampl'), pg_temp.finds('ada', '0105577'), pg_temp.finds('ada', '555 010 557'), pg_temp.finds('ada', '55501055')), '||||');
select test.eq('but by all of it, however it is typed', concat_ws('|', pg_temp.finds('ada', 'IR-zq7secret@people.example'), pg_temp.finds('ada', '(555) 010-5577'), pg_temp.finds('ada', '+15550105577')), 'list find|list find|list find');
select test.eq('and by name or words', pg_temp.finds('ada', 'zed rep') || '|' || pg_temp.finds('ada', 'about secret'), 'list find|list');
select test.eq('an Admin finds by a piece', concat_ws('|', pg_temp.finds('root', 'ir-zq7'), pg_temp.finds('root', '0105577')), 'list find|list find');
select test.ok('a name that is an address is hidden in the answer, and not guessed', pg_temp.door('ada', 'staff_read', 'inbox', '{"what":"find","q":"ir-mail@people.example"}') #>> '{0,label}' = 'i•••@people.example' and pg_temp.door('ada', 'staff_read', 'inbox', '{"what":"find","q":"ir-hid"}') = '[]');
select test.ok('_ and % are letters like others', not pg_temp.in_list('ada', 'lead:' || test.id('ir:secret'), '{"q":"z_d rep"}') and not pg_temp.in_list('ada', 'lead:' || test.id('ir:secret'), '{"q":"z%rep"}'));

-- ---- 9. one order for messages of one moment
select pg_temp.chat('order');
insert into app.chat_message (chat_id, sender, body, at) select test.id('ir:c:order'), case when n % 2 = 0 then 'visitor' else 'bot' end, 'Line ' || lpad(n::text, 2, '0'), now() - interval '10 minutes' from generate_series(1, 45) n;
insert into app.chat_message (chat_id, sender, body, at) select test.id('ir:c:order'), 'visitor', 'Newer ' || n, now() - interval '5 minutes' from generate_series(1, 3) n;
select test.eq('as they were stored', (select string_agg(l ->> 'body', ',' order by o) from jsonb_array_elements(pg_temp.th('ada', 'chat:' || test.id('ir:c:order')) -> 'lines') with ordinality x(l, o)), 'A chat about order,' || (select string_agg('Line ' || lpad(n::text, 2, '0'), ',' order by n) from generate_series(1, 45) n) || ',Newer 1,Newer 2,Newer 3');
select test.eq('the list shows the last one', pg_temp.th('ada', 'chat:' || test.id('ir:c:order')) ->> 'words', 'Newer 3');
create function pg_temp.hist(p_before timestamptz) returns jsonb language sql as $$ select pg_temp.door('ada', 'staff_read', 'inbox', jsonb_build_object('what', 'history', 'c', 'chat:' || test.id('ir:c:order'), 'only', 'message') || case when p_before is not null then jsonb_build_object('before', p_before) else '{}' end) $$;
select test.ok('a page of the history never ends inside a moment: nothing is skipped', (select jsonb_array_length(a -> 'rows') = 48 and (a ->> 'more')::boolean and a #>> '{rows,47,body}' is null and a #>> '{rows,47,detail}' = 'Line 01' and a::text not like '%"ord"%' and a::text not like '%"place"%'
  and (select b #>> '{rows,0,detail}' = 'A chat about order' and not (b ->> 'more')::boolean from pg_temp.hist((a #>> '{rows,47,at}')::timestamptz) b) from pg_temp.hist(null) a));
select pg_temp.sale('order', 'received', 'two'); insert into app.sale_message (sale_id, sender, staff_id, body, at) select test.id('ir:s:order'), x, case when x = 'staff' then test.id('staff:ir_ada') end, 'Same moment, ' || x, now() - interval '4 minutes' from unnest(array['staff', 'seller']) x;
select test.ok('on a sale: what they wrote, then our answer', (select string_agg(l ->> 'body', ',' order by o) from jsonb_array_elements(pg_temp.th('ada', 'sale:' || test.id('ir:s:order')) -> 'lines') with ordinality x(l, o) where l ->> 'body' like 'Same moment%') = 'Same moment, seller,Same moment, staff');

-- ---- 5. a large inbox: what came in since the last minute is there at once, by every way, and a new owner within a minute. All of it is rolled back
select coalesce(max(id), 0) as mark from test.results \gset
begin;
create or replace function app._inbox_big() returns integer language sql immutable set search_path = pg_catalog as $$ select 0 $$;
select pg_temp.lead('lchat', 'contact'), pg_temp.lead('lnote', 'contact', null, null, 'contacted'), pg_temp.lead('lown', 'contact'), pg_temp.chat('lchat'), pg_temp.sale('large', 'received', 'two', null, 'ada');
update app.chat set last_at = now() - interval '30 minutes' where id = test.id('ir:c:lchat');
select app.inbox_minute();
select test.ok('the large way is on', app._inbox_ready());
update app.chat set last_at = now() where id = test.id('ir:c:lchat'); insert into app.chat_message (chat_id, sender, body) values (test.id('ir:c:lchat'), 'visitor', 'Fresh in the chat');
insert into app.sale_message (sale_id, sender, body, at) values (test.id('ir:s:large'), 'seller', 'Fresh on the sale', now() + interval '1 second');
insert into app.lead_note (lead_id, author, kind, body) values (test.id('ir:lnote'), test.id('staff:ir_ada'), 'text', 'Fresh in a note');
select pg_temp.lead('lnew', 'contact'); update app.lead set created_at = now() where id = test.id('ir:lnew');
select test.eq('a chat, a sale, a note and a new form', (select string_agg(w, ', ' order by w) from unnest(array['Fresh in the chat', 'Fresh on the sale', 'Fresh in a note', 'A question about lnew']) w where exists (select 1 from jsonb_array_elements(pg_temp.rows('ada', jsonb_build_object('q', lower(w)))) r where r ->> 'words' like '%' || w)), 'A question about lnew, Fresh in a note, Fresh in the chat, Fresh on the sale');
select pg_temp.says('ada', 'staff_do', 'lead_claim', jsonb_build_object('id', test.id('ir:lown')));
select test.ok('a lead claimed on Leads is hers in the list at once', pg_temp.in_list('ada', 'lead:' || test.id('ir:lown'), '{"tab":"mine"}'));
update app.chat set owner_id = test.id('staff:ir_ada') where id = test.id('ir:c:lchat'); select app.inbox_minute();
select test.ok('a chat within a minute', pg_temp.in_list('ada', 'chat:' || test.id('ir:c:lchat'), '{"tab":"mine"}'));
create function pg_temp.walk(p_who text, p jsonb) returns jsonb language plpgsql as $$ declare v jsonb := '[]'; x jsonb; f int := 0; begin loop x := pg_temp.door(p_who, 'staff_read', 'inbox', '{"what":"list"}'::jsonb || p || jsonb_build_object('from', f)); v := v || jsonb_build_array(x - 'more') ; exit when not (x ->> 'more')::boolean; f := f + 50; end loop; return v; end $$;
-- more than two hundred that wait, more than two hundred that do not: the steps in which the list is read are crossed
insert into app.lead (name, email, message, source, brand_id, kind, form, status, first_reply_at, created_at, owner_id) select 'Many ' || n, 'many' || n || '@people.example', 'Many words ' || n, 'website', 'buyback', 'contact', 'contact', case when n % 2 = 0 then 'new' else 'contacted' end, case when n % 2 = 1 then now() - interval '1 hour' end, now() - n * interval '7 minutes', case when n % 3 = 0 then test.id('staff:ir_ben') end from generate_series(1, 900) n;
select app.inbox_minute();
create temp table ir_walk as select w, p, pg_temp.walk(w, p) as large, null::jsonb as small from unnest(array['ada', 'root']) w, unnest(array['{"tab":"waiting"}', '{"tab":"all"}', '{"tab":"mine"}', '{"tab":"all","q":"many words"}', '{"tab":"all","q":"many7@people.example"}']::jsonb[]) p;
update app.inbox_sync set ticked_at = null where one; update ir_walk set small = pg_temp.walk(w, p) where true;
select test.eq('page after page it says the same as a small one', (select string_agg(w || ' ' || p || ' ' || (select coalesce(string_agg(i || ':' || coalesce((select 'row ' || o || ' ' || r::text || ' / ' || (small #> array[(i-1)::text, 'rows', (o-1)::text])::text from jsonb_array_elements(x -> 'rows') with ordinality z(r, o) where r is distinct from small #> array[(i-1)::text, 'rows', (o-1)::text] order by o limit 1), (x -> 'counts')::text || ' / ' || (small #> array[(i-1)::text, 'counts'])::text), '; '), '') from (select * from jsonb_array_elements(large) with ordinality y(x, i) where x is distinct from small -> (i-1)::int order by i limit 1) q), ', ') from ir_walk where large is distinct from small), null);
select test.ok('and there are many pages', (select jsonb_array_length(large) >= 12 from ir_walk where w = 'root' and p = '{"tab":"all"}'));
select coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]') as large from test.results r where r.id > :mark \gset
rollback;
select test.ok(r ->> 'name', (r ->> 'passed')::boolean, r ->> 'detail') from jsonb_array_elements(:'large'::jsonb) r;

-- ---- 10. the books: sent, back, sent again
select app.ledger_sweep('{"no_statement": true, "limit": 100000}');
create temp table ir_bank as select coalesce(sum(debit_cents - credit_cents), 0)::bigint as b from app.journal_line where account_code = '1010';
create function pg_temp.sweep() returns void language sql as $$ select app.ledger_sweep('{"no_statement": true}') $$;
create function pg_temp.owed() returns bigint language sql as $$ select coalesce(sum(debit_cents - credit_cents), 0)::bigint from app.journal_line where account_code = '2000' and party_id = test.id('ir:y:one') $$;
create function pg_temp.bank() returns bigint language sql as $$ select coalesce(sum(debit_cents - credit_cents), 0)::bigint from app.journal_line where account_code = '1010' $$;
create function pg_temp.fees() returns bigint language sql as $$ select count(*) from app.journal where source_key like 'payout_fee:' || test.id('ir:pay') || '%' $$;
create function pg_temp.books() returns text language sql as $$ select pg_temp.sweep(); select concat_ws(' ', 'owed', pg_temp.owed(), 'bank', pg_temp.bank() - (select b from ir_bank), 'fees', pg_temp.fees()) $$;
insert into app.payout (id, sale_id, seller_id, kind, amount_cents, method, status) values (test.id('ir:pay'), test.id('ir:s:desk'), test.id('ir:y:one'), 'payout', 20000, 'etransfer', 'approved');
select test.eq('owed', pg_temp.books(), 'owed -20000 bank 0 fees 0');
update app.payout set status = 'sent', sent_at = now() where id = test.id('ir:pay');
select test.eq('sent', pg_temp.books(), 'owed 0 bank -20150 fees 1');
update app.payout set status = 'failed' where id = test.id('ir:pay');
select test.eq('came back: owed again', pg_temp.books(), 'owed -20000 bank -150 fees 1');
update app.payout set status = 'ready' where id = test.id('ir:pay'); update app.payout set status = 'sent', sent_at = now() where id = test.id('ir:pay');
select test.eq('sent again: nothing is owed, and the bank asked its fee twice', pg_temp.books(), 'owed 0 bank -20300 fees 2');
select test.eq('once only', pg_temp.books(), 'owed 0 bank -20300 fees 2');
update app.payout set status = 'failed' where id = test.id('ir:pay'); update app.payout set status = 'ready' where id = test.id('ir:pay'); update app.payout set status = 'sent', sent_at = now() where id = test.id('ir:pay');
select test.eq('back and sent a third time before the books looked', pg_temp.books(), 'owed 0 bank -20450 fees 3');
update app.payout set status = 'failed' where id = test.id('ir:pay');
select test.eq('and back: owed once', pg_temp.books(), 'owed -20000 bank -450 fees 3');
select test.eq('each step has its own entry', (select string_agg(split_part(source_key, ':', 1) || coalesce(nullif(':' || split_part(source_key, ':', 3), ':'), ''), ' ' order by source_key) from app.journal where source_key like 'payout_sent:' || test.id('ir:pay') || '%' or source_key like 'payout_back:' || test.id('ir:pay') || '%'),
  'payout_back payout_back:1 payout_back:2 payout_sent payout_sent:1 payout_sent:2');
insert into app.payout (id, sale_id, seller_id, kind, amount_cents, method, status, sent_at) values (test.id('ir:fix'), test.id('ir:s:desk'), test.id('ir:y:one'), 'correction', 1000, 'etransfer', 'sent', now());
select pg_temp.sweep(); select pg_temp.bank() as b1 \gset
update app.payout set status = 'failed' where id = test.id('ir:fix'); select pg_temp.sweep(); select pg_temp.bank() as b2 \gset
select test.eq('a correction that came back is out of the books', (:b2 - :b1)::bigint, 1000::bigint);
select test.ok('every entry balances', not exists (select 1 from app.journal_line group by journal_id having sum(debit_cents) <> sum(credit_cents)) and not exists (select 1 from app.todo where kind = 'ledger_failed' and done_at is null and detail like '%' || test.id('ir:pay') || '%'));
-- two kinds of entries never share a number: the second would be looked for among the first
select test.eq('each number in the books is one kind of entry', (select string_agg(n || ': ' || k, '; ') from (select x[2] as n, string_agg(distinct x[1], ', ') as k from regexp_matches((select prosrc from pg_proc where proname = 'ledger_sweep' and pronamespace = 'app'::regnamespace), $r$select '([a-z_]+):'[^\n]*?, ([0-9]+)(?: o)?, $r$, 'g') x group by 1 having count(distinct x[1]) > 1) q), null);
