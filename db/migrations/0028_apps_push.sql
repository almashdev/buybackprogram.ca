-- R2A, the iOS and Android apps: phone alerts (ported from carmacars 0300 push notifications, 0390 native apps, 0463
-- customer push topics; adapted: Firebase only (browser push is R3), BuyBack's topics, sellers and staff in one app,
-- staff devices keyed by the hub's staff id). Every in-app seller notice (0027) is also a phone alert on the topic it
-- belongs to; every staff bell alert that is not a digest is one too.

create table app.push_device (
  id           uuid primary key default gen_random_uuid(),
  seller_id    uuid references app.seller (id) on delete cascade,
  staff_id     uuid references app.staff (id) on delete cascade,
  platform     text not null check (platform in ('ios', 'android')),
  token        text not null unique check (length(token) between 20 and 4096),
  device       text not null default 'Phone' check (length(device) <= 80),
  topics       text[],
  fails        integer not null default 0,
  created_at   timestamptz not null default now(),
  last_sent_at timestamptz,
  check ((seller_id is null) <> (staff_id is null))
);
create index push_device_seller on app.push_device (seller_id) where seller_id is not null;
create index push_device_staff on app.push_device (staff_id) where staff_id is not null;
-- A person's own choice of topics (no row: every topic for what they are).
create table app.push_pref (
  who        text primary key check (who ~ '^[ks]:[0-9a-f-]{36}$'),
  topics     text[] not null,
  updated_at timestamptz not null default now()
);
create table app.push_outbox (
  id         bigint generated always as identity primary key,
  device_id  uuid not null references app.push_device (id) on delete cascade,
  topic      text not null,
  urgent     boolean not null default false,
  payload    jsonb not null,
  status     text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  attempts   integer not null default 0,
  send_after timestamptz not null default now(),
  created_at timestamptz not null default now(),
  sent_at    timestamptz,
  error      text
);
create index push_outbox_due on app.push_outbox (send_after) where status = 'queued';
create index push_outbox_device on app.push_outbox (device_id);
alter table app.push_device enable row level security;
alter table app.push_pref enable row level security;
alter table app.push_outbox enable row level security;
revoke all on app.push_device, app.push_pref, app.push_outbox from public, anon, authenticated;

create function app.push_topics_all(p_staff boolean) returns text[] language sql immutable as $$
  select case when p_staff then array['leads', 'sales', 'visitors', 'alerts'] else array['offers', 'sale', 'payouts', 'messages'] end $$;
-- Which seller topic a notice belongs to.
create function app.push_topic_of(p_code text) returns text language sql immutable as $$
  select case when p_code like 'offer\_%' or p_code like 'final\_offer\_%' then 'offers'
              when p_code like 'payout\_%' then 'payouts'
              when p_code like 'device\_%' or p_code like 'bill\_of\_sale\_%' or p_code like 'seller\_identity\_%' then 'sale'
              else 'messages' end $$;
create function app.push_path(p_url text) returns text language sql immutable as $$
  select case when p_url ~ '^/[^\\\s]*$' and p_url !~ '^//' then left(p_url, 500) else '/' end $$;
-- Queue one alert for every device of a person that has the topic on. The words never carry a phone number or an email.
create function app.push_notify(p_seller uuid, p_staff uuid, p_topic text, p_title text, p_body text, p_url text, p_tag text default null, p_urgent boolean default false) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_who text := case when p_seller is not null then 'k:' || p_seller else 's:' || p_staff end; v_mine text[]; n integer;
begin
  if p_seller is null and p_staff is null then return 0; end if;
  select topics into v_mine from app.push_pref where who = v_who;
  v_mine := coalesce(v_mine, app.push_topics_all(p_staff is not null));
  insert into app.push_outbox (device_id, topic, urgent, payload)
    select d.id, p_topic, p_urgent, jsonb_build_object('title', left(regexp_replace(p_title, '[^ ]+@[^ ]+|\+?[0-9][0-9 ()-]{8,}[0-9]', '', 'g'), 120),
      'body', left(regexp_replace(coalesce(p_body, ''), '[^ ]+@[^ ]+|\+?[0-9][0-9 ()-]{8,}[0-9]', '', 'g'), 240), 'url', app.push_path(p_url), 'tag', left(coalesce(p_tag, p_topic), 64), 'code', p_topic)
    from app.push_device d where (d.seller_id = p_seller or d.staff_id = p_staff) and p_topic = any (coalesce(d.topics, v_mine));
  get diagnostics n = row_count;
  return n;
end $$;

create function app.push_on_notice() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.push_notify(new.seller_id, null, app.push_topic_of(new.code), new.title, new.body, coalesce(new.link, '/account'), new.code, new.urgent);
  return new;
end $$;
create trigger seller_notice_push after insert on app.seller_notice for each row execute function app.push_on_notice();
create function app.push_on_alert() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.push_notify(null, new.staff_id, case when new.tier = 'urgent' then 'alerts' when new.grp in ('leads', 'sales', 'visitors') then new.grp else 'alerts' end,
    new.title, new.body, new.url, new.code, new.tier = 'urgent');
  return new;
end $$;
create trigger alert_push after insert on app.alert for each row when (new.tier <> 'digest') execute function app.push_on_alert();

-- ---------------------------------------------------------------- the app's calls (the server passes the signed-in person)
create function app.push_who(p jsonb) returns text language sql immutable as $$
  select case when nullif(p ->> 'seller_id', '') is not null then 'k:' || (p ->> 'seller_id')::uuid when nullif(p ->> 'staff_id', '') is not null then 's:' || (p ->> 'staff_id')::uuid end $$;
create function app.push_state(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_who text := app.push_who(p); v_staff boolean := v_who like 's:%'; v_mine text[]; v_s uuid := nullif(p ->> 'seller_id', '')::uuid; v_t uuid := nullif(p ->> 'staff_id', '')::uuid;
begin
  if v_who is null then raise exception 'Sign in to continue.' using errcode = 'P0001'; end if;
  select topics into v_mine from app.push_pref where who = v_who;
  return jsonb_build_object('role', case when v_staff then 'staff' else 'customer' end, 'all', to_jsonb(app.push_topics_all(v_staff)), 'topics', to_jsonb(coalesce(v_mine, app.push_topics_all(v_staff))), 'chosen', v_mine is not null,
    'this_device', exists (select 1 from app.push_device where token = p ->> 'token' and (seller_id = v_s or staff_id = v_t)),
    'devices', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'device', device, 'platform', platform, 'created_at', created_at, 'last_sent_at', last_sent_at, 'this', token = p ->> 'token') order by created_at desc), '[]'::jsonb)
                from app.push_device where seller_id = v_s or staff_id = v_t));
