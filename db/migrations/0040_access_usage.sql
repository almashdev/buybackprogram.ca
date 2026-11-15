-- Release 3, part 4: accounts and access, the usage guard and inbound email.
--   * Door routes: a later release adds a staff or Admin call by inserting a row, not by rewriting app.door.
--   * Usage guard: one ledger row per service per day (emails, texts, the assistant, address lookups, database size,
--     server disk and load), each with its rule (limit, warning share, cost per unit, what happens at the limit).
--     Admin gets an alert and an email at the warning share and at the limit; the figures are shown in money.
--     At the limit a "pause" service stops (address lookups fall back to the postal code table) and a "degrade"
--     service makes the public pages serve their saved copy longer.
--   * Account merge: an Admin moves everything from one seller account into another (same person, two addresses);
--     the old address keeps signing in to the kept account. Earlier requests attach when an address is verified.
--   * Sign-in for sellers by Google and by a code texted to the mobile on the account.
--   * API keys and the connector (OAuth server and MCP): staff connect an assistant that acts as them, inside their
--     role; every change is previewed first and only done on a second call that confirms it.
--   * Inbound email: a reply to any of our addresses lands on the seller's open sale, on the person's open lead, or
--     becomes a new contact request.
-- From CarmaCars 0080, 0091, 0320, 0323, 0562, 0732, 0955 and the inbound email worker, adapted to BuyBack nouns.

create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ------------------------------------------------------------------ door routes
create table app.door_route (
  route   text primary key check (route ~ '^(staff|admin|ops)_(read|do):[a-z_]+$'),
  fn      text not null check (fn ~ '^app\.[a-z_]+$'),
  roles   text[],
  refusal text
);
alter table app.door_route enable row level security;
revoke all on app.door_route from public, anon, authenticated;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$  v_tier  text := split_part(p_call, '_', 1);$o$,
  $n$  v_tier  text := split_part(p_call, '_', 1);
  v_route app.door_route;
  v_out   jsonb;$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$    else raise exception 'That action is not available.' using errcode = '42883';$o$,
  $n$    else
      select * into v_route from app.door_route where route = p_call || ':' || p_name;
      if v_route.route is null then raise exception 'That action is not available.' using errcode = '42883'; end if;
      if v_route.roles is not null and v_role <> 'admin' and not (v_role = any (v_route.roles)) then
        raise exception '%', coalesce(v_route.refusal, 'This is not part of your role.') using errcode = '42501';
      end if;
      execute format('select %s($1)', v_route.fn) into v_out using p;
      return v_out;$n$);

-- ------------------------------------------------------------------ settings
insert into app.setting (key, value, label, grp, is_public) values
  ('usage_warn_on', 'true', 'Alert Admin when a service reaches its warning share or its limit for the day', 'usage', false),
  ('usage_degrade_on', 'true', 'When the server is busy past its limit, serve the saved copy of the search pages instead of new renders', 'usage', false),
  ('signin_google_on', 'true', 'Sellers may sign in with Google (shown once the Google keys are set on the server)', 'access', false),
  ('signin_google_new_account', 'true', 'Make an account for a Google sign-in whose address has none yet', 'access', false),
  ('signin_phone_on', 'true', 'Sellers may sign in with a code texted to the mobile on their account', 'access', false),
  ('signin_code_minutes', '10', 'Minutes a texted sign-in code works', 'access', false),
  ('signin_code_tries', '5', 'Wrong tries before a texted code stops working', 'access', false),
  ('signin_codes_per_hour', '3', 'Sign-in codes one mobile number may ask for in an hour', 'access', false),
  ('api_access_enabled', 'true', 'Allow API keys and connected assistants (each acts as the staff member who made it, inside their role)', 'access', false),
  ('api_calls_per_minute', '60', 'Calls one key or connector may make in a minute', 'access', false),
  ('api_token_days', '90', 'Days a connector sign-in lasts before the person connects again', 'access', false),
  ('inbound_email_on', 'true', 'Put emails sent to our addresses on the sale, the lead or a new contact request', 'email', false);

-- ------------------------------------------------------------------ usage guard
create table app.usage_rule (
  service        text primary key check (service ~ '^[a-z_]{2,30}$'),
  label          text not null,
  unit           text not null,
  daily_limit    numeric check (daily_limit is null or daily_limit > 0),
  limit_setting  text references app.setting (key),
  warn_pct       integer not null default 80 check (warn_pct between 10 and 100),
  cents_per_unit numeric not null default 0 check (cents_per_unit >= 0),
  on_limit       text not null default 'alert' check (on_limit in ('alert', 'pause', 'degrade')),
  sort           integer not null default 0,
  check ((daily_limit is null) <> (limit_setting is null))
);
alter table app.usage_rule enable row level security;
revoke all on app.usage_rule from public, anon, authenticated;
-- your default, confirm: limits and prices below are the starting rules (costs kept on the high side)
insert into app.usage_rule (service, label, unit, daily_limit, limit_setting, warn_pct, cents_per_unit, on_limit, sort) values
  ('email', 'Emails sent', 'emails', null, 'email_daily_cap', 80, 0.01, 'alert', 1),
  ('texts', 'Texts sent', 'texts', 200, null, 80, 1.5, 'alert', 2),
  ('ai', 'Assistant spend', 'cents', null, 'ai_daily_cents', 80, 1, 'alert', 3),
  ('maps', 'Address lookups', 'lookups', 300, null, 80, 1.7, 'pause', 4),
  ('db_mb', 'Database size', 'MB', 4096, null, 80, 0, 'alert', 5),
  ('disk_pct', 'Server disk used', '%', 90, null, 85, 0, 'alert', 6),
  ('load_pct', 'Server load', '%', 90, null, 80, 0, 'degrade', 7);

