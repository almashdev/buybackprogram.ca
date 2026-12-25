-- 0104: "Tell me when this price goes up." A person asks for one device (model, storage, condition) and gets one email when the
-- price table goes up by at least the setting; then quiet for the setting. Each request is its own consent record (when, the words
-- shown, the connection key), apart from marketing consent, with a one-click stop. It ends after the setting, or when that person
-- sells that device. A signed-in seller also sees it in the account and gets it as an update and a phone alert.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, grp, is_public) values
  ('price_watch_min_raise', '10', 'Price alert: smallest rise, in dollars, that sends the email', 'pricing', false),
  ('price_watch_quiet_days', '7', 'Price alert: fewest days between two emails to one person', 'pricing', false),
  ('price_watch_days', '180', 'Price alert: days until a request ends by itself', 'pricing', false),
  ('price_watch_max', '20', 'Price alert: most devices one email address may watch', 'pricing', false);
insert into app.notification_type (code, audience, category, label, notice_title, notice_body, notice_link) values
  ('price_watch_up', 'seller', 'transactional', 'Price went up (asked for)', 'A price you watch went up', '{watch_line}', '/worth/{link_path}');

create table app.price_watch (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  email        text not null check (email = lower(email)),
  model_id     uuid not null references app.device_model (id) on delete cascade,
  storage      text not null check (storage ~ '^[0-9]{1,4}(GB|TB)$'),
  condition    text not null references app.condition_grade (id),
  base_cents   integer not null check (base_cents > 0),
  token        text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  consent_at   timestamptz not null default now(),
  consent_text text not null check (length(consent_text) between 20 and 300),
  consent_key  text,
  path         text,
  ends_at      timestamptz not null,
  last_sent_at timestamptz,
  sent_count   integer not null default 0,
  ended_at     timestamptz,
  end_reason   text check (end_reason in ('stopped', 'sold', 'expired', 'account_deleted')),
  check ((ended_at is null) = (end_reason is null))
);
create unique index price_watch_one on app.price_watch (email, model_id, storage, condition) where ended_at is null;
create index price_watch_model on app.price_watch (model_id) where ended_at is null;
create index price_watch_model_fk on app.price_watch (model_id);
create index price_watch_condition on app.price_watch (condition);
alter table app.price_watch enable row level security;
revoke all on app.price_watch from public, anon, authenticated;

-- The same answer whether or not the address already watches this device, so nobody learns who asked.
create function app.price_watch_add(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_email text := app.email_norm(coalesce(p ->> 'email', '')); m app.device_model; g app.condition_grade; v_price integer; v_days integer := greatest(app.setting_num('price_watch_days', 180)::integer, 1); v_storage text := upper(coalesce(p ->> 'storage', ''));
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' or length(v_email) > 254 then raise exception 'That email address does not look right.' using errcode = 'P0001'; end if;
  select * into m from app.device_model where slug = p ->> 'model' and active;
  select * into g from app.condition_grade where id = p ->> 'condition';
  if m.id is null or g.id is null then raise exception 'Choose the model, storage and condition to watch.' using errcode = 'P0001'; end if;
  select pc.price_cents into v_price from app.price_current(m.id, v_storage, g.id) pc;
  if v_price is null then raise exception 'We have no current price for this device, so there is nothing to watch yet. Ask us for an offer.' using errcode = 'P0001'; end if;
  -- two sends at once from one address wait for each other, so the limit holds
  perform pg_advisory_xact_lock(hashtext('price_watch:' || v_email));
  if not exists (select 1 from app.price_watch where email = v_email and model_id = m.id and storage = v_storage and condition = g.id and ended_at is null)
     and (select count(*) from app.price_watch where email = v_email and ended_at is null) >= app.setting_num('price_watch_max', 20) then
    raise exception 'This email address watches as many devices as it can. Stop one first, from any alert email or your account.' using errcode = 'P0001';
  end if;
  insert into app.price_watch (email, model_id, storage, condition, base_cents, consent_text, consent_key, path, ends_at)
  values (v_email, m.id, v_storage, g.id, v_price, p ->> 'consent_text', left(p ->> 'ip_key', 64), left(p ->> 'path', 300), now() + make_interval(days => v_days))
  on conflict (email, model_id, storage, condition) where ended_at is null do update set consent_at = now(), consent_text = excluded.consent_text, consent_key = excluded.consent_key, ends_at = excluded.ends_at;
  perform app.live_bump(array['prices']);
  return jsonb_build_object('ok', true, 'device', concat_ws(', ', m.name, v_storage, g.label), 'price_cents', v_price, 'days', v_days);
end $$;

create function app.price_watch_rows(p_emails text[]) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'device', concat_ws(', ', m.name, w.storage, g.label), 'model', m.slug, 'storage', w.storage, 'condition', w.condition, 'since', w.created_at, 'ends_at', w.ends_at,
    'price_cents', (select pc.price_cents from app.price_current(w.model_id, w.storage, w.condition) pc)) order by w.created_at desc), '[]'::jsonb)
  from app.price_watch w join app.device_model m on m.id = w.model_id join app.condition_grade g on g.id = w.condition where w.email = any (p_emails) and w.ended_at is null and w.ends_at > now() $$;

