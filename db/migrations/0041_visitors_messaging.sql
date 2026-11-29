-- Release 3, part 5: messaging, visitors and forms.
--   * Sign-in emails are protected from the daily email limit: other mail stops a set number short of it.
--   * Messenger, Instagram and WhatsApp messages land in Chats beside the website chat (adapter behind env vars, a
--     fake until the keys are set). A price question gets the table price at once; anything else goes to a person,
--     whose answer is sent back through the same app inside its 24-hour window.
--   * Lead intent read from what the person wrote (language model adapter, rules when no model is set), inside the
--     assistant's daily allowance.
--   * Live map: where visitors are now, by the city Cloudflare reports (rounded, no address), with the models each
--     looked at; one-click actions on a visitor who already has a lead.
--   * Phone number box: after a quote, "Prefer a call?" takes a mobile number and puts a call-back lead in the pool.
--   * Greeting by name on the staff home page.
--   * Address lookup: the province from the postal code, the town from our place table, and the street from the
--     address provider while its daily cap allows (then the form keeps working without it).
-- From CarmaCars 0043, 0086, 0113, 0130, 0242, 0280, 0324, 1506 and the Meta messaging adapter, adapted.

create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, grp, is_public) values
  ('email_signin_reserve', '25', 'Emails kept back each day for sign-in links and password emails, so the daily limit never locks a seller out', 'email', false),
  ('meta_messaging_on', 'true', 'Answer Messenger, Instagram and WhatsApp messages in Chats (once the app keys are set on the server)', 'chat', false),
  ('meta_reply_hours', '24', 'Hours after a person''s last message that an answer may still go back through their messaging app', 'chat', false),
  ('intent_ai_on', 'true', 'Read how ready to sell a lead is from what they wrote (inside the assistant''s daily allowance)', 'leads', false),
  ('live_map_minutes', '15', 'Minutes a visitor stays on the live map after their last page', 'leads', false),
  ('phone_box_on', 'true', 'After a quote, offer a call back for a mobile number', 'leads', true),
  ('phone_box_per_day', '3', 'Call-back requests one connection may send in a day', 'leads', false),
  ('maps_lookup_on', 'true', 'Suggest street addresses from the address provider while its daily cap allows', 'site', false);

-- ------------------------------------------------------------------ the email limit keeps room for sign-in mail
select pg_temp.patch_fn('app.outbox_due(integer)'::regprocedure,
  $o$'unsubscribeUrl', unsubscribe_url, 'replyTo', reply_to, 'from', from_address)),$o$,
  $n$'unsubscribeUrl', unsubscribe_url, 'replyTo', reply_to, 'from', from_address, 'signin', code in ('account_sign_in_link', 'account_password_reset', 'account_security_notice'))),$n$);
select pg_temp.patch_fn('app.outbox_due(integer)'::regprocedure,
  $o$'daily_cap', app.setting_num('email_daily_cap', 500),$o$,
  $n$'daily_cap', app.setting_num('email_daily_cap', 500), 'signin_reserve', app.setting_num('email_signin_reserve', 25),$n$);

-- ------------------------------------------------------------------ Messenger, Instagram and WhatsApp in Chats
alter table app.chat add column channel text not null default 'site' check (channel in ('site', 'messenger', 'instagram', 'whatsapp')),
  add column external_id text check (external_id is null or external_id ~ '^[0-9A-Za-z_.:-]{3,80}$'), add column contact_name text check (contact_name is null or length(contact_name) <= 120),
  add column last_in_at timestamptz;
create unique index chat_external on app.chat (channel, external_id) where external_id is not null and status <> 'closed';
create table app.meta_outbox (
  id         uuid primary key default gen_random_uuid(),
  chat_id    uuid not null references app.chat (id) on delete cascade,
  channel    text not null,
  to_id      text not null,
  body       text not null check (length(body) between 1 and 2000),
  status     text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  attempts   integer not null default 0,
  error      text,
  created_at timestamptz not null default now(),
  sent_at    timestamptz
);
create index meta_outbox_chat on app.meta_outbox (chat_id);
create index meta_outbox_due on app.meta_outbox (created_at) where status = 'queued';
create table app.meta_seen (mid text primary key, at timestamptz not null default now());
alter table app.meta_outbox enable row level security; alter table app.meta_seen enable row level security;
revoke all on app.meta_outbox, app.meta_seen from public, anon, authenticated;