create table app.usage_day (
  day        date not null,
  service    text not null references app.usage_rule (service) on delete cascade,
  used       numeric not null default 0,
  peak       numeric not null default 0,
  level      text not null default 'ok' check (level in ('ok', 'warn', 'limit')),
  updated_at timestamptz not null default now(),
  primary key (day, service)
);
create index usage_day_service on app.usage_day (service, day desc);
create index usage_rule_limit_setting on app.usage_rule (limit_setting);
alter table app.usage_day enable row level security;
revoke all on app.usage_day from public, anon, authenticated;

insert into app.notification_type (code, audience, category, label) values ('staff_usage_alert', 'staff', 'staff', 'Usage alert');

create function app.usage_limit(r app.usage_rule) returns numeric language sql stable set search_path = app as $$
  select coalesce(r.daily_limit, app.setting_num(r.limit_setting, 0)) $$;
create function app.usage_money(p_cents numeric) returns text language sql immutable set search_path = app as $$
  select case when p_cents < 1 then 'under 1 cent' when p_cents < 100 then round(p_cents)::text || ' cents' else '$' || to_char(p_cents / 100.0, 'FM999990.00') end $$;
create function app.usage_amount(r app.usage_rule, v numeric) returns text language sql immutable set search_path = app as $$
  select case r.unit when 'cents' then app.usage_money(v) when '%' then round(v)::text || '%' when 'MB' then to_char(round(v), 'FM999,999,990') || ' MB' else to_char(round(v), 'FM999,999,990') || ' ' || r.unit end $$;

-- Records one figure for today and raises the alert when it crosses the warning share or the limit (once a day each).
create function app.usage_set(p_service text, p_used numeric, p_add boolean default false) returns text
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.usage_rule; d app.usage_day; v_lim numeric; v_pct numeric; v_level text; v_vars jsonb;
begin
  select * into r from app.usage_rule where service = p_service;
  if r.service is null then return 'ok'; end if;
  insert into app.usage_day (day, service) values (app.today_toronto(), p_service) on conflict do nothing;
  select * into d from app.usage_day where day = app.today_toronto() and service = p_service for update;
  d.used := case when p_add then d.used + p_used else greatest(p_used, 0) end;
  v_lim := app.usage_limit(r);
  v_pct := case when v_lim > 0 then round(100 * d.used / v_lim, 1) else 0 end;
  v_level := case when v_lim > 0 and d.used >= v_lim then 'limit' when v_pct >= r.warn_pct then 'warn' else 'ok' end;
  update app.usage_day set used = d.used, peak = greatest(peak, d.used), level = v_level, updated_at = now() where day = d.day and service = p_service;
  if v_level <> 'ok' and v_level is distinct from d.level and (d.level = 'ok' or v_level = 'limit') and app.setting_bool('usage_warn_on', true) then
    v_vars := jsonb_build_object('service_label', r.label, 'used_text', app.usage_amount(r, d.used), 'limit_text', app.usage_amount(r, v_lim), 'pct', round(v_pct)::text,
      'money_text', case when r.cents_per_unit > 0 then app.usage_money(d.used * r.cents_per_unit) else '' end, 'has_money', r.cents_per_unit > 0,
      'at_limit', v_level = 'limit', 'what_happens', case r.on_limit when 'pause' then 'It pauses until midnight, and the site uses its own postal code table meanwhile.'
        when 'degrade' then 'The search pages serve their saved copy until the load drops.' else 'Nothing stops; this is a heads up.' end);
    perform app.notify_staff('staff_usage_alert', array['admin'], v_vars, r.label || case when v_level = 'limit' then ' reached its limit for today' else ' is at ' || round(v_pct) || '% of its limit for today' end,
      '/admin/usage', case when v_level = 'limit' then 'urgent' else 'normal' end, 'usage:' || p_service || ':' || v_level || ':' || app.today_toronto());
  end if;
  return v_level;
end $$;

-- True while a pausing service is at its limit today (the address lookup asks before each call).
create function app.usage_paused(p_service text) returns boolean language sql stable security definer set search_path = app as $$
  select exists (select 1 from app.usage_day d join app.usage_rule r on r.service = d.service where d.service = p_service and d.day = app.today_toronto() and d.level = 'limit' and r.on_limit = 'pause') $$;

