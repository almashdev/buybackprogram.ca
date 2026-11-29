-- BuyBack 0034 (release 3, part 2): live chat with table-price answers, the hand-off to staff, the AI budget by feature, and site search.
-- Ported from CarmaCars 0370_live_chat_ai_autoclose, 2110_r36x_auto_replies, the AI budget by feature and
-- 0561_site_search. Changed: a price is answered only from the price table, by the database itself (no model writes a
-- number); the language model, when one is connected, may only word an answer from the FAQ it is given, inside a daily
-- allowance, and anything else goes to a person.

create table app.chat (
  id         uuid primary key default gen_random_uuid(),
  token      text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  visitor    text,
  email      text,
  status     text not null default 'open' check (status in ('open', 'waiting', 'closed')),
  owner_id   uuid references app.staff (id) on delete set null,
  lead_id    uuid references app.lead (id) on delete set null,
  path       text,
  created_at timestamptz not null default now(),
  last_at    timestamptz not null default now(),
  waiting_since timestamptz,
  closed_at  timestamptz
);
create index chat_owner on app.chat (owner_id);
create index chat_lead on app.chat (lead_id);
create index chat_status on app.chat (status, last_at desc);
create index chat_visitor on app.chat (visitor, created_at desc);
create table app.chat_message (
  id       bigint generated always as identity primary key,
  chat_id  uuid not null references app.chat (id) on delete cascade,
  sender   text not null check (sender in ('visitor', 'bot', 'staff')),
  staff_id uuid references app.staff (id) on delete set null,
  body     text not null check (length(body) between 1 and 2000),
  source   text,
  at       timestamptz not null default now()
);
create index chat_message_chat on app.chat_message (chat_id, id);
create index chat_message_staff on app.chat_message (staff_id);
-- What the model may spend, by feature and day. The cap is checked before every call; at the cap the feature is paused.
create table app.ai_usage (
  day        date not null,
  feature    text not null,
  calls      integer not null default 0,
  refused    integer not null default 0,
  tokens_in  integer not null default 0,
  tokens_out integer not null default 0,
  micro_cents bigint not null default 0,
  primary key (day, feature)
);
insert into app.setting (key, value, label, grp, is_public) values
  ('chat_enabled', 'true', 'Show the chat on public pages', 'chat', true),
  ('chat_greeting', '"Hi. Ask me what your device is worth, or anything about selling it."', 'First line of the chat', 'chat', true),
  ('ai_enabled', 'true', 'Let the language model word FAQ answers in chat (prices always come from the price table)', 'chat', false),
  ('ai_daily_cents', '200', 'Most the language model may cost in one day, in cents, for each feature', 'chat', false),
  ('chat_close_hours', '24', 'Hours without a message before a chat closes by itself', 'chat', false);
insert into app.notification_type (code, audience, category, label) values ('staff_chat_waiting', 'staff', 'staff', 'Chat waiting'), ('chat_transcript', 'seller', 'transactional', 'Chat transcript');

create function app.today_toronto() returns date language sql stable set search_path = app as $$ select (now() at time zone 'America/Toronto')::date $$;
-- May the feature call the model now? Counts the refusal when not, so Admin sees how often the cap was hit.
create function app.ai_budget_take(p_feature text) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_cap bigint := (app.setting_num('ai_daily_cents', 200) * 1000000)::bigint; v_used bigint;
begin
  insert into app.ai_usage (day, feature) values (app.today_toronto(), p_feature) on conflict do nothing;
  select micro_cents into v_used from app.ai_usage where day = app.today_toronto() and feature = p_feature for update;
  if not app.setting_bool('ai_enabled', true) or v_used >= v_cap then
    update app.ai_usage set refused = refused + 1 where day = app.today_toronto() and feature = p_feature;
    return jsonb_build_object('ok', false, 'paused', true, 'reason', case when app.setting_bool('ai_enabled', true) then 'daily allowance used' else 'switched off' end);
  end if;
  return jsonb_build_object('ok', true, 'left_micro_cents', v_cap - v_used);
end $$;
create function app.ai_usage_add(p_feature text, p_in integer, p_out integer, p_micro_cents bigint) returns void language sql security definer set search_path = app, pg_temp as $$
  insert into app.ai_usage (day, feature, calls, tokens_in, tokens_out, micro_cents) values (app.today_toronto(), p_feature, 1, greatest(p_in, 0), greatest(p_out, 0), greatest(p_micro_cents, 0))
  on conflict (day, feature) do update set calls = app.ai_usage.calls + 1, tokens_in = app.ai_usage.tokens_in + excluded.tokens_in, tokens_out = app.ai_usage.tokens_out + excluded.tokens_out, micro_cents = app.ai_usage.micro_cents + excluded.micro_cents $$;