-- One message in from a messaging app (the webhook checked the signature). A repeat is ignored.
create function app.meta_inbound(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.chat; v_text text := left(trim(coalesce(p ->> 'text', '')), 2000); v_ans jsonb;
begin
  if not app.setting_bool('meta_messaging_on', true) then return jsonb_build_object('ok', false); end if;
  if p ->> 'channel' not in ('messenger', 'instagram', 'whatsapp') or coalesce(p ->> 'from', '') !~ '^[0-9A-Za-z_.:-]{3,80}$' then raise exception 'Unknown sender.' using errcode = 'P0001'; end if;
  if p ->> 'mid' is not null then
    insert into app.meta_seen (mid) values (left(p ->> 'mid', 200)) on conflict do nothing;
    if not found then return jsonb_build_object('ok', true, 'repeat', true); end if;
  end if;
  if v_text = '' then v_text := '(a photo or a file, open the app to see it)'; end if;
  select * into c from app.chat where channel = p ->> 'channel' and external_id = p ->> 'from' and status <> 'closed' for update;
  if c.id is null then
    insert into app.chat (channel, external_id, contact_name, status, path) values (p ->> 'channel', p ->> 'from', nullif(left(trim(p ->> 'name'), 120), ''), 'open', null) returning * into c;
  end if;
  insert into app.chat_message (chat_id, sender, body) values (c.id, 'visitor', v_text);
  update app.chat set last_at = now(), last_in_at = now(), contact_name = coalesce(contact_name, nullif(left(trim(p ->> 'name'), 120), '')) where id = c.id;
  v_ans := app.chat_price_answer(v_text);
  if v_ans is not null and not (v_ans ->> 'handoff')::boolean then
    insert into app.chat_message (chat_id, sender, body, source) values (c.id, 'bot', v_ans ->> 'text', 'price');
    insert into app.meta_outbox (chat_id, channel, to_id, body) values (c.id, c.channel, c.external_id, left((v_ans ->> 'text') || ' ' || 'https://buybackprogram.ca' || coalesce(v_ans ->> 'link', ''), 2000));
  elsif c.status = 'open' and not exists (select 1 from app.chat_message where chat_id = c.id and sender = 'staff' and at > now() - interval '30 minutes') then
    perform app.chat_handoff(c.token, 'message from ' || c.channel);
  end if;
  perform app.live_bump(array['chats']);
  return jsonb_build_object('ok', true, 'chat_id', c.id);
end $$;

-- A staff answer on an app chat goes back through that app, while its window is open.
select pg_temp.patch_fn('app.chat_reply(jsonb)'::regprocedure,
  $o$  insert into app.chat_message (chat_id, sender, staff_id, body) values (c.id, 'staff', app.staff_now(), left(trim(p ->> 'body'), 2000));$o$,
  $n$  if c.channel <> 'site' and coalesce(c.last_in_at, c.created_at) < now() - make_interval(hours => app.setting_num('meta_reply_hours', 24)::integer) then
    raise exception 'The app only lets us answer within % hours of their last message. Ask them to write again, or answer by email or phone.', app.setting_num('meta_reply_hours', 24)::integer using errcode = 'P0001';
  end if;
  insert into app.chat_message (chat_id, sender, staff_id, body) values (c.id, 'staff', app.staff_now(), left(trim(p ->> 'body'), 2000));
  if c.channel <> 'site' then insert into app.meta_outbox (chat_id, channel, to_id, body) values (c.id, c.channel, c.external_id, left(trim(p ->> 'body'), 2000)); end if;$n$);

create function app.meta_due(p_limit integer) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'channel', channel, 'to', to_id, 'body', body) order by created_at), '[]')
  from (select * from app.meta_outbox where status = 'queued' and attempts < 5 order by created_at limit least(greatest(p_limit, 1), 50)) x $$;
