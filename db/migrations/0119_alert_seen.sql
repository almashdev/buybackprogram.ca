-- 0119 (almash REQ-112): a number goes away once the thing is opened. One staff member opens a waiting chat and its alerts are read for
-- everybody; an alert is read for its person when they open it or the page it points at. Test: db/tests/99_zz_alert_seen.sql.
-- From here to the next numbered part: @almash/kit sql/alert-seen.sql.tmpl.
-- A number goes away once the thing is opened (kit alerts and chat, REQ-112; reference platform REQ-1372). Apply after
-- alerts.sql.tmpl, and after chat.sql.tmpl and chat-waiting.sql.tmpl when the business has them.
-- Placeholders: app.staff, s.active (as chat.sql.tmpl).
--   1. A customer's conversation that any staff member opens counts for nobody, and its alerts are read for everybody, until the
--      customer writes again. It still says it waits until somebody replies (needs_reply, status waiting, the reply watch).
--   2. An alert is one person's: opening it, or the page it points at, reads it for that person on every device (app.alert_seen).
--   3. app.chat_unread is the number a menu or an app shows on Live chat: chats that need a person with something nobody opened.
--   A role agent that reads a chat for its work opens nothing. A To do is untouched: it counts until it is done.
-- A business with its own messages calls app.alert_seen_all(<the conversation's id>) where staff open one.

create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- True when the page at p_path is the one the alert points at. A record named in the alert's address (?lead=, ?c=) must be open
-- too; a tab of the same page need not be. The Alerts page itself reads nothing.
create or replace function app.alert_points_at(p_url text, p_path text) returns boolean
language sql immutable set search_path = app, pg_temp as $$
  with v as (select split_part(replace(replace(coalesce(p_path, ''), '%3A', ':'), '%3a', ':'), '#', 1) as path),
  w as (select rtrim(split_part(path, '?', 1), '/') as base, '&' || split_part(path, '?', 2) || '&' as query from v)
  select w.base ~ '^/(staff|admin)(/|$)' and w.base !~ '^/(staff|admin)/alerts(/|$)'
     and rtrim(split_part(split_part(p_url, '#', 1), '?', 1), '/') = w.base
     and not exists (select 1 from regexp_split_to_table(split_part(split_part(p_url, '#', 1), '?', 2), '&') kv
           where kv <> '' and split_part(kv, '=', 1) not in ('tab', 'do', 'f') and position('&' || kv || '&' in w.query) = 0)
  from w $$;

-- One person's own alerts: the ones they opened (p_ids) or those that point at the page they are on (p_path). Not an audited
-- write: it changes only what that person has seen. Returns how many became read.
create or replace function app.alert_seen(p_staff uuid, p_ids uuid[] default null, p_path text default null) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer;
begin
  if not exists (select 1 from app.staff s where s.id = p_staff and s.active) then raise exception 'You do not have access.' using errcode = '42501'; end if;
  update app.alert set read_at = now()
   where staff_id = p_staff and read_at is null and (id = any(p_ids) or app.alert_points_at(url, p_path));
  get diagnostics n = row_count;
  if n > 0 then perform app.live_bump(array['alerts']); end if;
  return n;
end $$;

-- A customer's conversation was opened: every person's alerts that name it are read. p_key is the conversation's id.
create or replace function app.alert_seen_all(p_key text) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return 0; end if;
  update app.alert set read_at = now() where read_at is null and position(p_key in url) > 0;
  get diagnostics n = row_count;
  if n > 0 then perform app.live_bump(array['alerts']); end if;
  return n;
end $$;

revoke all on function app.alert_points_at(text, text), app.alert_seen(uuid, uuid[], text), app.alert_seen_all(text) from public, anon, authenticated;
grant execute on function app.alert_points_at(text, text), app.alert_seen(uuid, uuid[], text), app.alert_seen_all(text) to service_role;

do $chat$ begin
  if to_regprocedure('app.chat_thread(uuid, jsonb)') is null then return; end if;

  -- what nobody opened yet in a chat that needs a person: the visitor's messages, or the hand-over itself when they wrote none
  execute $f$create function app.chat_unread_of(p_conv uuid) returns integer
  language sql stable security definer set search_path = app, pg_temp as $$
    select case when c.status in ('waiting', 'human') then
        greatest(count(*) filter (where m.sender = 'visitor'), least(count(*) filter (where m.meta ? 'handoff'), 1))::integer else 0 end
      from app.chat_conversation c left join app.chat_message m on m.conversation_id = c.id and m.id > c.staff_read_id
     where c.id = p_conv group by c.status $$ $f$;
  execute $f$create function app.chat_unread() returns integer
  language sql stable security definer set search_path = app, pg_temp as $$
    select count(*)::integer from app.chat_conversation c where c.status in ('waiting', 'human') and app.chat_unread_of(c.id) > 0 $$ $f$;
  revoke all on function app.chat_unread_of(uuid), app.chat_unread() from public, anon, authenticated;
  grant execute on function app.chat_unread_of(uuid), app.chat_unread() to service_role;

  -- the list and the menu say the same: a chat the assistant is answering, or a closed one, has no number
  perform pg_temp.patch_fn('app.chat_inbox(uuid, jsonb)'::regprocedure,
    $o$(select count(*)::int from app.chat_message m where m.conversation_id = c.id and m.sender = 'visitor' and m.id > c.staff_read_id)$o$,
    $n$app.chat_unread_of(c.id)$n$);
  perform pg_temp.patch_fn('app.chat_counts(uuid)'::regprocedure,
    $o$return jsonb_build_object('waiting',$o$, $n$return jsonb_build_object('unread', app.chat_unread(), 'waiting',$n$);
  perform pg_temp.patch_fn('app.chat_thread(uuid, jsonb)'::regprocedure,
    $o$  update app.chat_conversation set staff_read_id = greatest(staff_read_id, coalesce(v_max, 0)) where id = c.id;$o$,
    $n$  if coalesce(v_max, 0) > c.staff_read_id and not exists (select 1 from app.staff s where s.id = p_by and to_jsonb(s) ->> 'email' like '%agents.invalid') then
    update app.chat_conversation set staff_read_id = greatest(staff_read_id, v_max) where id = c.id;
    perform app.alert_seen_all(c.id::text);
    perform app.live_bump(array['messages', 'alerts']);
  end if;$n$);

  -- the visitor writes again before anybody answered: it counts again, for everybody while it waits, else for the person who took it
  perform pg_temp.patch_fn('app.chat_visitor_message(text, text)'::regprocedure,
    $o$visitor_typing_at = null where id = c.id;
$o$, $n$visitor_typing_at = null where id = c.id;
  if c.status in ('waiting', 'human') then
    update app.alert set read_at = null where code = 'chat_waiting' and read_at is not null and position(c.id::text in url) > 0 and (c.status = 'waiting' or staff_id = c.assigned_to);
    if found then perform app.live_bump(array['alerts']); end if;
  end if;
$n$);

  -- alerts of chats a person opened before this, or that are over, no longer count
  update app.alert a set read_at = now() from app.chat_conversation c
   where a.read_at is null and a.code = 'chat_waiting' and position(c.id::text in a.url) > 0 and app.chat_unread_of(c.id) = 0;
end $chat$;

-- 2. BuyBack has its own chats: opening one reads the alerts of it for everybody. It waits, in the list and as a To do, until somebody answers.
create or replace function app.chat_get(p jsonb) returns jsonb language sql security definer set search_path = app, pg_temp as $$
  select app.alert_seen_all(p ->> 'id') where not exists (select 1 from app.staff s where s.id = app.staff_now() and s.email like '%agents.invalid');
  select jsonb_build_object('id', c.id, 'status', c.status, 'email', c.email, 'lead_id', c.lead_id, 'path', c.path, 'visitor', c.visitor, 'created_at', c.created_at, 'owner_name', (select name from app.staff where id = c.owner_id),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'sender', m.sender, 'body', m.body, 'at', m.at, 'source', m.source, 'staff', (select name from app.staff where id = m.staff_id)) order by m.id), '[]'::jsonb) from app.chat_message m where m.chat_id = c.id))
  from app.chat c where c.id = (p ->> 'id')::uuid $$;