-- The usage job (every 10 minutes): the database counts what it can see, the server adds disk and load.
create function app.usage_collect(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_start timestamptz := date_trunc('day', now() at time zone 'America/Toronto') at time zone 'America/Toronto'; v_degrade boolean := false; x text;
begin
  perform app.usage_set('email', (select count(*) from app.notification_outbox where sent_at >= v_start));
  perform app.usage_set('texts', (select count(*) from app.text_outbox where created_at >= v_start and status <> 'failed'));
  perform app.usage_set('ai', coalesce((select sum(micro_cents) from app.ai_usage where day = app.today_toronto()), 0) / 1000000.0);
  perform app.usage_set('db_mb', pg_database_size(current_database()) / 1048576.0);
  if (p ->> 'disk_pct') ~ '^[0-9.]+$' then perform app.usage_set('disk_pct', (p ->> 'disk_pct')::numeric); end if;
  if (p ->> 'load_pct') ~ '^[0-9.]+$' then x := app.usage_set('load_pct', (p ->> 'load_pct')::numeric); v_degrade := x = 'limit'; end if;
  return jsonb_build_object('degrade', v_degrade and app.setting_bool('usage_degrade_on', true));
end $$;

create function app.usage_view(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('rows', coalesce((select jsonb_agg(jsonb_build_object('service', r.service, 'label', r.label, 'unit', r.unit, 'used', coalesce(d.used, 0), 'used_text', app.usage_amount(r, coalesce(d.used, 0)),
      'limit_text', app.usage_amount(r, app.usage_limit(r)), 'pct', case when app.usage_limit(r) > 0 then round(100 * coalesce(d.used, 0) / app.usage_limit(r)) else 0 end, 'level', coalesce(d.level, 'ok'),
      'warn_pct', r.warn_pct, 'on_limit', r.on_limit, 'limit_setting', r.limit_setting, 'daily_limit', r.daily_limit, 'cents_per_unit', r.cents_per_unit,
      'money_today', case when r.cents_per_unit > 0 then app.usage_money(coalesce(d.used, 0) * r.cents_per_unit) end,
      'money_30d', case when r.cents_per_unit > 0 then app.usage_money(coalesce((select sum(case when r.unit in ('MB', '%') then 0 else x.used end) from app.usage_day x where x.service = r.service and x.day > app.today_toronto() - 30), 0) * r.cents_per_unit) end,
      'days', coalesce((select jsonb_agg(jsonb_build_object('day', x.day, 'used', x.used, 'level', x.level) order by x.day desc) from (select * from app.usage_day x where x.service = r.service order by day desc limit 14) x), '[]'))
    order by r.sort) from app.usage_rule r left join app.usage_day d on d.service = r.service and d.day = app.today_toronto()), '[]')) $$;

-- One line per service at its warning share or past it, for the banner on Admin pages, in money where it costs money.
create function app.usage_banner(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('level', d.level, 'text', r.label || ': ' || case when r.unit in ('cents', '%', 'MB') then app.usage_amount(r, d.used) else to_char(round(d.used), 'FM999,999,990') end || ' of ' || app.usage_amount(r, app.usage_limit(r)) || ' today'
    || case when r.cents_per_unit > 0 then ', about ' || app.usage_money(d.used * r.cents_per_unit) else '' end || case when d.level = 'limit' and r.on_limit = 'pause' then '. Paused until midnight.' when d.level = 'limit' then '. At the limit.' else '.' end) order by r.sort), '[]')
  from app.usage_day d join app.usage_rule r on r.service = d.service where d.day = app.today_toronto() and d.level <> 'ok' $$;

create function app.usage_rule_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare r app.usage_rule;
begin
  select * into r from app.usage_rule where service = p ->> 'service';
  if r.service is null then raise exception 'That service was not found.' using errcode = 'P0001'; end if;
  if (p ->> 'warn_pct') !~ '^[0-9]{2,3}$' or (p ->> 'warn_pct')::integer not between 10 and 100 then raise exception 'The warning share is a whole number from 10 to 100.' using errcode = 'P0001'; end if;
  if r.limit_setting is null and ((p ->> 'daily_limit') !~ '^[0-9]+(\.[0-9]+)?$' or (p ->> 'daily_limit')::numeric <= 0) then raise exception 'The limit is a number above 0.' using errcode = 'P0001'; end if;
  update app.usage_rule set warn_pct = (p ->> 'warn_pct')::integer, daily_limit = case when limit_setting is null then (p ->> 'daily_limit')::numeric end where service = r.service;
  insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'usage_rule_set', r.service, p);
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ account merge and earlier requests
alter table app.seller add column merged_into uuid references app.seller (id) on delete set null, add column google_sub text unique, add column phone_verified_at timestamptz;
create index seller_merged_into on app.seller (merged_into);
create index seller_phone_live on app.seller (phone) where deleted_at is null;
create table app.seller_alias (
  email     text primary key check (email ~ '^[^@\s]+@[^@\s]+$'),
  seller_id uuid not null references app.seller (id) on delete cascade,
  added_at  timestamptz not null default now()
);
create index seller_alias_seller on app.seller_alias (seller_id);
alter table app.seller_alias enable row level security;
revoke all on app.seller_alias from public, anon, authenticated;

-- The account an address signs in to: its own, or the one it was merged into.
create function app.seller_for_email(p_email text) returns uuid language sql stable security definer set search_path = app as $$
  select coalesce((select id from app.seller where email = lower(trim(p_email)) and deleted_at is null), (select a.seller_id from app.seller_alias a join app.seller s on s.id = a.seller_id where a.email = lower(trim(p_email)) and s.deleted_at is null)) $$;

-- Requests made with an address before its account existed join the account once the address is proven.
create function app.seller_attach_earlier(p_seller uuid) returns integer
language plpgsql security definer set search_path = app as $$
declare n integer;
begin
  with mine as (select email from app.seller where id = p_seller and email_verified_at is not null union select email from app.seller_alias where seller_id = p_seller),
  x as (update app.sale s set seller_id = p_seller from app.lead l where l.id = s.lead_id and s.seller_id is null and lower(l.email) in (select email from mine) returning 1)
  select count(*) into n from x;
  if n > 0 then insert into app.audit_log (actor, action, subject, detail) values ('system', 'seller_attach_earlier', p_seller::text, jsonb_build_object('sales', n)); end if;
  return n;
end $$;