create function app.ai_usage_view(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('cap_cents', app.setting_num('ai_daily_cents', 200), 'enabled', app.setting_bool('ai_enabled', true),
    'today', (select coalesce(jsonb_agg(jsonb_build_object('feature', feature, 'calls', calls, 'refused', refused, 'cents', round(micro_cents / 1000000.0, 2), 'paused', micro_cents >= app.setting_num('ai_daily_cents', 200) * 1000000 or not app.setting_bool('ai_enabled', true))), '[]'::jsonb) from app.ai_usage where day = app.today_toronto()),
    'days', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'calls', calls, 'refused', refused, 'cents', cents) order by day desc), '[]'::jsonb) from (select day, sum(calls) calls, sum(refused) refused, round(sum(micro_cents) / 1000000.0, 2) cents from app.ai_usage where day > app.today_toronto() - 30 group by day) d)) $$;

-- The table-price answer to a chat line, or nothing. It finds the model named in the text (the longest name that
-- matches), then the storage and the condition when they are given. Every number in the answer is a current row of
-- the price table; a model with no current price is "ask us", never a guess.
-- Letters and digits only, lower case: 'iPhone 13 Pro' and 'iphone13pro' match.
create function app.norm(p text) returns text language sql immutable set search_path = app as $$ select regexp_replace(lower(coalesce(p, '')), '[^a-z0-9]', '', 'g') $$;
create function app.chat_price_answer(p_text text) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_norm text := ' ' || regexp_replace(lower(p_text), '[^a-z0-9]+', ' ', 'g') || ' '; v_flat text := app.norm(p_text); m app.device_model; v_storage text; v_cond text; v_price integer; v_lo integer; v_hi integer; v_label text;
  v_pricey boolean := v_norm ~ ' (worth|price|pay|paid|much|quote|offer|sell|selling|get for|value|buy) ';
begin
  select x.* into m from app.device_model x where x.active and (v_flat like '%' || app.norm(x.name) || '%' or exists (select 1 from unnest(x.synonyms) y where length(y) >= 4 and v_norm like '% ' || replace(y, '-', ' ') || ' %'))
  order by length(x.name) desc limit 1;
  if m.id is null then
    if v_pricey and v_norm ~ ' (iphone|ipad|macbook|galaxy|pixel|phone|tablet|laptop|samsung|watch|airpods) ' then
      return jsonb_build_object('kind', 'ask_us', 'handoff', true, 'text', 'I do not have a price for that device online. Tell me the exact model and I will check again, or leave your email address and a person will send you an offer.');
    end if;
    return null;
  end if;
  v_storage := (select m2[1] || case when m2[2] = 'tb' then 'TB' else 'GB' end from regexp_match(v_norm, ' ([0-9]{1,4}) ?(gb|tb|g) ') m2);
  v_cond := case when v_norm ~ ' (cracked|broken|smashed|damaged|not working|dead) ' then 'broken' when v_norm ~ ' (like new|mint|perfect|flawless) ' then 'like-new' when v_norm ~ ' (fair|worn|scratched|scratches) ' then 'fair' when v_norm ~ ' (good) ' then 'good' end;
  select min(pc.price_cents), max(pc.price_cents) into v_lo, v_hi from app.device_price dp, app.price_current(dp.model_id, dp.storage, dp.condition) pc
  where dp.model_id = m.id and (v_storage is null or dp.storage = v_storage) and (v_cond is null or dp.condition = v_cond) and pc.price_cents is not null;
  if v_lo is null then
    return jsonb_build_object('kind', 'ask_us', 'handoff', true, 'model', m.slug, 'text', 'We buy the ' || m.name || ', but I do not have a current price for ' || coalesce(nullif(concat_ws(', ', v_storage, (select label from app.condition_grade where id = v_cond)), ''), 'it') || ' online. Leave your email address and a person will send you an offer.');
  end if;
  select label into v_label from app.condition_grade where id = v_cond;
  if v_lo = v_hi then
    return jsonb_build_object('kind', 'price', 'handoff', false, 'model', m.slug, 'price_cents', v_lo, 'text', 'Our current price for the ' || m.name || coalesce(', ' || v_storage, '') || coalesce(', ' || lower(v_label), '') || ' is ' || app.money(v_lo)
      || '. It is held for ' || app.setting_num('quote_valid_days', 7)::integer || ' days once you get your quote, and we confirm it when we inspect the device.', 'link', '/worth/' || m.slug);
  end if;
  return jsonb_build_object('kind', 'range', 'handoff', false, 'model', m.slug, 'low_cents', v_lo, 'high_cents', v_hi, 'text', 'For the ' || m.name || coalesce(', ' || v_storage, '') || coalesce(', ' || lower(v_label), '') || ' we pay ' || app.money(v_lo) || ' to ' || app.money(v_hi)
    || ' today, by ' || case when v_storage is null and v_cond is null then 'storage and condition' when v_storage is null then 'storage' else 'condition' end || '. Tell me ' || case when v_storage is null and v_cond is null then 'the storage size and the condition (like new, good, fair, or broken)' when v_storage is null then 'the storage size' else 'the condition (like new, good, fair, or broken)' end
    || ' for the exact price.', 'link', '/worth/' || m.slug);