-- the visitor writes again before anybody answered: it counts again, for everybody while it waits, else for the person who took it
select pg_temp.patch_fn('app.chat_send(jsonb)'::regprocedure, $o$  update app.chat set last_at = now() where id = c.id;
$o$, $n$  update app.chat set last_at = now() where id = c.id;
  if c.status = 'waiting' or c.owner_id is not null then
    update app.alert set read_at = null where url = '/staff/chats/' || c.id and read_at is not null and (c.status = 'waiting' or staff_id = c.owner_id);
    if found then perform app.live_bump(array['alerts']); end if;
  end if;
$n$);
-- the Alerts page always lists every alert the menu counts, however old
select pg_temp.patch_fn('app.alerts_list(jsonb)'::regprocedure, 'where staff_id = app.staff_now() order by created_at desc limit 100)',
  'where staff_id = app.staff_now() order by (read_at is null) desc, created_at desc limit greatest(100, (select count(*) from app.alert where staff_id = app.staff_now() and read_at is null)))');
-- alerts of chats that are over no longer count
update app.alert a set read_at = now() from app.chat c where a.read_at is null and a.url = '/staff/chats/' || c.id and c.status <> 'waiting';

-- ------------------------------------------------------------------ sign-in mail, then customer emails go first, and staff notices never use the whole daily limit
-- A busy day of staff notices used the limit up, and a customer's receipt or payout email then waited until the next day.
insert into app.setting (key, value, label, grp, is_public) values
  ('email_customer_reserve', '100', 'Emails kept back each day for customers, so staff notices and marketing never use the whole daily limit', 'email', false);
select pg_temp.patch_fn('app.outbox_due(integer)'::regprocedure,
  $o$and send_after <= now() order by send_after limit least(p_limit, 100)$o$,
  $n$and send_after <= now() order by (code not in ('account_sign_in_link', 'account_password_reset', 'account_security_notice')), (category <> 'transactional'), send_after limit least(p_limit, 100)$n$);
select pg_temp.patch_fn('app.outbox_due(integer)'::regprocedure,
  $o$'signin_reserve', app.setting_num('email_signin_reserve', 25),$o$,
  $n$'signin_reserve', app.setting_num('email_signin_reserve', 25), 'customer_reserve', app.setting_num('email_customer_reserve', 100),$n$);
update app.schema_marker set version = 119, applied_at = now();