create function app.meta_result(p jsonb) returns void
language plpgsql security definer set search_path = app as $$
declare r jsonb;
begin
  for r in select * from jsonb_array_elements(coalesce(p, '[]')) loop
    update app.meta_outbox set attempts = attempts + 1, status = case when (r ->> 'ok')::boolean then 'sent' when attempts + 1 >= 5 or (r ->> 'final')::boolean then 'failed' else 'queued' end,
      sent_at = case when (r ->> 'ok')::boolean then now() end, error = left(r ->> 'error', 300) where id = (r ->> 'id')::uuid;
  end loop;
end $$;

-- ------------------------------------------------------------------ lead intent from what the person wrote
alter table app.lead add column ai_intent jsonb, add column ai_intent_at timestamptz;
create index lead_intent_due on app.lead (created_at) where ai_intent_at is null and message is not null;
create function app.intent_take(p_limit integer) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'message', left(message, 1500), 'company', company, 'device', device)), '[]')
  from (select * from app.lead where app.setting_bool('intent_ai_on', true) and ai_intent_at is null and length(coalesce(message, '')) >= 8 and created_at > now() - interval '2 days' and status = 'new'
    order by created_at limit least(greatest(p_limit, 1), 20)) x $$;
-- The reading moves the score a little, never past the rules: ready +15, has a deadline +10, more than one device +10.
create function app.intent_set(p jsonb) returns void
language plpgsql security definer set search_path = app as $$
declare v_add integer := 0; v_ready text := p ->> 'readiness';
begin
  if v_ready not in ('ready', 'comparing', 'question', 'unclear') then v_ready := 'unclear'; end if;
  v_add := case v_ready when 'ready' then 15 when 'comparing' then 5 else 0 end + case when (p ->> 'deadline')::boolean then 10 else 0 end + case when coalesce((p ->> 'devices')::integer, 1) > 1 then 10 else 0 end;
  update app.lead set ai_intent = jsonb_build_object('readiness', v_ready, 'deadline', coalesce((p ->> 'deadline')::boolean, false), 'devices', least(greatest(coalesce((p ->> 'devices')::integer, 1), 1), 10000),
      'summary', left(p ->> 'summary', 200), 'source', case when p ->> 'source' = 'ai' then 'ai' else 'rules' end), ai_intent_at = now(),
    intent_score = least(intent_score + v_add, 100), intent_level = case when intent_score + v_add >= 70 then 'hot' when intent_score + v_add >= 40 then 'warm' else intent_level end
  where id = (p ->> 'id')::uuid and ai_intent_at is null;
  perform app.live_bump(array['leads']);
end $$;

-- ------------------------------------------------------------------ live map and visitor interest
alter table app.visitor_session add column city text check (city is null or length(city) <= 80), add column region text check (region is null or length(region) <= 10),
  add column country text check (country is null or country ~ '^[A-Z]{2}$'), add column lat numeric(5,1), add column lng numeric(5,1);
create function app.visitor_place(p jsonb) returns void language sql security definer set search_path = app as $$
  update app.visitor_session set city = coalesce(left(nullif(p ->> 'city', ''), 80), city), region = coalesce(left(nullif(p ->> 'region', ''), 10), region),
    country = coalesce(case when p ->> 'country' ~ '^[A-Z]{2}$' then p ->> 'country' end, country),
    lat = coalesce(round((p ->> 'lat')::numeric, 1), lat), lng = coalesce(round((p ->> 'lng')::numeric, 1), lng)
  where sid = (p ->> 'sid')::uuid and (p ->> 'lat' is null or (p ->> 'lat') ~ '^-?[0-9]{1,3}(\.[0-9]+)?$') and (p ->> 'lng' is null or (p ->> 'lng') ~ '^-?[0-9]{1,3}(\.[0-9]+)?$') $$;
-- The models a visitor looked at (worth, sell and compare pages), most recent first.
create function app.visitor_models(p_vid text) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', m.slug, 'name', m.name, 'views', x.n) order by x.last desc), '[]')
  from (select substring(path from '^/(?:worth|sell|compare/[a-z-]+)/([a-z0-9-]+)') slug, count(*) n, max(at) last from app.visitor_signal where visitor = p_vid and kind = 'page_view' and at > now() - interval '30 days'
    group by 1 order by max(at) desc limit 5) x join app.device_model m on m.slug = x.slug $$;