select pg_temp.patch_fn('app.seller_link_use(text, text)'::regprocedure,
  $o$  if v is not null then update app.seller set email_verified_at = coalesce(email_verified_at, now()) where id = v; end if;$o$,
  $n$  if v is not null then update app.seller set email_verified_at = coalesce(email_verified_at, now()) where id = v; perform app.seller_attach_earlier(v); end if;$n$);
select pg_temp.patch_fn('app.seller_link_request(text, text)'::regprocedure,
  $o$  select id, name into v_id, v_name from app.seller where email = lower(trim(p_email)) and deleted_at is null;$o$,
  $n$  select id, name into v_id, v_name from app.seller where id = app.seller_for_email(p_email);$n$);
select pg_temp.patch_fn('app.seller_auth(text)'::regprocedure,
  $o$where email = lower(trim(p_email)) and deleted_at is null$o$,
  $n$where id = app.seller_for_email(p_email)$n$);

insert into app.notification_type (code, audience, category, label, notice_title, notice_body, notice_link) values
  ('accounts_merged', 'seller', 'transactional', 'Accounts joined', 'Your accounts are now one', 'Everything from {other_email} is now in this account. Both addresses sign you in.', '/account');

create function app.seller_merge(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare k app.seller; m app.seller; v_reason text := left(trim(coalesce(p ->> 'reason', '')), 300); n_sales integer;
begin
  select * into k from app.seller where id = (p ->> 'keep_id')::uuid and deleted_at is null for update;
  select * into m from app.seller where id = coalesce((p ->> 'merge_id')::uuid, app.seller_for_email(p ->> 'merge_email')) and deleted_at is null for update;
  if k.id is null then raise exception 'The account to keep was not found.' using errcode = 'P0001'; end if;
  if m.id is null then raise exception 'No other account uses that email address.' using errcode = 'P0001'; end if;
  if m.id = k.id then raise exception 'That address already belongs to this account.' using errcode = 'P0001'; end if;
  if length(v_reason) < 5 then raise exception 'Say why the accounts belong to the same person (for example: the seller asked by phone).' using errcode = 'P0001'; end if;
  update app.sale set seller_id = k.id where seller_id = m.id;
  get diagnostics n_sales = row_count;
  update app.document set seller_id = k.id where seller_id = m.id;
  update app.identity_check set seller_id = k.id where seller_id = m.id;
  update app.payout set seller_id = k.id where seller_id = m.id;
  update app.seller_notice set seller_id = k.id where seller_id = m.id;
  update app.push_device set seller_id = k.id where seller_id = m.id;
  update app.review set seller_id = k.id where seller_id = m.id;
  update app.seller_alias set seller_id = k.id where seller_id = m.id;
  delete from app.seller_session where seller_id = m.id;
  delete from app.seller_link where seller_id = m.id;
  update app.seller set name = coalesce(k.name, m.name), phone = coalesce(k.phone, m.phone), address = case when k.address = '{}'::jsonb then m.address else k.address end,
    payout_method = coalesce(k.payout_method, m.payout_method), payout_detail = coalesce(k.payout_detail, m.payout_detail), google_sub = coalesce(k.google_sub, m.google_sub),
    id_verified_at = greatest(k.id_verified_at, m.id_verified_at), id_verified_until = greatest(k.id_verified_until, m.id_verified_until),
    email_verified_at = coalesce(k.email_verified_at, m.email_verified_at), phone_verified_at = coalesce(k.phone_verified_at, m.phone_verified_at) where id = k.id;
  update app.seller set deleted_at = now(), merged_into = k.id, google_sub = null, email = 'merged-' || m.id || '@merged.invalid', password_hash = null where id = m.id;
  insert into app.seller_alias (email, seller_id) values (m.email, k.id) on conflict (email) do update set seller_id = excluded.seller_id;
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.staff_now()::text, 'system'), 'seller_merge', k.id::text, jsonb_build_object('merged', m.id, 'sales', n_sales, 'reason', v_reason));
  perform app.notify('accounts_merged', k.email, jsonb_build_object('first_name', app.first_name(coalesce(k.name, m.name)), 'other_email', m.email), 'merge:' || m.id || ':keep');
  perform app.notify('accounts_merged', m.email, jsonb_build_object('first_name', app.first_name(coalesce(k.name, m.name)), 'other_email', k.email), 'merge:' || m.id || ':old');
  perform app.live_bump(array['sales', 'activity']);
  return jsonb_build_object('ok', true, 'sales_moved', n_sales);
end $$;

-- ------------------------------------------------------------------ sign-in by Google and by texted code
create table app.seller_phone_code (
  id         uuid primary key default gen_random_uuid(),
  phone      text not null check (phone ~ '^\+[0-9]{8,15}$'),
  seller_id  uuid not null references app.seller (id) on delete cascade,
  code_hash  text not null,
  expires_at timestamptz not null,
  tries      integer not null default 0,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);
create index seller_phone_code_phone on app.seller_phone_code (phone, created_at desc);
create index seller_phone_code_seller on app.seller_phone_code (seller_id);
alter table app.seller_phone_code enable row level security;
revoke all on app.seller_phone_code from public, anon, authenticated;

