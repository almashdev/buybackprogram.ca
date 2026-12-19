-- 0082 REQ-108: a visitor's late chat message opens one To do; a staff reply closes it as a person; the matrix has the chat row.
select test.suite('48 reply watch');
insert into app.chat (id) values (test.id('chat:rw'));
insert into app.chat_message (chat_id, sender, body, at) values (test.id('chat:rw'), 'visitor', 'Do you buy a cracked iPhone 12?', now() - interval '15 minutes');
select test.eq('the late chat message opens a To do', app.reply_watch(), 1);
select test.eq('a second watch opens none', app.reply_watch(), 0);
insert into app.chat_message (chat_id, sender, body) values (test.id('chat:rw'), 'staff', 'Yes, we do.');
select test.eq('a staff reply sets replied_by to person', (select replied_by from app.reply_event where ref = test.id('chat:rw')::text), 'person');
select test.eq('the matrix shows the chat row', (select x ->> 'label' from jsonb_array_elements(app.reply_channel_matrix()) x where x ->> 'channel' = 'chat'), 'Live chat');
insert into app.chat (id) values (test.id('chat:rw2'));
insert into app.chat_message (chat_id, sender, body, at) values (test.id('chat:rw2'), 'visitor', 'Can a person call me?', now() - interval '15 minutes');
insert into app.chat_message (chat_id, sender, body, source) values (test.id('chat:rw2'), 'bot', 'I am passing this to a person on our team.', 'handoff');
select test.eq('the bot hand-off line leaves the message waiting', (select replied_at is null from app.reply_event where ref = test.id('chat:rw2')::text), true);
