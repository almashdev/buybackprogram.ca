-- 0126: who has a live chat, how long an agent waits, and a visitor who asks for a person after an automatic answer.
select test.suite('chat wait');
select test.mk_staff('cw_ada', 'sales');
create function pg_temp.waits(p_id uuid) returns boolean language sql as $$ select exists (select 1 from app._agent_inbox() i where i.ref like p_id || '@%') $$;
create function pg_temp.chat(p_tag text, p_mins numeric, p_owner uuid default null) returns uuid language sql as $$
  insert into app.chat (id, status, owner_id, created_at, last_at) values (test.id('cw:' || p_tag), 'open', p_owner, now() - make_interval(secs => p_mins * 60), now());
  insert into app.chat_message (chat_id, sender, body, at) values (test.id('cw:' || p_tag), 'visitor', 'Is anybody there?', now() - make_interval(secs => p_mins * 60)) returning chat_id $$;
select test.eq('a new chat is left to people', pg_temp.waits(pg_temp.chat('new', 1)), false);
select test.eq('nobody has it for over 2 minutes: an agent', pg_temp.waits(pg_temp.chat('none', 3)), true);
select test.eq('a colleague has it: not yet', pg_temp.waits(pg_temp.chat('mine', 3, test.id('staff:cw_ada'))), false);
select test.eq('a colleague had it for over 10 minutes: an agent', pg_temp.waits(pg_temp.chat('late', 11, test.id('staff:cw_ada'))), true);
select app.door(test.id('staff:cw_ada'), 'aal2', 'staff_read', 'chat_get', jsonb_build_object('id', test.id('cw:none')));
select test.eq('a colleague opens it: it is theirs for now', pg_temp.waits(test.id('cw:none')), false);
select app.door(test.id('staff:cw_ada'), 'aal2', 'staff_do', 'chat_reply', jsonb_build_object('id', test.id('cw:late'), 'body', 'Hello, I am here.'));
select test.eq('and an answer ends the wait', pg_temp.waits(test.id('cw:late')), false);

-- an automatic answer, then a person is asked for, twice
insert into app.chat_message (chat_id, sender, body, source) values (test.id('cw:new'), 'bot', 'The quote shows its last day.', 'faq');
create function pg_temp.open_reply() returns boolean language sql as $$ select replied_at is null from app.reply_event where channel = 'chat' and ref = test.id('cw:new')::text $$;
select test.eq('the automatic answer closes it', pg_temp.open_reply(), false);
select app.chat_handoff((select token from app.chat where id = test.id('cw:new')), 'asked for a person');
select test.eq('asked for a person: it waits again', pg_temp.open_reply(), true);
select app.door(test.id('staff:cw_ada'), 'aal2', 'staff_do', 'chat_reply', jsonb_build_object('id', test.id('cw:new'), 'body', 'Here I am.'));
select test.eq('the answer of a person closes it', pg_temp.open_reply(), false);
select app.chat_handoff((select token from app.chat where id = test.id('cw:new')), 'asked again');
select test.eq('asked a second time: it waits again', pg_temp.open_reply(), true);