-- The server makes the six digits and passes them once; the database keeps only their hash. The answer never says
-- whether the number has an account. The text carries no business name, like every text on the shared line.
create function app.phone_code_start(p_phone text, p_code text) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_seller uuid; v_min integer := greatest(app.setting_num('signin_code_minutes', 10)::integer, 3);
begin
  if not app.setting_bool('signin_phone_on', true) then raise exception 'Sign-in by text is switched off. Use your email address instead.' using errcode = 'P0001'; end if;
  if p_phone !~ '^\+[0-9]{8,15}$' or p_code !~ '^[0-9]{6}$' then raise exception 'Enter the mobile number on your account.' using errcode = 'P0001'; end if;
  if (select count(*) from app.seller_phone_code where phone = p_phone and created_at > now() - interval '1 hour') >= app.setting_num('signin_codes_per_hour', 3) then
    raise exception 'That number has had a few codes already. Wait an hour, or sign in with your email address.' using errcode = 'P0001'; end if;
  select id into v_seller from app.seller where phone = p_phone and deleted_at is null order by last_sign_in_at desc nulls last limit 1;
  if v_seller is null or not app.text_allowed(p_phone) then return jsonb_build_object('ok', true); end if;
  update app.seller_phone_code set used_at = now() where phone = p_phone and used_at is null;
  insert into app.seller_phone_code (phone, seller_id, code_hash, expires_at) values (p_phone, v_seller, app.token_hash(p_phone || ':' || p_code), now() + make_interval(mins => v_min));
  insert into app.text_outbox (to_phone, body, staff_name) values (p_phone, 'Your sign-in code is ' || p_code || '. It works for ' || v_min || ' minutes. Never share it; we will never ask you for it.', 'Sign-in');
  return jsonb_build_object('ok', true);
end $$;
create function app.phone_code_verify(p_phone text, p_code text) returns uuid
language plpgsql security definer set search_path = app as $$
declare c app.seller_phone_code;
begin
  select * into c from app.seller_phone_code where phone = p_phone and used_at is null and expires_at > now() order by created_at desc limit 1 for update;
  if c.id is null then raise exception 'That code has expired. Ask for a new one.' using errcode = 'P0001'; end if;
  if c.code_hash <> app.token_hash(p_phone || ':' || coalesce(p_code, '')) then
    update app.seller_phone_code set tries = tries + 1, used_at = case when tries + 1 >= app.setting_num('signin_code_tries', 5) then now() end where id = c.id;
    raise exception 'That code is not right. Check the text and try again.' using errcode = 'P0001';
  end if;
  update app.seller_phone_code set used_at = now() where id = c.id;
  update app.seller set phone_verified_at = now() where id = c.seller_id;
  return c.seller_id;
end $$;

-- Google: the account with this Google id; else the account with this verified address (linked now); else, when the
-- setting allows it, a new account. The seller is then signed in like any other way.
create function app.seller_oauth(p jsonb) returns uuid
language plpgsql security definer set search_path = app as $$
declare v uuid; v_email text := lower(trim(p ->> 'email'));
begin
  if not app.setting_bool('signin_google_on', true) then raise exception 'Sign-in with Google is switched off. Use your email address instead.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'sub', '') !~ '^[0-9A-Za-z_-]{5,64}$' then raise exception 'Google did not confirm who you are. Try again.' using errcode = 'P0001'; end if;
  select id into v from app.seller where google_sub = p ->> 'sub' and deleted_at is null;
  if v is null then
    if (p ->> 'email_verified') is distinct from 'true' or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Your Google address is not verified. Sign in with a link by email instead.' using errcode = 'P0001'; end if;
    v := app.seller_for_email(v_email);
    if v is not null then update app.seller set google_sub = p ->> 'sub' where id = v;
    elsif app.setting_bool('signin_google_new_account', true) then
      insert into app.seller (email, name, google_sub, email_verified_at) values (v_email, nullif(left(trim(p ->> 'name'), 120), ''), p ->> 'sub', now()) returning id into v;
      perform app.notify('seller_account_created', v_email, jsonb_build_object('first_name', app.first_name(p ->> 'name')), 'welcome:' || v);
    else raise exception 'No account uses that address yet. Get a quote first, or ask us for help.' using errcode = 'P0001';
    end if;
  end if;
  update app.seller set email_verified_at = coalesce(email_verified_at, now()) where id = v;
  perform app.seller_attach_earlier(v);
  return v;
end $$;

create function app.signin_methods() returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('google', app.setting_bool('signin_google_on', true), 'phone', app.setting_bool('signin_phone_on', true)) $$;

-- ------------------------------------------------------------------ API keys, the connector (OAuth) and previews
create table app.oauth_client (
  id            text primary key default replace(gen_random_uuid()::text, '-', ''),
  name          text not null check (length(name) between 2 and 80),
  redirect_uris text[] not null check (cardinality(redirect_uris) between 1 and 5),
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz
);
create table app.api_key (
  id           uuid primary key default gen_random_uuid(),
  staff_id     uuid not null references app.staff (id) on delete cascade,
  label        text not null check (length(label) between 2 and 80),
  token_hash   text not null unique,
  tail         text not null,
  scope        text not null default 'read' check (scope in ('read', 'write')),
  client_id    text references app.oauth_client (id) on delete cascade,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz,
  last_used_at timestamptz,
  calls        integer not null default 0,
  revoked_at   timestamptz
);
create index api_key_staff on app.api_key (staff_id);
create index api_key_client on app.api_key (client_id);
create table app.oauth_code (
  code_hash    text primary key,
  client_id    text not null references app.oauth_client (id) on delete cascade,
  staff_id     uuid not null references app.staff (id) on delete cascade,
  redirect_uri text not null,
  challenge    text not null check (challenge ~ '^[A-Za-z0-9_-]{43}$'),
  scope        text not null check (scope in ('read', 'write')),
  expires_at   timestamptz not null,
  used_at      timestamptz
);
create index oauth_code_client on app.oauth_code (client_id);
create index oauth_code_staff on app.oauth_code (staff_id);
create table app.api_preview (
  id         uuid primary key default gen_random_uuid(),
  key_id     uuid not null references app.api_key (id) on delete cascade,
  tool       text not null,
  args       jsonb not null,
  created_at timestamptz not null default now(),
  used_at    timestamptz
);
create index api_preview_key on app.api_preview (key_id);
alter table app.oauth_client enable row level security; alter table app.api_key enable row level security; alter table app.oauth_code enable row level security; alter table app.api_preview enable row level security;
revoke all on app.oauth_client, app.api_key, app.oauth_code, app.api_preview from public, anon, authenticated;
insert into app.notification_type (code, audience, category, label) values ('staff_api_access', 'staff', 'staff', 'New API key or connector');

