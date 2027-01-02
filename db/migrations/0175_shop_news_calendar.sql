-- 0175: new shop devices by email, and drop-offs in a calendar (almash REQ-150). See docs/changes/2027-01-02-0175_shop_news_calendar.md.
--   1. A visitor of the shop asks to hear of new devices, of some kinds or of all. One email a day at most, only what is new to them.
--   2. A booked, moved or cancelled drop-off carries a calendar invite. Staff who see the drop-offs get a private calendar address.
-- Nothing goes to old rows: a drop-off booked before this gets its first invite when it is moved.
-- locks-ok: two columns without a rewrite and a trigger on the small sale table.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, grp, is_public) values
  ('shop_news_hour', '11', 'New shop devices by email: the hour (Toronto, 8 to 20) from which the email of the day goes out. It holds what was listed before that hour', 'shop', false),
  ('shop_news_max', '12', 'New shop devices by email: most devices in one email. The rest goes the next day', 'shop', false),
  ('dropoff_minutes', '30', 'Minutes a booked drop-off takes in the calendar', 'sales', false);
insert into app.notification_type (code, audience, category, label) values
  ('shop_news_confirm', 'seller', 'transactional', 'Start the emails about new shop devices (asked for)'),
  ('shop_new_devices', 'seller', 'marketing', 'New devices in the shop (asked for)');

-- ------------------------------------------------------------------ 1. new devices by email
-- One row is one request and its own record of consent, for this purpose only. kinds null: every kind. What was asked waits in asked_kinds
-- until the button in our email is pressed, so nobody changes another person's request by typing their address.
create table app.shop_news (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  email        text not null check (email = lower(email)),
  kinds        text[],
  asked_kinds  text[],
  token        text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  consent_at   timestamptz not null default now(),
  consent_text text not null check (length(consent_text) between 20 and 300),
  consent_key  text,
  path         text,
  confirmed_at timestamptz,
  last_sent_at timestamptz,
  sent_count   integer not null default 0,
  ended_at     timestamptz,
  end_reason   text check (end_reason in ('stopped', 'unsubscribed', 'not_confirmed')),
  check ((ended_at is null) = (end_reason is null))
);
create unique index shop_news_one on app.shop_news (email) where ended_at is null;
create table app.shop_news_sent (
  news_id uuid not null references app.shop_news (id) on delete cascade,
  item_id uuid not null references app.resale_item (id) on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (news_id, item_id)
);
create index shop_news_sent_item on app.shop_news_sent (item_id);
alter table app.shop_news enable row level security;
alter table app.shop_news_sent enable row level security;
revoke all on app.shop_news, app.shop_news_sent from public, anon, authenticated;

create function app.shop_kind_names(p_kinds text[]) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select case when p_kinds is null then 'every kind' else (select string_agg(k.label, ', ' order by k.n) from app.resale_kinds() k where k.code = any (p_kinds)) end $$;
-- The form of the shop. It is open only once the law's mailing address is set: until then no such email may leave, so nobody is asked.
create function app.shop_news_form() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('open', btrim(app.setting_text('company_address', '')) <> '' and (select enabled from app.notification_type where code = 'shop_new_devices'),
    'kinds', (select jsonb_agg(jsonb_build_object('code', code, 'label', label, 'type', type) order by n) from app.resale_kinds())) $$;