end $$;
-- A phone registers its token. A token moves with the phone: it belongs to whoever signed in on it last.
create function app.push_register(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_who text := app.push_who(p); v_id uuid; v_s uuid := nullif(p ->> 'seller_id', '')::uuid; v_t uuid := nullif(p ->> 'staff_id', '')::uuid;
begin
  if v_who is null then raise exception 'Sign in to continue.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'platform', '') not in ('ios', 'android') or length(coalesce(p ->> 'token', '')) < 20 then raise exception 'This phone could not be set up for alerts. Update the app and try again.' using errcode = 'P0001'; end if;
  if (select count(*) from app.push_device where seller_id = v_s or staff_id = v_t) >= 10 then
    delete from app.push_device where id = (select id from app.push_device where seller_id = v_s or staff_id = v_t order by coalesce(last_sent_at, created_at) limit 1);
  end if;
  insert into app.push_device as d (seller_id, staff_id, platform, token, device) values (v_s, case when v_s is null then v_t end, p ->> 'platform', p ->> 'token', coalesce(nullif(left(btrim(coalesce(p ->> 'device', '')), 80), ''), 'Phone'))
  on conflict (token) do update set seller_id = excluded.seller_id, staff_id = excluded.staff_id, platform = excluded.platform, device = excluded.device, fails = 0,
    topics = case when d.seller_id is not distinct from excluded.seller_id and d.staff_id is not distinct from excluded.staff_id then d.topics end
  returning id into v_id;
  return jsonb_build_object('id', v_id);
end $$;
create function app.push_unregister(p jsonb) returns jsonb language sql security definer set search_path = app, pg_temp as $$
  with d as (delete from app.push_device where (seller_id = nullif(p ->> 'seller_id', '')::uuid or staff_id = nullif(p ->> 'staff_id', '')::uuid)
    and (token = p ->> 'token' or id::text = p ->> 'id') returning 1)
  select jsonb_build_object('n', (select count(*) from d)) $$;
create function app.push_set_topics(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_who text := app.push_who(p); v text[] := array(select jsonb_array_elements_text(coalesce(p -> 'topics', '[]'::jsonb)));
begin
  if v_who is null then raise exception 'Sign in to continue.' using errcode = 'P0001'; end if;
  if not v <@ app.push_topics_all(v_who like 's:%') then raise exception 'Choose topics from the list.' using errcode = 'P0001'; end if;
  insert into app.push_pref (who, topics) values (v_who, v) on conflict (who) do update set topics = excluded.topics, updated_at = now();
  return jsonb_build_object('topics', to_jsonb(v));
end $$;
create function app.push_test(p jsonb) returns jsonb language sql security definer set search_path = app, pg_temp as $$
  with x as (insert into app.push_outbox (device_id, topic, payload)
    select id, 'test', jsonb_build_object('title', 'BuyBack alerts are on', 'body', 'This is how an offer, a final offer or a payout will reach you.', 'url', case when staff_id is null then '/account' else '/staff' end, 'tag', 'test', 'code', 'test')
    from app.push_device where seller_id = nullif(p ->> 'seller_id', '')::uuid or staff_id = nullif(p ->> 'staff_id', '')::uuid returning 1)
  select jsonb_build_object('n', (select count(*) from x)) $$;
-- the sender's side (the minute tick)
create function app.push_due(p jsonb) returns jsonb language sql security definer set search_path = app, pg_temp as $$
  with due as (select o.id from app.push_outbox o where o.status = 'queued' and o.send_after <= now() order by o.id limit least(greatest(coalesce((p ->> 'limit')::integer, 50), 1), 200) for update skip locked),
       u as (update app.push_outbox o set attempts = o.attempts + 1, send_after = now() + interval '5 minutes' from due where o.id = due.id returning o.id, o.device_id, o.urgent, o.payload)
  select jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'token', d.token, 'platform', d.platform, 'urgent', u.urgent, 'payload', u.payload) order by u.id), '[]'::jsonb) from u join app.push_device d on d.id = u.device_id)) $$;