create function app.api_token_new(p_staff uuid, p_label text, p_scope text, p_client text, p_days integer) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v text := 'bbk_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''); s app.staff;
begin
  select * into s from app.staff where id = p_staff and active;
  if s.id is null then raise exception 'You do not have access.' using errcode = '42501'; end if;
  if not app.setting_bool('api_access_enabled', true) then raise exception 'API access is switched off in Settings.' using errcode = 'P0001'; end if;
  if p_scope not in ('read', 'write') then raise exception 'Choose read only, or read and change.' using errcode = 'P0001'; end if;
  if length(trim(coalesce(p_label, ''))) < 2 then raise exception 'Give the key a name you will recognise.' using errcode = 'P0001'; end if;
  insert into app.api_key (staff_id, label, token_hash, tail, scope, client_id, expires_at) values (p_staff, left(trim(p_label), 80), app.token_hash(v), right(v, 4), p_scope, p_client,
    case when p_days is not null then now() + make_interval(days => p_days) end);
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'api_key_created', left(trim(p_label), 80), jsonb_build_object('scope', p_scope, 'client', p_client));
  perform app.notify_staff('staff_api_access', array['admin'], jsonb_build_object('staff_first_name', app.first_name(s.name), 'key_label', left(trim(p_label), 80), 'scope_label', case p_scope when 'write' then 'read and change' else 'read only' end),
    s.name || ' connected ' || left(trim(p_label), 80), '/admin/api', 'normal', null);
  return jsonb_build_object('token', v, 'expires_in', coalesce(p_days, 0) * 86400);
end $$;
create function app.api_key_create(p jsonb) returns jsonb language sql security definer set search_path = app as $$
  select app.api_token_new(app.staff_now(), p ->> 'label', coalesce(p ->> 'scope', 'read'), null, null) $$;
create function app.api_key_revoke(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  update app.api_key set revoked_at = now() where id = (p ->> 'id')::uuid and revoked_at is null and (staff_id = app.staff_now() or app.staff_role_now() = 'admin');
  if not found then raise exception 'That key was not found or is already turned off.' using errcode = 'P0001'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'api_key_revoked', p ->> 'id', '{}');
  return jsonb_build_object('ok', true);
end $$;
create function app.staff_role_now() returns text language sql stable set search_path = app as $$ select nullif(current_setting('app.staff_role', true), '') $$;
create function app.api_keys_list(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('rows', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'label', k.label, 'tail', k.tail, 'scope', k.scope, 'who', s.name, 'mine', k.staff_id = app.staff_now(), 'client', c.name,
      'created_at', k.created_at, 'expires_at', k.expires_at, 'last_used_at', k.last_used_at, 'calls', k.calls, 'revoked_at', k.revoked_at) order by k.created_at desc)
    from app.api_key k join app.staff s on s.id = k.staff_id left join app.oauth_client c on c.id = k.client_id
    where (k.staff_id = app.staff_now() or app.staff_role_now() = 'admin') and (k.revoked_at is null or k.revoked_at > now() - interval '30 days')), '[]'),
    'enabled', app.setting_bool('api_access_enabled', true), 'per_minute', app.setting_num('api_calls_per_minute', 60)) $$;

-- Every API call: the key, its person (still active), the switch and the per-minute limit.
create function app.api_auth(p_token_hash text) returns jsonb
language plpgsql security definer set search_path = app as $$
declare k app.api_key; s app.staff;
begin
  select * into k from app.api_key where token_hash = p_token_hash;
  if k.id is null or k.revoked_at is not null or (k.expires_at is not null and k.expires_at < now()) then return jsonb_build_object('ok', false, 'status', 401, 'message', 'This key is not valid. Connect again or make a new key.'); end if;
  select * into s from app.staff where id = k.staff_id and active;
  if s.id is null then return jsonb_build_object('ok', false, 'status', 401, 'message', 'The person this key belongs to no longer has access.'); end if;
  if not app.setting_bool('api_access_enabled', true) then return jsonb_build_object('ok', false, 'status', 403, 'message', 'API access is switched off.'); end if;
  if not app.rate_limit('api:' || k.id, app.setting_num('api_calls_per_minute', 60)::integer, interval '1 minute') then return jsonb_build_object('ok', false, 'status', 429, 'message', 'Too many calls this minute. Wait a little.'); end if;
  update app.api_key set last_used_at = now(), calls = calls + 1 where id = k.id;
  if k.client_id is not null then update app.oauth_client set last_used_at = now() where id = k.client_id; end if;
  return jsonb_build_object('ok', true, 'key_id', k.id, 'staff_id', k.staff_id, 'role', case when s.owner then 'admin' else s.role end, 'scope', k.scope, 'name', s.name);