-- The same answer whether or not the address is known, so nobody learns who asked.
create function app.shop_news_add(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_email text := app.email_norm(coalesce(p ->> 'email', '')); v_kinds text[]; r app.shop_news;
begin
  if not (app.shop_news_form() ->> 'open')::boolean then raise exception 'These emails are not open yet. Please look in the shop again later.' using errcode = 'P0001'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' or length(v_email) > 254 then raise exception 'That email address does not look right.' using errcode = 'P0001'; end if;
  if p ->> 'kinds' is distinct from 'all' then
    if jsonb_typeof(p -> 'kinds') is distinct from 'array' or jsonb_array_length(p -> 'kinds') = 0 then raise exception 'Choose at least one kind of device.' using errcode = 'P0001'; end if;
    select array_agg(k.code order by k.n) into v_kinds from app.resale_kinds() k where p -> 'kinds' ? k.code;
    if coalesce(cardinality(v_kinds), 0) <> (select count(distinct x) from jsonb_array_elements_text(p -> 'kinds') x) then raise exception 'Choose the kinds from the list.' using errcode = 'P0001'; end if;
  end if;
  -- two sends at once from one address wait for each other
  perform pg_advisory_xact_lock(hashtext('shop_news:' || v_email));
  select * into r from app.shop_news where email = v_email and ended_at is null;
  if r.id is null then
    insert into app.shop_news (email, kinds, asked_kinds, consent_text, consent_key, path)
    values (v_email, v_kinds, v_kinds, p ->> 'consent_text', left(p ->> 'ip_key', 64), left(p ->> 'path', 300)) returning * into r;
  elsif r.confirmed_at is null then
    update app.shop_news set kinds = v_kinds, asked_kinds = v_kinds, consent_at = now(), consent_text = p ->> 'consent_text', consent_key = left(p ->> 'ip_key', 64), path = left(p ->> 'path', 300) where id = r.id returning * into r;
  else
    update app.shop_news set asked_kinds = v_kinds where id = r.id returning * into r;
  end if;
  if r.confirmed_at is null or r.asked_kinds is distinct from r.kinds then
    perform app.notify('shop_news_confirm', v_email, jsonb_build_object('kinds_line', app.shop_kind_names(r.asked_kinds), 'news_token', r.token), 'shop-news-confirm:' || r.id || ':' || app.today_toronto());
  end if;
  perform app.live_bump(array['shop']);
  return jsonb_build_object('ok', true, 'kinds', app.shop_kind_names(v_kinds));
end $$;

-- The link in the emails: what this address gets, the start, and the stop.
create function app.shop_news_open(p_token text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('on', ended_at is null and confirmed_at is not null, 'kinds', app.shop_kind_names(kinds),
      'asked', case when ended_at is null and (confirmed_at is null or asked_kinds is distinct from kinds) then app.shop_kind_names(asked_kinds) end)
    from app.shop_news where token = p_token and length(p_token) = 64 $$;
create function app.shop_news_confirm(p_token text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.shop_news set kinds = asked_kinds, confirmed_at = coalesce(confirmed_at, now()) where token = p_token and length(p_token) = 64 and ended_at is null;
  if not found then raise exception 'This request has ended. Ask again in the shop.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['shop']);
  return app.shop_news_open(p_token);
end $$;
create function app.shop_news_end(p_email text, p_reason text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.shop_news set ended_at = now(), end_reason = p_reason where email = lower(btrim(p_email)) and ended_at is null;
  if not found then return; end if;
  update app.notification_outbox set status = 'suppressed' where status = 'queued' and code = 'shop_new_devices' and to_address = lower(btrim(p_email));
  perform app.live_bump(array['shop']);
end $$;
create function app.shop_news_stop(p_token text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_email text;
begin
  select email into v_email from app.shop_news where token = p_token and length(p_token) = 64;
  if v_email is null then raise exception 'That link is not valid. Open it from your latest email.' using errcode = 'P0001'; end if;
  perform app.shop_news_end(v_email, 'stopped');
  return jsonb_build_object('ok', true);
end $$;

-- From the hour in Settings, once a day: what was listed before that hour, is still for sale, has a photo and was never in an email to
-- this person, newest first. Nothing leaves at night, without the mailing address, or past the day's limit of marketing email.
create function app.shop_news_tick(p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare w record; v_rows jsonb; v_ids uuid[]; v_total integer; v_out uuid; n_sent integer := 0;
  v_day date := (p_now at time zone 'America/Toronto')::date; v_hour integer := extract(hour from p_now at time zone 'America/Toronto'); v_max integer := least(greatest(app.setting_num('shop_news_max', 12)::integer, 1), 50);
  v_from integer := app.setting_num('quiet_from_hour', 21)::integer; v_to integer := app.setting_num('quiet_until_hour', 8)::integer;
  v_cut timestamptz := (v_day + make_interval(hours => least(greatest(app.setting_num('shop_news_hour', 11)::integer, 8), 20))) at time zone 'America/Toronto';
begin
  update app.shop_news set ended_at = p_now, end_reason = 'not_confirmed' where ended_at is null and confirmed_at is null and consent_at < p_now - interval '7 days';
  if not (app.shop_news_form() ->> 'open')::boolean or p_now < v_cut
    or (v_from > v_to and (v_hour >= v_from or v_hour < v_to)) or (v_from < v_to and v_hour >= v_from and v_hour < v_to) then return jsonb_build_object('sent', 0, 'waits', true); end if;
  for w in select * from app.shop_news where ended_at is null and confirmed_at is not null and (last_sent_at is null or (last_sent_at at time zone 'America/Toronto')::date < v_day)
      order by last_sent_at nulls first, created_at for update skip locked loop
    exit when (select count(*) from app.notification_outbox where category = 'marketing' and created_at > p_now - interval '1 day') >= app.setting_num('marketing_per_day', 90);
    -- they asked for these emails by themselves, so an older "no marketing" does not stop them: a stop since then ends the request
    continue when not app.email_may_send(w.email, 'transactional') or app.email_texted_stop(w.email);
    select jsonb_agg(jsonb_build_object('title', concat_ws(', ', x.title, x.storage, x.colour), 'meta', x.label || ' condition, ' || app.money(x.price_cents), 'item_path', lower(x.number)) order by x.listed_at desc, x.number desc) filter (where x.at <= v_max),
        array_agg(x.id) filter (where x.at <= v_max), count(*)::integer into v_rows, v_ids, v_total
      from (select i.*, g.label, row_number() over (order by i.listed_at desc, i.number desc) at from app.resale_item i join app.condition_grade g on g.id = i.condition
        where i.status = 'listed' and i.listed_at > w.created_at and i.listed_at < v_cut and (w.kinds is null or app.resale_kind(i.model_id, i.title) = any (w.kinds))
          and exists (select 1 from app.resale_photo ph where ph.item_id = i.id) and not exists (select 1 from app.shop_news_sent s where s.news_id = w.id and s.item_id = i.id)) x;
    continue when v_total = 0;
    v_out := app.notify('shop_new_devices', w.email, jsonb_build_object('news_rows', v_rows, 'news_first', v_rows #>> '{0,title}', 'news_count', case when v_total = 1 then '1 new device' else v_total || ' new devices' end,
      'has_more', v_total > v_max, 'more_count', greatest(v_total - v_max, 0)::text, 'kinds_line', app.shop_kind_names(w.kinds), 'news_token', w.token), 'shop-news:' || w.id || ':' || v_day);
    continue when v_out is null;
    insert into app.shop_news_sent (news_id, item_id, sent_at) select w.id, x, p_now from unnest(v_ids) x;
    update app.shop_news set last_sent_at = p_now, sent_count = sent_count + 1 where id = w.id;
    n_sent := n_sent + 1;
  end loop;
  if n_sent > 0 then perform app.live_bump(array['shop']); end if;
  return jsonb_build_object('sent', n_sent);
end $$;

-- Staff with the shop: how many people wait, for which kinds, and the last email.
create function app.shop_news_stats() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('open', (app.shop_news_form() ->> 'open')::boolean, 'people', count(w.id), 'waiting', (select count(*) from app.shop_news where ended_at is null and confirmed_at is null),
    'kinds', (select jsonb_agg(jsonb_build_object('label', k.label, 'n', (select count(*) from app.shop_news x where x.ended_at is null and x.confirmed_at is not null and (x.kinds is null or k.code = any (x.kinds)))) order by k.n) from app.resale_kinds() k),
    'last_at', l.at, 'last_people', (select count(*) from app.shop_news y where (y.last_sent_at at time zone 'America/Toronto')::date = (l.at at time zone 'America/Toronto')::date))
  from (select max(last_sent_at) at from app.shop_news) l left join app.shop_news w on w.ended_at is null and w.confirmed_at is not null group by l.at $$;
select pg_temp.patch_fn('app.resale_list(jsonb)'::regprocedure, $o$'photos_max', app.setting_num('shop_photos_max', 8)$o$, $n$'news', app.shop_news_stats(), 'photos_max', app.setting_num('shop_photos_max', 8)$n$);

-- The list "no marketing" keeps every other marketing email away. This one is asked for on its own, and "no marketing" later ends it.
select pg_temp.patch_fn('app.notification_outbox_guard()'::regprocedure, $o$then 'marketing' else new.category end$o$, $n$then 'marketing' when new.code = 'shop_new_devices' then 'transactional' else new.category end$n$);
select pg_temp.patch_fn('app.outbox_due(integer)'::regprocedure, $o$where reason = 'unsubscribe' and address in (select to_address from app.notification_outbox where status = 'queued')$o$,
  $n$where reason = 'unsubscribe' and address in (select to_address from app.notification_outbox where status = 'queued' and code is distinct from 'shop_new_devices')$n$);
select pg_temp.patch_fn('app.unsubscribe_email(text)'::regprocedure, $o$  perform app.email_suppress(p_address, 'unsubscribe');$o$, $n$  perform app.email_suppress(p_address, 'unsubscribe');
  perform app.shop_news_end(p_address, 'unsubscribed');$n$);
select pg_temp.patch_fn('app.outbox_drop_late()'::regprocedure, $o$('holiday_greeting', 1200),$o$, $n$('holiday_greeting', 1200), ('shop_new_devices', 1200),$n$);
-- A person who asks to be deleted leaves nothing here; ended requests go with the other old records.
select pg_temp.patch_fn('app.lead_erase(text, text)'::regprocedure, $o$  delete from app.lead_capture l where$o$, $n$  delete from app.shop_news where email = lower(btrim(p_email));
  delete from app.lead_capture l where$n$);
select pg_temp.patch_fn('app.purge_small()'::regprocedure, $o$  delete from app.seller_session where expires_at < now();$o$, $n$  delete from app.seller_session where expires_at < now();
  delete from app.shop_news where ended_at < now() - interval '13 months';$n$);

-- ------------------------------------------------------------------ 2. drop-offs in a calendar
-- dropoff_seq is the SEQUENCE of the invite: 0 for the first, one more for each new time and for the cancellation.
alter table app.sale add column dropoff_seq integer, add column dropoff_cancelled_at timestamptz;
create function app.sale_dropoff_seq() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if new.status = 'dropoff_booked' and (old.status <> 'dropoff_booked' or new.dropoff_at is distinct from old.dropoff_at) then
    new.dropoff_seq := coalesce(old.dropoff_seq + 1, 0); new.dropoff_cancelled_at := null;
  elsif old.status = 'dropoff_booked' and new.status in ('cancelled', 'label_sent') and old.dropoff_seq is not null then
    new.dropoff_seq := old.dropoff_seq + 1; new.dropoff_cancelled_at := now();
  end if;
  return new;
end $$;
create trigger sale_dropoff_seq before update of status, dropoff_at on app.sale for each row execute function app.sale_dropoff_seq();

-- The invite an email carries. The cancellation belongs to the email of the same change (the sale is cancelled, or it goes by mail now).
create function app.dropoff_invite(s app.sale) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select case when s.dropoff_seq is not null and (s.status = 'dropoff_booked' or s.dropoff_cancelled_at = now()) then
    jsonb_build_object('method', case when s.status = 'dropoff_booked' then 'REQUEST' else 'CANCEL' end, 'id', s.id, 'seq', s.dropoff_seq, 'start', s.dropoff_at, 'minutes', least(greatest(app.setting_num('dropoff_minutes', 30)::integer, 5), 480),
      'code', s.code, 'title', s.title, 'address', app.setting_text('dropoff_address_text', ''), 'token', s.token) end $$;
select pg_temp.patch_fn('app.sale_vars(app.sale)'::regprocedure, $o$'return_days', app.setting_num('return_days', 7)::text)$o$, $n$'return_days', app.setting_num('return_days', 7)::text, 'invite', app.dropoff_invite(s),
    'dropoff_moved', coalesce(s.status = 'dropoff_booked' and s.dropoff_seq > 0, false), 'dropoff_cancelled', coalesce(s.dropoff_cancelled_at = now(), false))$n$);
-- a time that moves away and back again is told again
select pg_temp.patch_fn('app.dropoff_set(jsonb)'::regprocedure, $o$'dropoff:' || s.id || ':' || v_at$o$, $n$'dropoff:' || s.id || ':' || coalesce(s.dropoff_seq, 0) || ':' || v_at$n$);
select pg_temp.patch_fn('app.outbox_due(integer)'::regprocedure, $o$'replyTo', reply_to, $o$, $n$'replyTo', reply_to, 'news', code = 'shop_new_devices', 'invite', case when code in ('device_dropoff_booked', 'device_label_ready', 'offer_withdrawn', 'sale_cancelled_by_seller') then nullif(vars -> 'invite', 'null'::jsonb) end, $n$);
-- "Add to my calendar" on the sale page
create function app.dropoff_calendar_sale(p_token text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.dropoff_invite(s) from app.sale s where s.token = p_token and length(p_token) >= 32 and s.status = 'dropoff_booked' $$;

-- The private calendar address of one staff member. It answers only while that person may see the drop-offs.
create table app.staff_calendar (
  staff_id     uuid primary key references app.staff (id) on delete cascade,
  token        text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  made_at      timestamptz not null default now(),
  last_read_at timestamptz
);
alter table app.staff_calendar enable row level security;
revoke all on app.staff_calendar from public, anon, authenticated;
create function app.dropoff_calendar(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((select jsonb_build_object('token', token, 'made_at', made_at, 'last_read_at', last_read_at) from app.staff_calendar where staff_id = app.staff_now()), '{"token":null}'::jsonb) $$;
create function app.dropoff_calendar_new(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into app.staff_calendar (staff_id) values (app.staff_now())
  on conflict (staff_id) do update set token = excluded.token, made_at = now(), last_read_at = null;
  return jsonb_build_object('ok', true);
end $$;
insert into app.door_route (route, fn, roles, refusal) values
  ('staff_read:dropoff_calendar', 'app.dropoff_calendar', array['sales', 'intake'], 'This is for Intake, Sales and administrators.'),
  ('staff_do:dropoff_calendar_new', 'app.dropoff_calendar_new', array['sales', 'intake'], 'This is for Intake, Sales and administrators.');
-- No name, number, address of the seller or amount: a calendar keeps what it reads, outside our site.
create function app.staff_calendar_read(p_token text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_staff uuid;
begin
  select c.staff_id into v_staff from app.staff_calendar c join app.staff t on t.id = c.staff_id
    where c.token = p_token and length(p_token) = 64 and t.active and t.suspended_at is null and (t.owner or t.role in ('admin', 'sales', 'intake'));
  if v_staff is null then return null; end if;
  update app.staff_calendar set last_read_at = now() where staff_id = v_staff and coalesce(last_read_at < now() - interval '5 minutes', true);
  return jsonb_build_object('minutes', least(greatest(app.setting_num('dropoff_minutes', 30)::integer, 5), 480), 'events', (
    select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'seq', coalesce(s.dropoff_seq, 0), 'start', s.dropoff_at, 'code', s.code, 'title', s.title) order by s.dropoff_at), '[]'::jsonb)
    from (select * from app.sale where status = 'dropoff_booked' and (dropoff_at at time zone 'America/Toronto')::date >= app.today_toronto() order by dropoff_at limit 500) s));
end $$;
select pg_temp.patch_fn('app.staff_ended()'::regprocedure, $o$  delete from app.push_device where staff_id = new.id;$o$, $n$  delete from app.push_device where staff_id = new.id;
  delete from app.staff_calendar where staff_id = new.id;$n$);

revoke all on function app.shop_kind_names(text[]), app.shop_news_form(), app.shop_news_add(jsonb), app.shop_news_open(text), app.shop_news_confirm(text), app.shop_news_end(text, text), app.shop_news_stop(text), app.shop_news_tick(timestamptz), app.shop_news_stats(),
  app.sale_dropoff_seq(), app.dropoff_invite(app.sale), app.dropoff_calendar_sale(text), app.dropoff_calendar(jsonb), app.dropoff_calendar_new(jsonb), app.staff_calendar_read(text) from public, anon, authenticated, service_role;
grant execute on function app.shop_news_form(), app.shop_news_add(jsonb), app.shop_news_open(text), app.shop_news_confirm(text), app.shop_news_stop(text), app.shop_news_tick(timestamptz), app.dropoff_calendar_sale(text), app.staff_calendar_read(text) to service_role;
update app.schema_marker set version = 175, applied_at = now();