end $$;

-- One line from a visitor. Answers a price from the table at once. Anything else is given back to the server as
-- "needs_ai" with the FAQ the model may use; the server then calls app.chat_bot_say or app.chat_handoff.
create function app.chat_send(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.chat; v_body text := left(trim(coalesce(p ->> 'body', '')), 1000); a jsonb; v_email text := (regexp_match(lower(v_body), '([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})'))[1];
begin
  if not app.setting_bool('chat_enabled', true) then raise exception 'Chat is closed right now. Use the contact form and we will reply by email.' using errcode = 'P0001'; end if;
  if length(v_body) < 1 then raise exception 'Type your message.' using errcode = 'P0001'; end if;
  select * into c from app.chat where token = p ->> 'token' and status <> 'closed' for update;
  if c.id is null then
    insert into app.chat (visitor, path) values (left(p ->> 'visitor', 64), left(p ->> 'path', 300)) returning * into c;
  end if;
  if (select count(*) from app.chat_message where chat_id = c.id and sender = 'visitor' and at > now() - interval '10 minutes') >= 20 then raise exception 'That is a lot of messages at once. Give us a moment to answer.' using errcode = 'P0001'; end if;
  insert into app.chat_message (chat_id, sender, body) values (c.id, 'visitor', v_body);
  update app.chat set last_at = now() where id = c.id;
  if v_email is not null and c.email is null then
    update app.chat set email = v_email where id = c.id returning * into c;
    if c.lead_id is null then
      insert into app.lead (email, source, brand_id, kind, form, visitor, message, intent_score, intent_level, first_reply_due_at, next_step, path)
      values (v_email, 'chat', 'buyback', 'chat', 'chat', c.visitor, left((select string_agg(body, ' / ' order by id) from app.chat_message where chat_id = c.id and sender = 'visitor'), 2000), 35, 'warm',
        now() + make_interval(mins => app.setting_num('first_reply_minutes', 120)::integer), 'Asked in chat: reply by email', c.path) returning id into c.lead_id;
      update app.chat set lead_id = c.lead_id where id = c.id;
      insert into app.contact_consent (email, brand_id, channel, status, basis) values (v_email, 'buyback', 'email', 'granted', 'implied');
      perform app.live_bump(array['leads']);
    end if;
    if c.status = 'waiting' then
      insert into app.chat_message (chat_id, sender, body, source) values (c.id, 'bot', 'Thank you. A person will reply to ' || v_email || ' ' || app.setting_text('reply_time_text', 'soon') || '.', 'rule');
      perform app.live_bump(array['chats']);
      return jsonb_build_object('ok', true, 'token', c.token, 'needs_ai', false);
    end if;
  end if;
  if c.status = 'waiting' or c.owner_id is not null then perform app.live_bump(array['chats']); return jsonb_build_object('ok', true, 'token', c.token, 'needs_ai', false); end if;
  a := app.chat_price_answer(v_body);
  if a is not null then
    insert into app.chat_message (chat_id, sender, body, source) values (c.id, 'bot', a ->> 'text', 'price_table');
    if (a ->> 'handoff')::boolean then perform app.chat_handoff(c.token, null); end if;
    perform app.live_bump(array['chats']);
    return jsonb_build_object('ok', true, 'token', c.token, 'needs_ai', false, 'answer', a);
  end if;
  return jsonb_build_object('ok', true, 'token', c.token, 'needs_ai', true,
    'faq', (select coalesce(jsonb_agg(jsonb_build_object('q', title, 'a', body ->> 'a', 'keywords', body -> 'keywords')), '[]'::jsonb) from app.call_script where brand_id = 'buyback' and kind = 'faq'),
    'facts', jsonb_build_object('payout_methods', app.payout_methods_text(), 'payout_time', app.setting_text('payout_time_text', ''), 'reply_time', app.setting_text('reply_time_text', ''), 'quote_valid_days', app.setting_num('quote_valid_days', 7), 'return_days', app.setting_num('return_days', 7)));
end $$;
create function app.chat_bot_say(p_token text, p_body text, p_source text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid;
begin
  select id into v from app.chat where token = p_token and status <> 'closed';
  if v is null then return; end if;
  -- a model's words never carry a price: a dollar figure that the price table did not write is dropped and a person takes over
  if p_source = 'ai' and p_body ~ '\$\s?[0-9]' then perform app.chat_handoff(p_token, 'the model wrote a price'); return; end if;
  insert into app.chat_message (chat_id, sender, body, source) values (v, 'bot', left(trim(p_body), 2000), p_source);
  update app.chat set last_at = now() where id = v;
  perform app.live_bump(array['chats']);
end $$;
-- Hand the chat to a person: the visitor is told and asked for an email address; Sales get the alert and a to-do.
create function app.chat_handoff(p_token text, p_why text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.chat;
begin
  select * into c from app.chat where token = p_token and status = 'open' for update;
  if c.id is null then return; end if;
  update app.chat set status = 'waiting', waiting_since = now(), last_at = now() where id = c.id;
  if not exists (select 1 from app.chat_message where chat_id = c.id and source = 'handoff') then
    insert into app.chat_message (chat_id, sender, body, source) values (c.id, 'bot', case when c.email is null then 'I am passing this to a person on our team. Leave your email address here and we reply ' || app.setting_text('reply_time_text', 'soon') || ', even if you close this page.'
      else 'I am passing this to a person on our team. We reply ' || app.setting_text('reply_time_text', 'soon') || '.' end, 'handoff');
  end if;
  perform app.notify_staff('staff_chat_waiting', array['sales'], jsonb_build_object('chat_id', c.id, 'first_line', left((select body from app.chat_message where chat_id = c.id and sender = 'visitor' order by id limit 1), 200), 'why', coalesce(p_why, 'needs a person')), 'A chat is waiting for a person', '/staff/chats/' || c.id, 'urgent', 'chat-waiting:' || c.id);
  insert into app.todo (title, due, priority, source, kind, role, url) values ('Answer a waiting chat', app.today_toronto(), 1, 'sale_chat:' || c.id, 'chat', 'sales', '/staff/chats/' || c.id) on conflict do nothing;
  perform app.live_bump(array['chats', 'todos']);
end $$;
-- What the visitor's chat window shows.
create function app.chat_view(p_token text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('status', c.status, 'has_email', c.email is not null, 'messages', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'sender', m.sender, 'body', m.body, 'at', m.at, 'name', case when m.sender = 'staff' then app.first_name((select name from app.staff where id = m.staff_id)) end) order by m.id), '[]'::jsonb)
    from app.chat_message m where m.chat_id = c.id)) from app.chat c where c.token = p_token and length(p_token) >= 32 $$;