select pg_temp.patch_fn('app.lead_get(jsonb)'::regprocedure,
  $o$jsonb_build_object('message', l.message,$o$,
  $n$jsonb_build_object('message', l.message, 'ai_intent', l.ai_intent, 'models_seen', case when l.visitor is not null then app.visitor_models(l.visitor) else '[]'::jsonb end,$n$);
create function app.live_map(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('visitors', coalesce((select jsonb_agg(jsonb_build_object('sid', s.sid, 'vid', s.vid, 'city', s.city, 'region', s.region, 'country', s.country, 'lat', s.lat, 'lng', s.lng, 'path', s.path, 'pages', s.pages,
      'level', s.level, 'score', s.score, 'last_at', s.last_at, 'models', app.visitor_models(s.vid),
      'lead', (select jsonb_build_object('id', l.id, 'name', app.first_name(l.name), 'owner_id', l.owner_id, 'mine', l.owner_id = app.staff_now(), 'status', l.status) from app.lead l where l.visitor = s.vid order by l.created_at desc limit 1)) order by s.last_at desc)
    from app.visitor_session s where s.last_at > now() - make_interval(mins => greatest(app.setting_num('live_map_minutes', 15)::integer, 1)) and not s.ended), '[]'),
    'places', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'lat', lat, 'lng', lng, 'pop', population)), '[]') from app.place where active and lat is not null and coalesce(population, 0) >= 40000),
    'dots', (select coalesce(jsonb_agg(jsonb_build_array(round(lat, 1), round(lng, 1))), '[]') from (select distinct round(lat, 1) lat, round(lng, 1) lng from app.place where active and lat is not null) d)) $$;
select pg_temp.patch_fn('app.visitors_live(jsonb)'::regprocedure,
  $o$'lead_id', (select l.id from app.lead l where l.visitor = s.vid order by l.created_at desc limit 1)) order by last_at desc), '[]'::jsonb)$o$,
  $n$'lead_id', (select l.id from app.lead l where l.visitor = s.vid order by l.created_at desc limit 1), 'city', s.city, 'models', app.visitor_models(s.vid),
        'lead_open', (select l.owner_id is null and l.status = 'new' from app.lead l where l.visitor = s.vid order by l.created_at desc limit 1)) order by last_at desc), '[]'::jsonb)$n$);