end $$;

create function app.oauth_client_register(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_uris text[] := array(select jsonb_array_elements_text(coalesce(p -> 'redirect_uris', '[]'))); u text; v_id text;
begin
  if not app.setting_bool('api_access_enabled', true) then raise exception 'API access is switched off.' using errcode = 'P0001'; end if;
  if cardinality(v_uris) not between 1 and 5 then raise exception 'Give one to five redirect addresses.' using errcode = 'P0001'; end if;
  foreach u in array v_uris loop
    if u !~ '^https://[a-z0-9.-]+(:[0-9]+)?/[^\s#]*$' and u !~ '^http://(localhost|127\.0\.0\.1)(:[0-9]+)?/[^\s#]*$' then raise exception 'Redirect addresses must use https.' using errcode = 'P0001'; end if;
  end loop;
  if (select count(*) from app.oauth_client where created_at > now() - interval '1 day') >= 50 then raise exception 'Too many new apps today.' using errcode = 'P0001'; end if;
  insert into app.oauth_client (name, redirect_uris) values (left(coalesce(nullif(trim(p ->> 'client_name'), ''), 'Assistant'), 80), v_uris) returning id into v_id;
  return jsonb_build_object('client_id', v_id, 'client_name', left(coalesce(nullif(trim(p ->> 'client_name'), ''), 'Assistant'), 80), 'redirect_uris', to_jsonb(v_uris));
end $$;
create function app.oauth_client_get(p_id text) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('id', id, 'name', name, 'redirect_uris', to_jsonb(redirect_uris)) from app.oauth_client where id = p_id $$;
create function app.oauth_code_new(p jsonb) returns text
language plpgsql security definer set search_path = app as $$
declare v text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''); c app.oauth_client;
begin
  select * into c from app.oauth_client where id = p ->> 'client_id';
  if c.id is null or not ((p ->> 'redirect_uri') = any (c.redirect_uris)) then raise exception 'This app is not known. Start the connection again.' using errcode = 'P0001'; end if;
  if not exists (select 1 from app.staff where id = (p ->> 'staff_id')::uuid and active) then raise exception 'You do not have access.' using errcode = '42501'; end if;
  insert into app.oauth_code (code_hash, client_id, staff_id, redirect_uri, challenge, scope, expires_at)
  values (app.token_hash(v), c.id, (p ->> 'staff_id')::uuid, p ->> 'redirect_uri', p ->> 'challenge', case when p ->> 'scope' = 'write' then 'write' else 'read' end, now() + interval '5 minutes');
  return v;
