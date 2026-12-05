-- 0070 Unanswered desk (REQ-068 parity, from CarmaCars 1061 Unanswered): every lead with no first reply and every chat
-- waiting for a person, oldest first, late ones marked. Sales and Admin read it through the door. The lead target is the
-- lead's own first_reply_due_at; a chat is late after the setting chat_late_minutes (default 10).
insert into app.setting (key, value, label, grp, is_public) values ('chat_late_minutes', '10'::jsonb, 'A waiting chat is late after (minutes)', 'Sales', false) on conflict (key) do nothing;

create function app.unanswered_list(p jsonb) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object(
    'late_after_chat_minutes', app.setting_num('chat_late_minutes', 10)::integer,
    'rows', coalesce((select jsonb_agg(r order by r ->> 'waiting_since') from (
      select jsonb_build_object('kind', 'lead', 'id', l.id, 'name', coalesce(nullif(l.name, ''), 'Seller'), 'preview', left(l.message, 140),
        'waiting_since', l.created_at, 'minutes', greatest(0, floor(extract(epoch from now() - l.created_at) / 60))::integer,
        'late', coalesce(l.first_reply_due_at < now(), false), 'has_phone', l.phone is not null, 'url', '/staff/leads/' || l.id) as r
        from app.lead l where l.status = 'new' and l.first_reply_at is null
      union all
      select jsonb_build_object('kind', 'chat', 'id', c.id, 'name', 'Chat visitor',
        'preview', (select left(body, 140) from app.chat_message where chat_id = c.id and sender = 'visitor' order by id desc limit 1),
        'waiting_since', c.waiting_since, 'minutes', greatest(0, floor(extract(epoch from now() - c.waiting_since) / 60))::integer,
        'late', c.waiting_since < now() - make_interval(mins => app.setting_num('chat_late_minutes', 10)::integer), 'has_phone', false, 'url', '/staff/chats/' || c.id)
        from app.chat c where c.status = 'waiting' and c.waiting_since is not null
    ) x limit 300), '[]'::jsonb)) $$;
revoke all on function app.unanswered_list(jsonb) from public, anon, authenticated;
insert into app.door_route (route, fn, roles, refusal) values
  ('staff_read:unanswered_list', 'app.unanswered_list', array['sales'], 'This is for Sales and administrators.');
update app.schema_marker set version = 70, applied_at = now();
