-- 0103: two people of Sales, one opens a waiting chat, the menus of both drop and it still waits; an alert opened on one device is
-- read on the other, for that person only.
select test.suite('alert seen');
select test.mk_staff('seen_ada', 'sales'); select test.mk_staff('seen_sam', 'sales');
create function pg_temp.door(p_who text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', 'staff_read', p_name, p) $$;
create function pg_temp.menus() returns text language sql as $$ select concat_ws(' ', pg_temp.door('seen_ada', 'today') ->> 'alerts_unread', pg_temp.door('seen_sam', 'today') ->> 'alerts_unread') $$;
select test.eq('nothing yet', pg_temp.menus(), '0 0');
select app.chat_send('{"visitor": "chat-visitor-103", "body": "Please let me talk to a person"}') ->> 'token' as tok \gset
select app.chat_handoff(:'tok', 'asked for a person');
select id as cid from app.chat where token = :'tok' \gset
select test.eq('it waits: an alert each', pg_temp.menus(), '1 1');
select pg_temp.door('seen_ada', 'chat_get', jsonb_build_object('id', :'cid'));
select test.eq('Ada opens it: nobody''s menu counts it', pg_temp.menus(), '0 0');
select test.eq('it still waits, and the To do stays open', (select x ->> 'status' from jsonb_array_elements(pg_temp.door('seen_sam', 'chats_list') -> 'rows') x where x ->> 'id' = :'cid') || ' ' || (select count(*) from app.todo where source = 'sale_chat:' || :'cid' and done_at is null), 'waiting 1');
select app.chat_send(jsonb_build_object('token', :'tok', 'visitor', 'chat-visitor-103', 'body', 'Hello?'));
select test.eq('the visitor writes again: it counts for both, once', pg_temp.menus(), '1 1');
select pg_temp.door('seen_sam', 'chat_get', jsonb_build_object('id', :'cid'));
select test.eq('and Sam opens it: gone for both', pg_temp.menus(), '0 0');
insert into app.alert (staff_id, code, tier, title, body, url, grp) select test.id('staff:' || x), 'test_103', 'normal', 'A lead', 'x', '/staff/leads/00000000-0000-4000-8000-0000000103aa', 'test' from unnest(array['seen_ada', 'seen_sam']) x;
select test.eq('Ada opens the page on her phone', app.alert_seen(test.id('staff:seen_ada'), null, '/staff/leads/00000000-0000-4000-8000-0000000103aa'), 1);
select test.eq('it is read on her computer, and Sam still has his', pg_temp.menus(), '0 1');