create function app.chats_list(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'status', c.status, 'created_at', c.created_at, 'last_at', c.last_at, 'waiting_since', c.waiting_since, 'has_email', c.email is not null, 'owner_name', (select name from app.staff where id = c.owner_id),
      'first_line', (select left(body, 140) from app.chat_message where chat_id = c.id and sender = 'visitor' order by id limit 1), 'messages', (select count(*) from app.chat_message where chat_id = c.id), 'path', c.path) order by (c.status = 'waiting') desc, c.last_at desc), '[]'::jsonb)
      from (select * from app.chat where status <> 'closed' or closed_at > now() - interval '7 days' order by last_at desc limit 200) c),
    'waiting', (select count(*) from app.chat where status = 'waiting'),
    'answered_by', (select jsonb_build_object('price_table', count(*) filter (where source = 'price_table'), 'ai', count(*) filter (where source = 'ai'), 'faq', count(*) filter (where source = 'faq'), 'staff', count(*) filter (where sender = 'staff')) from app.chat_message where at > now() - interval '30 days' and sender <> 'visitor')) $$;
create function app.chat_get(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('id', c.id, 'status', c.status, 'email', c.email, 'lead_id', c.lead_id, 'path', c.path, 'visitor', c.visitor, 'created_at', c.created_at, 'owner_name', (select name from app.staff where id = c.owner_id),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'sender', m.sender, 'body', m.body, 'at', m.at, 'source', m.source, 'staff', (select name from app.staff where id = m.staff_id)) order by m.id), '[]'::jsonb) from app.chat_message m where m.chat_id = c.id))
  from app.chat c where c.id = (p ->> 'id')::uuid $$;
