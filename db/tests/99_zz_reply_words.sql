-- REQ-141: the To do for a waiting chat holds the person's last words and opens that chat.
select test.suite('words of a waiting chat');
insert into app.chat (id) values ('00000000-0000-4000-8000-0000000141c1');
insert into app.chat_message (chat_id, sender, body) values ('00000000-0000-4000-8000-0000000141c1', 'visitor', 'Hello'), ('00000000-0000-4000-8000-0000000141c1', 'visitor', E'Is it\n  open today?');
update app.reply_event set received_at = now() - interval '3 hours' where ref = '00000000-0000-4000-8000-0000000141c1';
select app.reply_watch();
select test.eq('it opens the chat itself', (select url from app.todo where source = 'reply_unanswered:chat:00000000-0000-4000-8000-0000000141c1' and done_at is null), '/staff/inbox?c=chat:00000000-0000-4000-8000-0000000141c1');
select test.eq('it says their last messages, oldest first', (select detail from app.todo where source = 'reply_unanswered:chat:00000000-0000-4000-8000-0000000141c1' and done_at is null), 'They wrote: Hello / Is it open today?');
insert into app.chat_message (chat_id, sender, body) values ('00000000-0000-4000-8000-0000000141c1', 'visitor', repeat('long ', 100));
select app.reply_watch();
select test.eq('a newer, long message joins them, cut short', (select length(detail) || right(detail, 3) from app.todo where source = 'reply_unanswered:chat:00000000-0000-4000-8000-0000000141c1' and done_at is null), '160...');
select test.eq('nothing is written again without a change', app.reply_todo_words(), 0);
select test.eq('visitors cannot call it', has_function_privilege('anon', 'app.reply_todo_words()', 'execute'), false);
-- 0181: "hello?" after a question does not hide the question
insert into app.chat (id) values ('00000000-0000-4000-8000-0000000141c2');
insert into app.chat_message (chat_id, sender, body) select '00000000-0000-4000-8000-0000000141c2', 'visitor', b from unnest(array['First', 'Do you take a cracked iPad?', 'It still works', 'hello?']) with ordinality x(b, o) order by o;
update app.reply_event set received_at = now() - interval '3 hours' where ref = '00000000-0000-4000-8000-0000000141c2';
select app.reply_watch();
select test.eq('the last three, and not a fourth', (select detail from app.todo where source = 'reply_unanswered:chat:00000000-0000-4000-8000-0000000141c2' and done_at is null), 'They wrote: Do you take a cracked iPad? / It still works / hello?');
-- 0190: two long ones before it do not push the newest off the end
insert into app.chat (id) values ('00000000-0000-4000-8000-0000000141c3');
insert into app.chat_message (chat_id, sender, body) select '00000000-0000-4000-8000-0000000141c3', 'visitor', b from unnest(array[repeat('a', 400), repeat('b', 400), 'Can you call me today?']) with ordinality x(b, o) order by o;
update app.reply_event set received_at = now() - interval '3 hours' where ref = '00000000-0000-4000-8000-0000000141c3';
select app.reply_watch();
select test.eq('each long message is cut, and the newest stays whole', (select detail from app.todo where source = 'reply_unanswered:chat:00000000-0000-4000-8000-0000000141c3' and done_at is null), 'They wrote: ' || repeat('a', 117) || '... / ' || repeat('b', 117) || '... / Can you call me today?');