-- The link in the email: what this address watches, and the stop (one device, or everything when no id is given).
create function app.price_watch_open(p_token text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('watches', app.price_watch_rows(array[w.email])) from app.price_watch w where w.token = p_token and length(p_token) = 64 $$;
create function app.price_watch_stop(p_token text, p_id uuid default null) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_email text; n integer;
begin
  select email into v_email from app.price_watch where token = p_token and length(p_token) = 64;
  if v_email is null then raise exception 'That link is not valid. Open it from your latest email.' using errcode = 'P0001'; end if;
  update app.price_watch set ended_at = now(), end_reason = 'stopped' where email = v_email and ended_at is null and (p_id is null or id = p_id);
  get diagnostics n = row_count;
  update app.notification_outbox set status = 'suppressed' where p_id is null and status = 'queued' and code = 'price_watch_up' and to_address = v_email;
  return jsonb_build_object('ok', true, 'stopped', n);
end $$;

-- The signed-in seller: the watches under the account's own address and the addresses merged into it.
create function app.seller_emails(p_seller uuid) returns text[] language sql stable security definer set search_path = app, pg_temp as $$
  select array(select email from app.seller where id = p_seller and deleted_at is null union select email from app.seller_alias where seller_id = p_seller) $$;
create function app.seller_price_watches(p_seller uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$ select app.price_watch_rows(app.seller_emails(p_seller)) $$;
create function app.seller_price_watch_stop(p_seller uuid, p_id uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.price_watch set ended_at = now(), end_reason = 'stopped' where id = p_id and ended_at is null and email = any (app.seller_emails(p_seller));
  if not found then raise exception 'That price alert was not found, or it has already stopped.' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true);
end $$;

-- Every few minutes. The price the person was last told follows a fall down, so only a rise from there counts. One email a person,
-- with every device that went up; the next one waits for the quiet days. Nothing is sent in the night (the email quiet hours).
create function app.price_watch_tick() returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare e record; n_end integer; n_sold integer; n_sent integer := 0; v_quiet interval := make_interval(days => greatest(app.setting_num('price_watch_quiet_days', 7)::integer, 0)); v_min integer := greatest(app.setting_num('price_watch_min_raise', 10) * 100, 100)::integer;
  v_hour integer := extract(hour from now() at time zone 'America/Toronto'); v_from integer := app.setting_num('quiet_from_hour', 21)::integer; v_to integer := app.setting_num('quiet_until_hour', 8)::integer;
begin
  update app.price_watch set ended_at = now(), end_reason = 'expired' where ended_at is null and ends_at <= now();
  get diagnostics n_end = row_count;
  update app.price_watch w set ended_at = now(), end_reason = 'sold' where w.ended_at is null and exists (
    select 1 from app.sale_device d join app.sale s on s.id = d.sale_id left join app.seller x on x.id = s.seller_id
    where d.model_id = w.model_id and d.storage = w.storage and s.accepted_at > w.created_at and s.status not in ('declined', 'cancelled', 'expired', 'return_due', 'returned')
      and (x.email = w.email or lower(s.contact ->> 'email') = w.email));
  get diagnostics n_sold = row_count;
  update app.price_watch w set base_cents = pc.price_cents from (
    select i.id, (select c.price_cents from app.price_current(i.model_id, i.storage, i.condition) c) price_cents from app.price_watch i where i.ended_at is null) pc
  where pc.id = w.id and pc.price_cents < w.base_cents;
  if (v_from > v_to and (v_hour >= v_from or v_hour < v_to)) or (v_from < v_to and v_hour >= v_from and v_hour < v_to) then return jsonb_build_object('ended', n_end, 'sold', n_sold, 'sent', 0, 'quiet', true); end if;
  for e in
    select w.email, array_agg(w.id order by pc.price_cents - w.base_cents desc, w.id) ids, (array_agg(w.token order by w.created_at))[1] token,
      jsonb_agg(jsonb_build_object('label', concat_ws(', ', m.name, w.storage, g.label), 'amount', app.money(pc.price_cents) || ' (was ' || app.money(w.base_cents) || ')', 'old', app.money(w.base_cents), 'new', app.money(pc.price_cents),
        'link_path', m.slug || '/' || lower(w.storage) || '/' || w.condition) order by pc.price_cents - w.base_cents desc, w.id) price_rows
    from app.price_watch w join app.device_model m on m.id = w.model_id join app.condition_grade g on g.id = w.condition cross join lateral app.price_current(w.model_id, w.storage, w.condition) pc
    where w.ended_at is null and pc.price_cents - w.base_cents >= v_min
      and not exists (select 1 from app.price_watch o where o.email = w.email and o.last_sent_at > now() - v_quiet)
    group by w.email limit 200
  loop
    perform app.notify('price_watch_up', e.email, jsonb_build_object('device_name', e.price_rows #>> '{0,label}', 'old_price', e.price_rows #>> '{0,old}', 'new_price', e.price_rows #>> '{0,new}', 'link_path', e.price_rows #>> '{0,link_path}',
      'has_more', jsonb_array_length(e.price_rows) > 1, 'price_rows', e.price_rows, 'stop_token', e.token,
      'watch_line', (e.price_rows #>> '{0,label}') || ' now pays ' || (e.price_rows #>> '{0,new}') || ', up from ' || (e.price_rows #>> '{0,old}') || '.' || case when jsonb_array_length(e.price_rows) > 1 then ' ' || jsonb_array_length(e.price_rows) - 1 || ' more went up.' else '' end),
      'price-watch:' || e.ids[1] || ':' || extract(epoch from now()));
    update app.price_watch w set base_cents = pc.price_cents, last_sent_at = now(), sent_count = sent_count + 1
      from (select i.id, (select c.price_cents from app.price_current(i.model_id, i.storage, i.condition) c) price_cents from app.price_watch i where i.id = any (e.ids)) pc where pc.id = w.id;
    n_sent := n_sent + 1;
  end loop;
  return jsonb_build_object('ended', n_end, 'sold', n_sold, 'sent', n_sent);
end $$;

-- Staff: how many people wait for a higher price, per model, and on the lead what this person watches.
select pg_temp.patch_fn('app.prices_list(jsonb)'::regprocedure, $o$join app.condition_grade g on g.id = dp.condition$o$, $n$join app.condition_grade g on g.id = dp.condition
        left join (select model_id, count(distinct email) n from app.price_watch where ended_at is null and ends_at > now() group by model_id) w on w.model_id = m.id$n$);
select pg_temp.patch_fn('app.prices_list(jsonb)'::regprocedure, $o$jsonb_build_object('id', dp.id, 'model', m.slug,$o$, $n$jsonb_build_object('id', dp.id, 'watchers', coalesce(w.n, 0), 'model', m.slug,$n$);
select pg_temp.patch_fn('app.lead_extras(jsonb)'::regprocedure, $o$jsonb_build_object('source_channel', l.source_channel,$o$, $n$jsonb_build_object('watching', case when l.email is null then '[]'::jsonb else app.price_watch_rows(array[lower(l.email)]) end, 'source_channel', l.source_channel,$n$);

-- A deleted account keeps no address here; ended requests are cleared with the other old records.
select pg_temp.patch_fn('app.seller_delete(uuid)'::regprocedure, $o$  delete from app.seller_link where seller_id = p_seller;$o$, $n$  delete from app.seller_link where seller_id = p_seller;
  update app.price_watch set email = 'deleted-' || id || '@deleted.invalid', ended_at = coalesce(ended_at, now()), end_reason = coalesce(end_reason, 'account_deleted'), consent_key = null where email = any (app.seller_emails(p_seller));$n$);
select pg_temp.patch_fn('app.purge_small()'::regprocedure, $o$  delete from app.seller_session where expires_at < now();$o$, $n$  delete from app.seller_session where expires_at < now();
  delete from app.price_watch where ended_at < now() - interval '13 months';$n$);

revoke all on function app.price_watch_add(jsonb), app.price_watch_rows(text[]), app.price_watch_open(text), app.price_watch_stop(text, uuid), app.seller_emails(uuid), app.seller_price_watches(uuid), app.seller_price_watch_stop(uuid, uuid), app.price_watch_tick() from public, anon, authenticated, service_role;
grant execute on function app.price_watch_add(jsonb), app.price_watch_open(text), app.price_watch_stop(text, uuid), app.seller_price_watches(uuid), app.seller_price_watch_stop(uuid, uuid), app.price_watch_tick() to service_role;
update app.schema_marker set version = 104, applied_at = now();