-- ------------------------------------------------------------------ the phone number box
alter table app.lead drop constraint lead_kind_check;
alter table app.lead add constraint lead_kind_check check (kind in ('sell', 'bulk', 'contact', 'ask_us', 'call', 'buy', 'game', 'chat', 'partner', 'callback'));
create function app.phone_box(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare q app.quote; v_lead jsonb; v_phone text := p ->> 'phone';
begin
  if not app.setting_bool('phone_box_on', true) then raise exception 'Call backs are not offered right now. Use the form or the chat.' using errcode = 'P0001'; end if;
  if v_phone !~ '^\+[0-9]{8,15}$' then raise exception 'Enter a mobile number with the area code.' using errcode = 'P0001'; end if;
  if not app.rate_limit('phone_box:' || coalesce(p ->> 'ip_key', 'unknown'), app.setting_num('phone_box_per_day', 3)::integer, interval '1 day') then
    raise exception 'We already have your number. A person calls you %.', app.setting_text('reply_time_text', 'soon') using errcode = 'P0001'; end if;
  select * into q from app.quote where id = nullif(p ->> 'quote_id', '')::uuid;
  v_lead := app.lead_capture(jsonb_build_object('kind', case when q.id is not null then 'sell' else 'contact' end, 'form', 'callback', 'phone', v_phone, 'name', nullif(left(trim(p ->> 'name'), 120), ''),
    'quote_id', q.id, 'message', 'Asked for a call back' || case when q.id is not null then ' about this quote.' else '.' end, 'path', left(p ->> 'path', 300), 'visitor', left(p ->> 'visitor', 64),
    'dedupe_key', 'callback:' || v_phone || ':' || coalesce(q.id::text, app.today_toronto()::text)));
  update app.lead set next_step = 'Call back' where id = (v_lead ->> 'id')::uuid;
  return jsonb_build_object('ok', true, 'reply_time', app.setting_text('reply_time_text', 'soon'));
end $$;

-- ------------------------------------------------------------------ greeting by name
alter table app.staff add column greeting_name text check (greeting_name is null or length(greeting_name) between 1 and 40);
create function app.greeting_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  update app.staff set greeting_name = nullif(left(trim(p ->> 'greeting_name'), 40), '') where id = app.staff_now();
  return jsonb_build_object('ok', true);
end $$;
create function app.greeting(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('name', coalesce(greeting_name, app.first_name(name)), 'set', greeting_name is not null,
    'part', case when extract(hour from now() at time zone 'America/Toronto') < 12 then 'Good morning' when extract(hour from now() at time zone 'America/Toronto') < 17 then 'Good afternoon' else 'Good evening' end)
  from app.staff where id = app.staff_now() $$;

-- ------------------------------------------------------------------ address lookup
-- The province of a Canadian postal code is fixed by its first letter (X covers both Northwest Territories and Nunavut).
create function app.postal_province(p text) returns text language sql immutable set search_path = app as $$
  select case upper(left(regexp_replace(coalesce(p, ''), '\s', '', 'g'), 1)) when 'A' then 'NL' when 'B' then 'NS' when 'C' then 'PE' when 'E' then 'NB' when 'G' then 'QC' when 'H' then 'QC' when 'J' then 'QC'
    when 'K' then 'ON' when 'L' then 'ON' when 'M' then 'ON' when 'N' then 'ON' when 'P' then 'ON' when 'R' then 'MB' when 'S' then 'SK' when 'T' then 'AB' when 'V' then 'BC' when 'X' then 'NT' when 'Y' then 'YT' end $$;
create table app.postal_area (
  fsa      text primary key check (fsa ~ '^[A-Z][0-9][A-Z]$'),
  city     text not null check (length(city) between 2 and 80),
  province text not null check (province ~ '^[A-Z]{2}$')
);
alter table app.postal_area enable row level security;
revoke all on app.postal_area from public, anon, authenticated;
-- The town for a postal code from the postal area table (loaded by scripts/postal-areas.mjs), the province always.
create function app.address_parts(p_postal text) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('postal', case when upper(regexp_replace(p_postal, '\s', '', 'g')) ~ '^[A-Z][0-9][A-Z][0-9][A-Z][0-9]$' then left(upper(regexp_replace(p_postal, '\s', '', 'g')), 3) || ' ' || right(upper(regexp_replace(p_postal, '\s', '', 'g')), 3) end,
    'province', app.postal_province(p_postal), 'city', (select city from app.postal_area where fsa = left(upper(regexp_replace(p_postal, '\s', '', 'g')), 3))) $$;
create function app.town_suggest(p_q text) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('city', name, 'province', province) order by population desc nulls last), '[]')
  from (select name, province, population from app.place where active and length(trim(coalesce(p_q, ''))) >= 2 and lower(name) like lower(trim(p_q)) || '%' order by population desc nulls last limit 8) x $$;
-- One provider lookup, counted against the daily cap; false when the cap is reached or the switch is off.
create function app.maps_take() returns boolean
language plpgsql security definer set search_path = app as $$
begin
  if not app.setting_bool('maps_lookup_on', true) or app.usage_paused('maps') then return false; end if;
  perform app.usage_set('maps', 1, true);
  return true;
end $$;

insert into app.door_route (route, fn, roles, refusal) values
  ('staff_read:live_map', 'app.live_map', array['sales'], 'This is for Sales and administrators.'),
  ('staff_read:greeting', 'app.greeting', null, null),
  ('staff_do:greeting_set', 'app.greeting_set', null, null);

revoke all on function app.meta_inbound(jsonb), app.meta_due(integer), app.meta_result(jsonb), app.intent_take(integer), app.intent_set(jsonb), app.visitor_place(jsonb), app.visitor_models(text), app.live_map(jsonb),
  app.phone_box(jsonb), app.greeting_set(jsonb), app.greeting(jsonb), app.postal_province(text), app.address_parts(text), app.town_suggest(text), app.maps_take() from public, anon, authenticated;
grant execute on function app.meta_inbound(jsonb), app.meta_due(integer), app.meta_result(jsonb), app.intent_take(integer), app.intent_set(jsonb), app.visitor_place(jsonb), app.phone_box(jsonb),
  app.address_parts(text), app.town_suggest(text), app.maps_take() to service_role;
update app.schema_marker set version = 41, applied_at = now();