create function app.push_result(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare r jsonb; o app.push_outbox; n integer := 0;
begin
  for r in select * from jsonb_array_elements(coalesce(p -> 'results', '[]'::jsonb)) loop
    select * into o from app.push_outbox where id = (r ->> 'id')::bigint and status = 'queued';
    continue when o.id is null;
    if r ->> 'outcome' = 'sent' then
      update app.push_outbox set status = 'sent', sent_at = now(), error = null where id = o.id;
      update app.push_device set last_sent_at = now(), fails = 0 where id = o.device_id;
    elsif r ->> 'outcome' = 'gone' then
      delete from app.push_device where id = o.device_id;    -- the app was removed: its queue goes with it
    elsif r ->> 'outcome' = 'refused' then
      update app.push_outbox set status = 'failed', error = left(r ->> 'error', 300) where id = o.id;
      update app.push_device set fails = fails + 1 where id = o.device_id;
      delete from app.push_device where id = o.device_id and fails >= 3;
    else
      update app.push_outbox set status = case when o.attempts >= 5 then 'failed' else 'queued' end, error = left(r ->> 'error', 300) where id = o.id;
    end if;
    n := n + 1;
  end loop;
  delete from app.push_outbox where created_at < now() - interval '14 days';
  return jsonb_build_object('n', n);
end $$;
revoke all on function app.push_topics_all(boolean), app.push_topic_of(text), app.push_path(text), app.push_who(jsonb) from public, anon, authenticated, service_role;
revoke all on function app.push_notify(uuid, uuid, text, text, text, text, text, boolean), app.push_on_notice(), app.push_on_alert() from public, anon, authenticated, service_role;
revoke all on function app.push_state(jsonb), app.push_register(jsonb), app.push_unregister(jsonb), app.push_set_topics(jsonb), app.push_test(jsonb), app.push_due(jsonb), app.push_result(jsonb) from public, anon, authenticated;
grant execute on function app.push_state(jsonb), app.push_register(jsonb), app.push_unregister(jsonb), app.push_set_topics(jsonb), app.push_test(jsonb), app.push_due(jsonb), app.push_result(jsonb) to service_role;

update app.schema_marker set version = 28, applied_at = now();