end $$;
-- The token exchange: the code once, within five minutes, from the same app and address, with the PKCE proof.
create function app.oauth_code_use(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare o app.oauth_code; c app.oauth_client;
begin
  update app.oauth_code set used_at = now() where code_hash = app.token_hash(coalesce(p ->> 'code', '')) and used_at is null returning * into o;
  if o.code_hash is null or o.expires_at < now() or o.client_id <> p ->> 'client_id' or o.redirect_uri <> p ->> 'redirect_uri' or o.challenge <> p ->> 'verifier_s256' then
    return jsonb_build_object('error', 'invalid_grant'); end if;
  select * into c from app.oauth_client where id = o.client_id;
  return app.api_token_new(o.staff_id, c.name, o.scope, c.id, greatest(app.setting_num('api_token_days', 90)::integer, 1));
end $$;

create function app.api_preview_new(p_key uuid, p_tool text, p_args jsonb) returns uuid language sql security definer set search_path = app as $$
  insert into app.api_preview (key_id, tool, args) values (p_key, p_tool, coalesce(p_args, '{}')) returning id $$;
create function app.api_preview_use(p_key uuid, p_id uuid, p_tool text, p_args jsonb) returns boolean
language plpgsql security definer set search_path = app as $$
begin
  update app.api_preview set used_at = now() where id = p_id and key_id = p_key and tool = p_tool and args = coalesce(p_args, '{}') and used_at is null and created_at > now() - interval '15 minutes';
  return found;
end $$;

-- ------------------------------------------------------------------ inbound email
create table app.inbound_email (
  id          uuid primary key default gen_random_uuid(),
  message_id  text unique check (length(message_id) <= 300),
  from_address text not null,
  to_address  text,
  subject     text,
  body        text not null,
  matched     text not null check (matched in ('sale', 'lead', 'new_lead', 'ignored')),
  sale_id     uuid references app.sale (id) on delete set null,
  lead_id     uuid references app.lead (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index inbound_email_sale on app.inbound_email (sale_id);
create index inbound_email_lead on app.inbound_email (lead_id);
alter table app.inbound_email enable row level security;
revoke all on app.inbound_email from public, anon, authenticated;
insert into app.notification_type (code, audience, category, label) values ('staff_lead_email', 'staff', 'staff', 'Email from a lead');

create function app.inbound_email_take(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_from text := lower(trim(p ->> 'from')); v_body text := left(trim(coalesce(p ->> 'text', '')), 3800); v_subject text := left(trim(coalesce(p ->> 'subject', '')), 200);
  v_seller uuid; s app.sale; l app.lead; v_lead jsonb;
begin
  if not app.setting_bool('inbound_email_on', true) then return jsonb_build_object('matched', 'ignored'); end if;
  if v_from !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or v_from like '%@buybackprogram.ca' or coalesce((p ->> 'auto')::boolean, false) then return jsonb_build_object('matched', 'ignored'); end if;
  if p ->> 'message_id' is not null and exists (select 1 from app.inbound_email where message_id = p ->> 'message_id') then return jsonb_build_object('matched', 'ignored', 'repeat', true); end if;
  if length(v_body) < 2 then v_body := coalesce(nullif(v_subject, ''), '(empty email)'); end if;
  v_seller := app.seller_for_email(v_from);
  select x.* into s from app.sale x left join app.lead ld on ld.id = x.lead_id
  where (x.seller_id = v_seller or lower(ld.email) = v_from) and x.status not in ('paid_out', 'closed', 'declined', 'expired', 'returned', 'cancelled') order by x.updated_at desc limit 1;
  if s.id is not null then
    perform app.sale_message_from_seller(s.id, case when v_subject <> '' and v_subject !~* '^re:' then v_subject || E'\n\n' else '' end || v_body);
    insert into app.inbound_email (message_id, from_address, to_address, subject, body, matched, sale_id) values (p ->> 'message_id', v_from, p ->> 'to', v_subject, v_body, 'sale', s.id);
    return jsonb_build_object('matched', 'sale', 'sale_id', s.id);
  end if;
  select * into l from app.lead where lower(email) = v_from and status not in ('won', 'lost', 'spam') order by created_at desc limit 1;
  if l.id is not null then
    insert into app.lead_note (lead_id, body, kind) values (l.id, left('Email: ' || case when v_subject <> '' then v_subject || E'\n' else '' end || v_body, 2000), 'email');
    update app.lead set last_contact_at = now(), updated_at = now() where id = l.id;
    perform app.notify_staff('staff_lead_email', array['sales'], jsonb_build_object('lead_id', l.id, 'first_name', app.first_name(l.name), 'first_line', left(v_body, 160)),
      app.first_name(coalesce(l.name, 'A lead')) || ' replied by email', '/staff/leads/' || l.id, 'normal', 'lead-email:' || coalesce(p ->> 'message_id', gen_random_uuid()::text));
    insert into app.inbound_email (message_id, from_address, to_address, subject, body, matched, lead_id) values (p ->> 'message_id', v_from, p ->> 'to', v_subject, v_body, 'lead', l.id);
    perform app.live_bump(array['leads']);
    return jsonb_build_object('matched', 'lead', 'lead_id', l.id);
  end if;
  v_lead := app.lead_capture(jsonb_build_object('kind', 'contact', 'form', 'contact', 'name', nullif(left(trim(p ->> 'name'), 120), ''), 'email', v_from, 'source', 'email',
    'message', left(case when v_subject <> '' then v_subject || E'\n\n' else '' end || v_body, 2000), 'dedupe_key', 'inbound:' || coalesce(p ->> 'message_id', gen_random_uuid()::text)));
  insert into app.inbound_email (message_id, from_address, to_address, subject, body, matched, lead_id) values (p ->> 'message_id', v_from, p ->> 'to', v_subject, v_body, 'new_lead', (v_lead ->> 'id')::uuid);
  return jsonb_build_object('matched', 'new_lead', 'lead_id', v_lead ->> 'id');
end $$;

-- ------------------------------------------------------------------ door routes for this release
insert into app.door_route (route, fn, roles, refusal) values
  ('admin_read:usage_view', 'app.usage_view', null, null),
  ('admin_read:usage_banner', 'app.usage_banner', null, null),
  ('admin_do:usage_rule_set', 'app.usage_rule_set', null, null),
  ('admin_do:seller_merge', 'app.seller_merge', null, null),
  ('staff_read:api_keys_list', 'app.api_keys_list', null, null),
  ('admin_do:api_key_create', 'app.api_key_create', null, null),
  ('staff_do:api_key_revoke', 'app.api_key_revoke', null, null);

revoke all on function app.usage_limit(app.usage_rule), app.usage_money(numeric), app.usage_amount(app.usage_rule, numeric), app.usage_set(text, numeric, boolean), app.usage_paused(text), app.usage_collect(jsonb),
  app.usage_view(jsonb), app.usage_banner(jsonb), app.usage_rule_set(jsonb), app.seller_for_email(text), app.seller_attach_earlier(uuid), app.seller_merge(jsonb), app.phone_code_start(text, text), app.phone_code_verify(text, text),
  app.seller_oauth(jsonb), app.signin_methods(), app.api_token_new(uuid, text, text, text, integer), app.api_key_create(jsonb), app.api_key_revoke(jsonb), app.staff_role_now(), app.api_keys_list(jsonb), app.api_auth(text),
  app.oauth_client_register(jsonb), app.oauth_client_get(text), app.oauth_code_new(jsonb), app.oauth_code_use(jsonb), app.api_preview_new(uuid, text, jsonb), app.api_preview_use(uuid, uuid, text, jsonb), app.inbound_email_take(jsonb)
  from public, anon, authenticated;
grant execute on function app.usage_collect(jsonb), app.usage_paused(text), app.usage_set(text, numeric, boolean), app.phone_code_start(text, text), app.phone_code_verify(text, text), app.seller_oauth(jsonb), app.signin_methods(),
  app.api_auth(text), app.oauth_client_register(jsonb), app.oauth_client_get(text), app.oauth_code_new(jsonb), app.oauth_code_use(jsonb), app.api_preview_new(uuid, text, jsonb), app.api_preview_use(uuid, uuid, text, jsonb),
  app.inbound_email_take(jsonb) to service_role;
update app.schema_marker set version = 40, applied_at = now();