create function app.chat_reply(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.chat;
begin
  select * into c from app.chat where id = (p ->> 'id')::uuid for update;
  if c.id is null or c.status = 'closed' then raise exception 'That chat is closed.' using errcode = 'P0001'; end if;
  if coalesce(length(trim(p ->> 'body')), 0) < 1 then raise exception 'Type your reply.' using errcode = 'P0001'; end if;
  insert into app.chat_message (chat_id, sender, staff_id, body) values (c.id, 'staff', app.staff_now(), left(trim(p ->> 'body'), 2000));
  update app.chat set status = 'open', owner_id = coalesce(owner_id, app.staff_now()), waiting_since = null, last_at = now() where id = c.id;
  update app.todo set done_at = now() where source = 'sale_chat:' || c.id and done_at is null;
  perform app.live_bump(array['chats', 'todos']);
  return jsonb_build_object('ok', true);
end $$;
-- Close a chat (staff, or by itself after the quiet hours set). A visitor who left an email gets the transcript.
create function app.chat_close_one(p_id uuid) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.chat;
begin
  update app.chat set status = 'closed', closed_at = now() where id = p_id and status <> 'closed' returning * into c;
  if c.id is null then return; end if;
  update app.todo set done_at = now() where source = 'sale_chat:' || c.id and done_at is null;
  if c.email is not null then
    perform app.notify('chat_transcript', c.email, jsonb_build_object('lines', (select jsonb_agg(jsonb_build_object('who', case m.sender when 'visitor' then 'You' when 'staff' then app.first_name((select name from app.staff where id = m.staff_id)) else 'BuyBack Program' end, 'text', m.body) order by m.id) from app.chat_message m where m.chat_id = c.id)), 'chat-transcript:' || c.id);
  end if;
end $$;
create function app.chat_close(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin perform app.chat_close_one((p ->> 'id')::uuid); perform app.live_bump(array['chats', 'todos']); return jsonb_build_object('ok', true); end $$;
create function app.chats_tick() returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare r record; n integer := 0;
begin
  for r in select id from app.chat where status = 'open' and last_at < now() - make_interval(hours => greatest(app.setting_num('chat_close_hours', 24)::integer, 1)) limit 100 loop perform app.chat_close_one(r.id); n := n + 1; end loop;
  delete from app.chat where closed_at < now() - interval '13 months';
  return n;
end $$;

do $$
declare t text;
begin
  foreach t in array array['chat', 'chat_message', 'ai_usage'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;


create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
insert into app.setting (key, value, label, grp, is_public) values
  ('ai_model', '"claude-haiku-4-5"', 'Language model that words chat answers (a cheaper model keeps the daily allowance longer)', 'chat', false);
-- The door: chats are for Sales and Admin; the AI usage page is Admin's.
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$  if (p_name like 'review%' or p_name like 'bonus%')$o$,
  $n$  if (p_name like 'review%' or p_name like 'bonus%' or p_name like 'chat%') and v_role not in ('admin', 'sales') then raise exception 'This is for Sales and administrators.' using errcode = '42501'; end if;
  if (p_name like 'review%' or p_name like 'bonus%')$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$    when 'staff_read:reviews_list' then return app.reviews_list(p);$o$,
  $n$    when 'staff_read:reviews_list' then return app.reviews_list(p);
    when 'staff_read:chats_list' then return app.chats_list(p);
    when 'staff_read:chat_get' then return app.chat_get(p);
    when 'staff_do:chat_reply' then return app.chat_reply(p);
    when 'staff_do:chat_close' then return app.chat_close(p);
    when 'admin_read:ai_usage' then return app.ai_usage_view(p);$n$);
-- The notice for a closed chat's transcript in the account.
update app.notification_type set notice_title = 'Your chat with us', notice_body = 'A copy of your chat is in your email.', notice_link = '/account' where code = 'chat_transcript';
do $$
declare f record;
begin
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app'
    and p.proname in ('norm', 'today_toronto', 'ai_budget_take', 'ai_usage_add', 'ai_usage_view', 'chat_price_answer', 'chat_send', 'chat_bot_say', 'chat_handoff', 'chat_view', 'chats_list', 'chat_get', 'chat_reply', 'chat_close_one', 'chat_close', 'chats_tick') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;
grant execute on function app.chat_send(jsonb), app.chat_view(text), app.chat_bot_say(text, text, text), app.chat_handoff(text, text), app.ai_budget_take(text), app.ai_usage_add(text, integer, integer, bigint), app.chats_tick() to service_role;
update app.schema_marker set version = 34, applied_at = now();
