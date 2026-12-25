-- 0110: a public page for each Sales person at /p/<handle>, and its plans Free and Pro (REQ-115).
-- From the kit's sql/plans.sql.tmpl and sql/personal-page.sql.tmpl (0.60.3), with this brand's rules at the end.
-- What changes: Sales and Admins may publish one page each: who they are, up to ten device types or models we buy with their live
-- price, and a form. A form sent through a page, or from this site after a visit to one, gives the lead to that person at once, as if
-- they had claimed it: the claim, reply and commission rules stay the ones we have. Pro (own web address, no "Powered by" line, no
-- limit) is only included by an Admin: this business takes no card payments in, so the card part of the kit's plans is not installed
-- (it needs the payment tables of sql/payments.sql.tmpl, whose app.payout is another table here) and the switch "on sale" is refused.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;

-- ---------------------------------------------------------------- plans (kit sql/plans.sql.tmpl 0.60.3, without its card part)
create table app.plan_setting (
  one        boolean primary key default true check (one),
  value      jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into app.plan_setting (value) values ($j${
  "on": false, "currency": "cad", "grace_days": 7, "retry_hours": [24, 72, 120], "warn_days": 2,
  "plans": [
    {"key": "free", "family": "site", "name": "Free", "blurb": "Your page on the BuyBack Program address.", "price_cents": 0, "period": "month", "active": true,
     "features": [], "limits": {"items": 10}},
    {"key": "pro", "family": "site", "name": "Pro", "blurb": "Your own web address, and every model you like.", "price_cents": 1500, "period": "month", "active": true,
     "features": ["own_domain", "no_badge"], "limits": {"items": null}}
  ],
  "page": {"on": true, "ref_days": 30, "reserved": ["buyback", "buybackprogram", "buyback-program", "almash", "sell", "worth", "offer", "offers", "sale", "quote", "quotes", "payout", "payouts", "devices", "business", "intake", "prices"], "blocked_words": ["almash"]}
}$j$);

create table app.plan_subscription (
  id          uuid primary key default gen_random_uuid(),
  subject     uuid not null,
  family      text not null check (family ~ '^[a-z][a-z0-9_]{1,30}$'),
  plan        text not null check (plan ~ '^[a-z][a-z0-9_]{1,30}$'),
  source      text not null check (source in ('card', 'granted')),
  -- pending: the first payment is not in. active, past_due (a renewal failed, inside the grace). ended: back on free.
  status      text not null check (status in ('pending', 'active', 'past_due', 'ended')),
  party_id    uuid,
  email       text,
  name        text,
  price_cents bigint not null check (price_cents >= 0),
  currency    text not null default 'cad' check (currency ~ '^[a-z]{3}$'),
  period      text not null default 'month' check (period in ('month', 'year')),
  -- a period ends at anchor + (its number - anchor_no) months, so the 31st stays the 31st
  anchor      timestamptz,
  anchor_no   integer not null default 0,
  periods     integer not null default 0 check (periods >= 0),
  period_end  timestamptz,
  cancel_at_period_end boolean not null default false,
  failed_at   timestamptz,
  grace_until timestamptz,
  next_try_at timestamptz,
  claimed_at  timestamptz,
  granted_by  uuid,
  note        text check (length(note) <= 300),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  ended_at    timestamptz,
  end_reason  text check (end_reason in ('cancelled', 'unpaid', 'replaced', 'abandoned', 'grant_over', 'grant_removed', 'closed')),
  check (source <> 'card' or (party_id is not null and price_cents > 0)),
  check (status not in ('active', 'past_due') or source = 'granted' or (anchor is not null and period_end is not null)),
  check ((status = 'ended') = (ended_at is not null))
);
create unique index plan_subscription_live on app.plan_subscription (subject, family) where status in ('active', 'past_due');
create unique index plan_subscription_pending on app.plan_subscription (subject, family) where status = 'pending';
create index plan_subscription_due on app.plan_subscription (period_end) where status in ('active', 'past_due');
create index plan_subscription_subject on app.plan_subscription (subject, created_at desc);

-- What happened, once each (the dedupe key): the notices are sent from here in the same transaction.
create table app.plan_event (
  id              bigint generated always as identity primary key,
  at              timestamptz not null default now(),
  subscription_id uuid not null references app.plan_subscription (id) on delete cascade,
  kind            text not null,
  dedupe          text not null unique,
  data            jsonb not null default '{}'::jsonb
);
create index plan_event_subscription on app.plan_event (subscription_id, at desc);

-- ---------------------------------------------------------------- the settings row
create function app.plan_config() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select value from app.plan_setting where one $$;

create function app.plan_row(p_key text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select x from jsonb_array_elements(app.plan_config() -> 'plans') x where x ->> 'key' = p_key $$;

create function app.plan_free(p_family text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select x from jsonb_array_elements(app.plan_config() -> 'plans') x where x ->> 'family' = p_family and (x ->> 'price_cents')::bigint = 0 limit 1 $$;

-- Refuses a settings row the rules below could not run on, in plain words.
create function app.plan_config_check(v jsonb) returns void language plpgsql stable set search_path = app, pg_temp as $$
declare x jsonb; f text; keys text[]; n integer;
begin
  if v ->> 'on' = 'true' then raise exception 'BuyBack Program takes no card payments, so Pro cannot be on sale. Include it for a person instead.' using errcode = '22023'; end if;
  if jsonb_typeof(v -> 'on') is distinct from 'boolean' or coalesce(v ->> 'currency', '') <> 'cad' then raise exception 'Say if plans are on. The currency is cad: the card charge knows no other yet.' using errcode = '22023'; end if;
  if coalesce(v ->> 'grace_days', '') !~ '^[0-9]{1,2}$' or coalesce(v ->> 'warn_days', '') !~ '^[0-9]{1,2}$' then raise exception 'The grace days and the reminder days are whole numbers from 0 to 99.' using errcode = '22023'; end if;
  if jsonb_typeof(v -> 'retry_hours') is distinct from 'array' or jsonb_array_length(v -> 'retry_hours') > 10
     or exists (select 1 from jsonb_array_elements_text(v -> 'retry_hours') h where h !~ '^[1-9][0-9]{0,2}$') then raise exception 'The retry hours are a list of whole hours, like 24, 72, 120.' using errcode = '22023'; end if;
  if jsonb_typeof(v -> 'plans') is distinct from 'array' then raise exception 'Add at least one free plan.' using errcode = '22023'; end if;
  for x in select * from jsonb_array_elements(v -> 'plans') loop
    if coalesce(x ->> 'key', '') !~ '^[a-z][a-z0-9_]{1,30}$' or coalesce(x ->> 'family', '') !~ '^[a-z][a-z0-9_]{1,30}$' then raise exception 'A plan needs a key and a family in small letters.' using errcode = '22023'; end if;
    if length(coalesce(x ->> 'name', '')) not between 1 and 40 or length(coalesce(x ->> 'blurb', '')) > 200 then raise exception 'A plan name is 1 to 40 letters and its line at most 200.' using errcode = '22023'; end if;
    if coalesce(x ->> 'price_cents', '') !~ '^[0-9]{1,8}$' or coalesce(x ->> 'period', '') not in ('month', 'year') then raise exception '%: the price is whole cents, for a month or a year.', x ->> 'name' using errcode = '22023'; end if;
    if jsonb_typeof(x -> 'active') is distinct from 'boolean' or jsonb_typeof(x -> 'features') is distinct from 'array' or jsonb_typeof(x -> 'limits') is distinct from 'object' then
      raise exception '%: say if it is on sale, its features and its limits.', x ->> 'name' using errcode = '22023'; end if;
    if exists (select 1 from jsonb_each_text(x -> 'limits') l where l.value is not null and l.value !~ '^[0-9]{1,7}$') then raise exception '%: a limit is a whole number, or empty for no limit.', x ->> 'name' using errcode = '22023'; end if;
  end loop;
  if (select count(distinct y ->> 'key') from jsonb_array_elements(v -> 'plans') y) <> jsonb_array_length(v -> 'plans') then raise exception 'Two plans have the same key.' using errcode = '22023'; end if;
  if jsonb_array_length(v -> 'plans') = 0 then raise exception 'Add at least one free plan.' using errcode = '22023'; end if;
  for f in select distinct y ->> 'family' from jsonb_array_elements(v -> 'plans') y loop
    select count(*) into n from jsonb_array_elements(v -> 'plans') y where y ->> 'family' = f and (y ->> 'price_cents')::bigint = 0;
    if n <> 1 then raise exception 'Each family of plans has exactly one free plan (%).', f using errcode = '22023'; end if;
    -- a limit left out of one plan would read as "no limit" by accident
    select array_agg(distinct k) into keys from jsonb_array_elements(v -> 'plans') y, jsonb_object_keys(y -> 'limits') k where y ->> 'family' = f;
    if exists (select 1 from jsonb_array_elements(v -> 'plans') y where y ->> 'family' = f and not (y -> 'limits') ?& coalesce(keys, '{}')) then
      raise exception 'Every plan of a family names the same limits (empty for no limit).' using errcode = '22023'; end if;
  end loop;
end $$;

create function app.plan_need_admin(p_staff uuid) returns void language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from app.staff s where s.id = p_staff and s.active and s.suspended_at is null and (s.role in ('sales', 'admin') or s.owner) and not app.staff_is_agent(s.id) and coalesce(s.role = 'admin' or s.owner, false)) then raise exception 'This is for administrators.' using errcode = '42501'; end if;
end $$;

-- Admin saves the settings row. A new price is for new subscriptions; a running one keeps the price it was bought at.
create function app.plan_settings_set(p_staff uuid, p_value jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_gone text;
begin
  perform app.plan_need_admin(p_staff);
  perform app.plan_config_check(p_value);
  select string_agg(distinct s.plan, ', ') into v_gone from app.plan_subscription s where s.status <> 'ended'
    and not exists (select 1 from jsonb_array_elements(p_value -> 'plans') y where y ->> 'key' = s.plan and y ->> 'family' = s.family and (y ->> 'price_cents')::bigint > 0);
  if v_gone is not null then raise exception 'People are on this plan (%). Take it off sale instead of removing it.', v_gone using errcode = '22023'; end if;
  update app.plan_setting set value = p_value, updated_at = now(), updated_by = p_staff where one;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'plans.settings', 'plans', p_value);
  perform app.live_bump(array['plans']);
  return p_value;
end $$;

-- ---------------------------------------------------------------- what a subject has now
-- A renewal the tick has not reached yet keeps the plan on, but never longer than the grace days.
create function app.plan_is_live(s app.plan_subscription) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(case s.status
    when 'active' then s.period_end is null or s.period_end > now()
      or (s.source = 'card' and not s.cancel_at_period_end and s.period_end > now() - make_interval(days => (app.plan_config() ->> 'grace_days')::integer))
    when 'past_due' then s.grace_until > now() end, false) $$;

create function app.plan_of(p_subject uuid, p_family text default 'site') returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((select app.plan_row(s.plan) from app.plan_subscription s where s.subject = p_subject and s.family = p_family and s.status in ('active', 'past_due') and app.plan_is_live(s)), app.plan_free(p_family)) $$;

-- Does this subject's plan include the feature? A feature no plan names is a typing mistake, so it raises and never answers.
create function app.plan_allows(p_subject uuid, p_feature text) returns boolean language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from jsonb_array_elements(app.plan_config() -> 'plans') x where x -> 'features' ? p_feature) then raise exception 'No plan has the feature %.', p_feature using errcode = '22023'; end if;
  return exists (select 1 from (select distinct x ->> 'family' as f from jsonb_array_elements(app.plan_config() -> 'plans') x) fam where app.plan_of(p_subject, fam.f) -> 'features' ? p_feature);
end $$;

-- The number this subject's plan allows; null means no limit.
create function app.plan_limit(p_subject uuid, p_key text) returns integer language plpgsql stable security definer set search_path = app, pg_temp as $$
declare f text;
begin
  select x ->> 'family' into f from jsonb_array_elements(app.plan_config() -> 'plans') x where x -> 'limits' ? p_key order by 1 limit 1;
  if f is null then raise exception 'No plan has the limit %.', p_key using errcode = '22023'; end if;
  return (app.plan_of(p_subject, f) -> 'limits' ->> p_key)::integer;
end $$;

-- BuyBack: an email in this brand's theme (staff_plan_granted, staff_plan_ended) and an alert, only while the person may have a page.
create function app.plan_tell(p jsonb) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v_until text := app.day_text((p ->> 'period_end')::timestamptz - interval '1 second'); v_who uuid := (p ->> 'subject')::uuid;
begin
  if p ->> 'kind' not in ('granted', 'ended') or not app.page_subject_ok('staff', v_who) then return; end if;
  perform app.page_tell(v_who, 'staff_plan_' || (p ->> 'kind'), jsonb_build_object('plan_name', p ->> 'plan_name', 'until', coalesce(v_until, ''), 'has_until', v_until is not null and p ->> 'kind' = 'granted'),
    case p ->> 'kind' when 'granted' then (p ->> 'plan_name') || ' is included for your page' || coalesce(' until ' || v_until, '') else 'Your page is on the Free plan' end, 'plan:' || (p ->> 'dedupe'));
end $$;

create function app.plan_log(s app.plan_subscription, p_kind text, p_dedupe text, p_data jsonb default '{}'::jsonb) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb;
begin
  v := jsonb_build_object('kind', p_kind, 'dedupe', p_dedupe, 'subscription_id', s.id, 'subject', s.subject, 'plan', s.plan, 'plan_name', coalesce(app.plan_row(s.plan) ->> 'name', s.plan), 'email', s.email, 'name', s.name,
    'amount_cents', s.price_cents, 'currency', s.currency, 'period_end', s.period_end, 'grace_until', s.grace_until) || p_data;
  insert into app.plan_event (subscription_id, kind, dedupe, data) values (s.id, p_kind, p_dedupe, v) on conflict (dedupe) do nothing;
  if found then perform app.plan_tell(v); end if;
  perform app.live_bump(array['plans']);
end $$;

-- Pro is over: the page goes back to what Free shows.
create function app.plan_end(p_id uuid, p_reason text) returns app.plan_subscription language sql security definer set search_path = app, pg_temp as $$
  update app.plan_subscription set status = 'ended', ended_at = now(), end_reason = p_reason, updated_at = now() where id = p_id and status <> 'ended' returning * $$;

-- The tick: an included plan that reached its last day ends.
create function app.plan_sweep() returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription; n integer := 0;
begin
  for s in select * from app.plan_subscription where status = 'active' and source = 'granted' and period_end <= now() for update skip locked loop
    s := app.plan_end(s.id, 'grant_over');
    perform app.plan_log(s, 'ended', 'ended:' || s.id, jsonb_build_object('reason', s.end_reason));
    n := n + 1;
  end loop;
  return jsonb_build_object('ended', n);
end $$;

-- ---------------------------------------------------------------- Admin: include a plan at no charge, or take it back
-- p: subject, plan, until (a date, empty: no end), email, name, note
create function app.plan_grant(p_staff uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_plan jsonb := app.plan_row(p ->> 'plan'); v_subject uuid := (p ->> 'subject')::uuid; v_until timestamptz; s app.plan_subscription; n app.plan_subscription;
begin
  perform app.plan_need_admin(p_staff);
  if v_subject is null or v_plan is null or (v_plan ->> 'price_cents')::bigint = 0 then raise exception 'Choose who gets it and a paid plan.' using errcode = '22023'; end if;
  if nullif(p ->> 'until', '') is not null then v_until := ((p ->> 'until')::date + 1)::timestamp at time zone 'America/Toronto'; end if;
  if v_until <= now() then raise exception 'Choose an end date from today on, or leave it empty.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('plan:' || v_subject || ':' || (v_plan ->> 'family'), 0));
  select * into s from app.plan_subscription where subject = v_subject and family = v_plan ->> 'family' and status in ('active', 'past_due') for update;
  if s.claimed_at > now() - interval '10 minutes' then raise exception 'A payment for this plan is being taken right now. Try again in a few minutes.' using errcode = '22023'; end if;
  -- a pay link still open for this owner closes: paid after all, the money goes back
  perform app.plan_end(u.id, 'replaced') from app.plan_subscription u where u.subject = v_subject and u.family = v_plan ->> 'family' and u.status = 'pending';
  if s.id is not null then perform app.plan_end(s.id, 'replaced'); end if;
  insert into app.plan_subscription (subject, family, plan, source, status, email, name, price_cents, currency, period, anchor, period_end, granted_by, note)
  values (v_subject, v_plan ->> 'family', v_plan ->> 'key', 'granted', 'active', coalesce(lower(nullif(btrim(p ->> 'email'), '')), s.email), coalesce(nullif(btrim(p ->> 'name'), ''), s.name), 0, app.plan_config() ->> 'currency', v_plan ->> 'period',
    now(), v_until, p_staff, left(p ->> 'note', 300)) returning * into n;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'plan.grant', v_subject::text, jsonb_build_object('plan', n.plan, 'until', v_until, 'replaced', s.id));
  perform app.plan_log(n, 'granted', 'granted:' || n.id);
  return jsonb_build_object('ok', true, 'id', n.id, 'until', v_until);
end $$;

create function app.plan_grant_end(p_staff uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription;
begin
  perform app.plan_need_admin(p_staff);
  select * into s from app.plan_subscription where subject = (p ->> 'subject')::uuid and family = coalesce(nullif(p ->> 'family', ''), 'site') and status = 'active' and source = 'granted' for update;
  if s.id is null then raise exception 'No included plan was found.' using errcode = '22023'; end if;
  s := app.plan_end(s.id, 'grant_removed');
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'plan.grant_end', s.subject::text, jsonb_build_object('plan', s.plan));
  perform app.plan_log(s, 'ended', 'ended:' || s.id, jsonb_build_object('reason', s.end_reason));
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- what the screens read
create function app.plan_view(p_subject uuid, p_family text default 'site') returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('on', (app.plan_config() ->> 'on')::boolean, 'currency', app.plan_config() ->> 'currency', 'grace_days', (app.plan_config() ->> 'grace_days')::integer,
    'plans', (select coalesce(jsonb_agg(x order by (x ->> 'price_cents')::bigint), '[]'::jsonb) from jsonb_array_elements(app.plan_config() -> 'plans') x
               where x ->> 'family' = p_family and ((x ->> 'active')::boolean or x ->> 'key' = (select s.plan from app.plan_subscription s where s.subject = p_subject and s.family = p_family and s.status in ('active', 'past_due')))),
    'current', app.plan_of(p_subject, p_family) ->> 'key',
    'subscription', (select jsonb_build_object('plan', plan, 'status', status, 'source', source, 'price_cents', price_cents, 'period', period, 'period_end', period_end, 'cancel_at_period_end', cancel_at_period_end,
        'grace_until', grace_until, 'paying', false, 'live', app.plan_is_live(s)) from app.plan_subscription s where s.subject = p_subject and s.family = p_family and s.status in ('active', 'past_due')),
    'card', null, 'receipts', '[]'::jsonb) $$;

-- ---------------------------------------------------------------- pages (kit sql/personal-page.sql.tmpl 0.60.3)
create table app.personal_page (
  id          uuid primary key default gen_random_uuid(),
  subject     uuid not null unique,
  kind        text not null check (kind in ('staff', 'owner')),
  handle      text not null unique check (handle ~ '^[a-z0-9](-?[a-z0-9]){2,29}$'),
  name        text not null check (length(name) between 2 and 60),
  headline    text check (length(headline) <= 100),
  bio         text check (length(bio) <= 800),
  photo_key   text check (photo_key ~ '^[a-z0-9][a-z0-9/_-]{0,180}\.(jpg|jpeg|png|webp)$' and photo_key !~ '//'),
  items       text[] not null default '{}' check (cardinality(items) <= 200),
  status      text not null default 'draft' check (status in ('draft', 'live')),
  taken_down_at     timestamptz,
  taken_down_reason text check (length(taken_down_reason) <= 300),
  custom_domain     text unique check (custom_domain ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$'),
  domain_token      text check (domain_token ~ '^[0-9a-f]{32}$'),
  domain_verified_at timestamptz,
  domain_checked_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check ((custom_domain is null) = (domain_token is null))
);

-- ---------------------------------------------------------------- hooks
-- No owner has a page until the brand says which ones may: replace it where owners have pages.
create function app.page_owner_ok(p_subject uuid) returns boolean language sql stable security definer set search_path = app, pg_temp as $$ select false $$;
-- The stored photo a person may show: one the server put in their own folder, pages/<subject>/.
create function app.page_photo_ok(p_subject uuid, p_key text) returns boolean language sql stable security definer set search_path = app, pg_temp as $$ select starts_with(p_key, 'pages/' || p_subject || '/') $$;
-- BuyBack: a device type or a model we buy, as app.catalogue() lists them.
create function app.page_items_ok(p_subject uuid, p_items text[]) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select not exists (select 1 from unnest(p_items) i where not exists (select 1 from app.device_type t where t.active and i = 'type:' || t.id)
    and not exists (select 1 from app.device_model m join app.device_type t on t.id = m.type_id and t.active where m.active and i = 'model:' || m.slug)) $$;
-- BuyBack: the page's form runs through the one lead rule of the site (emails, consent, alerts); the same words twice in a day are one lead.
create function app.page_lead_new(g app.personal_page, p jsonb) returns uuid language sql security definer set search_path = app, pg_temp as $$
  select (app.lead_capture(jsonb_build_object('kind', 'contact', 'form', 'page', 'name', p ->> 'name', 'email', p ->> 'email', 'phone', p ->> 'phone', 'message', p ->> 'message', 'source', 'page:' || g.handle,
    'path', '/p/' || g.handle, 'page', g.handle, 'dedupe_key', 'page:' || md5(concat_ws('|', g.handle, lower(p ->> 'email'), p ->> 'phone', p ->> 'message', app.today_toronto())))) ->> 'id')::uuid $$;

-- ---------------------------------------------------------------- rules
-- What the plan gives a page. A brand whose plans do not name a page feature gives it to nobody, and has no item limit of its own.
create function app.page_allows(p_subject uuid, p_feature text) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select case when exists (select 1 from jsonb_array_elements(app.plan_config() -> 'plans') x where x -> 'features' ? p_feature) then app.plan_allows(p_subject, p_feature) else false end $$;
create function app.page_item_limit(p_subject uuid) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select case when exists (select 1 from jsonb_array_elements(app.plan_config() -> 'plans') x where x -> 'limits' ? 'items') then app.plan_limit(p_subject, 'items') end $$;
create function app.page_subject_ok(p_kind text, p_subject uuid) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select case p_kind when 'staff' then exists (select 1 from app.staff s where s.id = p_subject and s.active and s.suspended_at is null and (s.role in ('sales', 'admin') or s.owner) and not app.staff_is_agent(s.id)) 
    else app.page_owner_ok(p_subject) and not exists (select 1 from app.staff s where s.id = p_subject) end $$;   -- a staff member's page is a staff page: it goes when they do
create function app.page_handle_reserved(p_handle text) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select p_handle = any (array['about', 'account', 'accounts', 'admin', 'administrator', 'api', 'app', 'apps', 'assets', 'auth', 'billing', 'blog', 'book', 'booking', 'bookings', 'careers', 'cdn', 'checkout', 'contact', 'dashboard',
      'dev', 'edit', 'email', 'faq', 'finance', 'ftp', 'guide', 'guides', 'help', 'home', 'hub', 'info', 'internal', 'invoice', 'legal', 'login', 'logout', 'mail', 'me', 'my', 'new', 'news', 'null', 'official', 'owner', 'owners', 'page', 'pages',
      'partner', 'partners', 'pay', 'payment', 'payments', 'portal', 'press', 'privacy', 'root', 'sales', 'search', 'secure', 'security', 'settings', 'shop', 'sign-in', 'sign-up', 'signin', 'signup', 'site', 'smtp', 'sso', 'staff', 'staging',
      'static', 'status', 'store', 'stores', 'support', 'system', 'team', 'terms', 'test', 'undefined', 'webmaster', 'www'])
    or coalesce(app.plan_config() #> '{page,reserved}' ? p_handle, false) $$;
-- Plain text: trimmed, control characters out, runs of blank lines closed; anything that looks like markup is refused.
create function app.page_text(p text, p_label text, p_max integer) returns text language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v text := nullif(btrim(regexp_replace(regexp_replace(replace(coalesce(p, ''), E'\r', ''), '[\x01-\x09\x0B-\x1F\x7F]', ' ', 'g'), E'\n{3,}', E'\n\n', 'g')), ''); w text;
begin
  if v ~ '[<>]' then raise exception '%: write plain text, without < or >.', p_label using errcode = 'P0001'; end if;
  if length(v) > p_max then raise exception '%: at most % letters. You have %.', p_label, p_max, length(v) using errcode = 'P0001'; end if;
  for w in select jsonb_array_elements_text(coalesce(app.plan_config() #> '{page,blocked_words}', '[]'::jsonb)) loop
    if w <> '' and position(regexp_replace(lower(w), '[^a-z0-9]', '', 'g') in regexp_replace(lower(coalesce(v, '')), '[^a-z0-9]', '', 'g')) > 0 then raise exception '%: the name % cannot be used here.', p_label, w using errcode = 'P0001'; end if;
  end loop;
  return v;
end $$;
create function app.page_is_live(g app.personal_page) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(g.status = 'live' and g.taken_down_at is null and coalesce((app.plan_config() #>> '{page,on}')::boolean, true) and app.page_subject_ok(g.kind, g.subject), false) $$;
create function app.page_domain_live(g app.personal_page) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(g.custom_domain is not null and g.domain_verified_at is not null and app.page_is_live(g) and app.page_allows(g.subject, 'own_domain'), false) $$;

-- ---------------------------------------------------------------- the editor
create function app.page_get(p_subject uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('on', coalesce((app.plan_config() #>> '{page,on}')::boolean, true), 'item_limit', app.page_item_limit(p_subject), 'own_domain', app.page_allows(p_subject, 'own_domain'),
    'badge', not app.page_allows(p_subject, 'no_badge'),
    'page', (select jsonb_build_object('handle', g.handle, 'name', g.name, 'headline', g.headline, 'bio', g.bio, 'photo_key', g.photo_key, 'items', to_jsonb(g.items), 'status', g.status, 'live', app.page_is_live(g),
        'taken_down', g.taken_down_at is not null, 'taken_down_reason', g.taken_down_reason, 'domain', case when g.custom_domain is not null then jsonb_build_object('name', g.custom_domain, 'token', g.domain_token,
          'verified', g.domain_verified_at is not null, 'checked_at', g.domain_checked_at, 'live', app.page_domain_live(g)) end) from app.personal_page g where g.subject = p_subject)) $$;

-- p: kind (first save only, from the portal the person is signed in to, never from the form), handle, name, headline, bio, items, and
-- photo_key only when a new photo was stored (null takes the photo away). The caller has checked that the session is this subject.
create function app.page_save(p_subject uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare g app.personal_page; v_handle text := lower(btrim(coalesce(p ->> 'handle', ''))); v_name text; v_items text[]; v_limit integer := app.page_item_limit(p_subject);
begin
  if not coalesce((app.plan_config() #>> '{page,on}')::boolean, true) then raise exception 'Personal pages are switched off right now.' using errcode = 'P0001'; end if;
  select * into g from app.personal_page where subject = p_subject for update;
  if not app.page_subject_ok(coalesce(g.kind, p ->> 'kind', ''), p_subject) then raise exception 'You cannot have a page right now.' using errcode = '42501'; end if;
  if v_handle !~ '^[a-z0-9](-?[a-z0-9]){2,29}$' then raise exception 'Choose an address of 3 to 30 small letters, numbers and single dashes, like jordan-lee.' using errcode = 'P0001'; end if;
  if v_handle is distinct from g.handle then
    if app.page_handle_reserved(v_handle) or exists (select 1 from app.personal_page where handle = v_handle) then raise exception 'That address is taken. Choose another.' using errcode = 'P0001'; end if;
    if g.status = 'live' then raise exception 'Unpublish the page before you change its address: people use the old one.' using errcode = 'P0001'; end if;
    perform app.page_text(replace(v_handle, '-', ' '), 'Address', 60);
  end if;
  v_name := app.page_text(p ->> 'name', 'Name', 60);
  if length(coalesce(v_name, '')) < 2 then raise exception 'Write the name people know you by.' using errcode = 'P0001'; end if;
  select coalesce(array_agg(i order by n), '{}') into v_items from (select i, min(n) as n from jsonb_array_elements_text(coalesce(p -> 'items', '[]'::jsonb)) with ordinality as t(i, n) where btrim(i) <> '' group by i) q;
  if cardinality(v_items) > coalesce(v_limit, 200) then raise exception 'Your plan shows % on your page. Choose fewer, or ask an Admin about Pro.', coalesce(v_limit, 200) using errcode = 'P0001'; end if;
  if exists (select 1 from unnest(v_items) i where length(i) > 120) or not app.page_items_ok(p_subject, v_items) then raise exception 'Choose from your own list.' using errcode = 'P0001'; end if;
  if not app.page_photo_ok(p_subject, p ->> 'photo_key') then raise exception 'Upload the photo again as a JPG, PNG or WebP.' using errcode = 'P0001'; end if;
  insert into app.personal_page as t (subject, kind, handle, name, headline, bio, photo_key, items)
  values (p_subject, p ->> 'kind', v_handle, v_name, app.page_text(p ->> 'headline', 'Headline', 100), app.page_text(p ->> 'bio', 'About', 800), case when p ? 'photo_key' then p ->> 'photo_key' else g.photo_key end, v_items)
  on conflict (subject) do update set handle = excluded.handle, name = excluded.name, headline = excluded.headline, bio = excluded.bio, photo_key = excluded.photo_key, items = excluded.items, updated_at = now();
  perform app.live_bump(array['pages']);
  return app.page_get(p_subject);
exception
  when unique_violation then raise exception 'That address is taken. Choose another.' using errcode = 'P0001';
  when check_violation then raise exception 'Upload the photo again as a JPG, PNG or WebP.' using errcode = 'P0001';
end $$;
create function app.page_publish(p_subject uuid, p_live boolean) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare g app.personal_page;
begin
  select * into g from app.personal_page where subject = p_subject for update;
  if g.id is null then raise exception 'Save your page first.' using errcode = 'P0001'; end if;
  if p_live and g.taken_down_at is not null then raise exception 'Your page was taken down: %', coalesce(g.taken_down_reason, 'write to us and we will look at it.') using errcode = 'P0001'; end if;
  if p_live and not app.page_subject_ok(g.kind, p_subject) then raise exception 'You cannot have a page right now.' using errcode = '42501'; end if;
  update app.personal_page set status = case when p_live then 'live' else 'draft' end, updated_at = now() where id = g.id;
  perform app.live_bump(array['pages']);
  return app.page_get(p_subject);
end $$;

-- ---------------------------------------------------------------- Admin
-- p: handle or subject, on (true takes it down, false lifts it), reason
create function app.page_takedown(p_staff uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_on boolean := coalesce((p ->> 'on')::boolean, true); g app.personal_page;
begin
  perform app.plan_need_admin(p_staff);
  if v_on and length(btrim(coalesce(p ->> 'reason', ''))) < 3 then raise exception 'Write the reason: the person sees it.' using errcode = '22023'; end if;
  update app.personal_page set taken_down_at = case when v_on then now() end, taken_down_reason = case when v_on then left(btrim(p ->> 'reason'), 300) end, status = 'draft', updated_at = now() where handle = p ->> 'handle' or subject = (p ->> 'subject')::uuid returning * into g;
  if g.id is null then raise exception 'That page was not found.' using errcode = '22023'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, case when v_on then 'page.takedown' else 'page.lift' end, g.subject::text, jsonb_build_object('handle', g.handle, 'reason', g.taken_down_reason));
  perform app.live_bump(array['pages']);
  return jsonb_build_object('ok', true);
end $$;
create function app.page_list() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('handle', q.handle, 'name', q.name, 'kind', q.kind, 'live', app.page_is_live(q), 'taken_down', q.taken_down_at is not null, 'reason', q.taken_down_reason, 'domain', q.custom_domain,
      'domain_live', app.page_domain_live(q), 'plan', app.plan_of(q.subject) ->> 'key', 'created_at', q.created_at) order by q.created_at desc), '[]'::jsonb)
    from (select * from app.personal_page order by created_at desc limit 500) q $$;

-- ---------------------------------------------------------------- the public page
-- The live page of a handle, or of a host that is somebody's own domain. Null: answer 404.
create function app.page_public(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('handle', g.handle, 'kind', g.kind, 'name', g.name, 'headline', g.headline, 'bio', g.bio, 'photo_key', g.photo_key, 'items', to_jsonb(g.items[1:coalesce(app.page_item_limit(g.subject), 200)]),
      'badge', not app.page_allows(g.subject, 'no_badge'), 'domain', case when app.page_domain_live(g) then g.custom_domain end, 'updated_at', g.updated_at)
    from app.personal_page g
   where app.page_is_live(g) and (g.handle = lower(p ->> 'handle') or (g.custom_domain = lower(p ->> 'host') and app.page_domain_live(g))) limit 1 $$;
-- Caddy's question before it gets a certificate or passes a visitor on (the brand's /internal/tls-allowed).
create function app.page_host_allowed(p_host text) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.personal_page g where g.custom_domain = lower(p_host) and app.page_domain_live(g)) $$;
-- Whose page sent this visitor (the page's cookie): the subject, or null once the page is off.
create function app.page_ref(p_handle text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('subject', g.subject, 'kind', g.kind, 'handle', g.handle) from app.personal_page g where g.handle = lower(p_handle) and app.page_is_live(g) $$;

-- The page's form. p: handle, name, email, phone, message, visitor, rate_key (the server's salted address key).
create function app.page_lead(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare g app.personal_page; v_email text := lower(nullif(btrim(p ->> 'email'), '')); v_phone text := nullif(btrim(p ->> 'phone'), ''); v_name text := nullif(btrim(p ->> 'name'), ''); v_message text := nullif(btrim(p ->> 'message'), '');
begin
  select * into g from app.personal_page where handle = lower(p ->> 'handle');
  if g.id is null or not app.page_is_live(g) then raise exception 'This page is not taking messages right now.' using errcode = 'P0001'; end if;
  if nullif(p ->> 'rate_key', '') is null then raise exception 'A message needs its rate key.' using errcode = '22023'; end if;
  if not app.rate_limit('page_lead:' || (p ->> 'rate_key'), 5, interval '1 hour') or not app.rate_limit('page_lead_all:' || g.id, 100, interval '1 hour') then
    raise exception 'That is a lot of messages in a short time. Try again in an hour.' using errcode = 'P0001'; end if;
  if length(coalesce(v_name, '')) not between 2 and 120 then raise exception 'Write your name.' using errcode = 'P0001'; end if;
  if v_email is null and v_phone is null then raise exception 'Add an email address or a phone number so we can reach you.' using errcode = 'P0001'; end if;
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' or length(v_email) > 254 then raise exception 'That email address does not look right. Check it and try again.' using errcode = 'P0001'; end if;
  if v_phone !~ '^\+?[0-9 ().-]{7,24}$' then raise exception 'That phone number does not look right. Include the area code.' using errcode = 'P0001'; end if;
  if length(v_message) > 2000 then raise exception 'Keep the message under 2,000 letters.' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true, 'lead_id', app.page_lead_new(g, jsonb_build_object('name', v_name, 'email', v_email, 'phone', v_phone, 'message', v_message, 'visitor', left(p ->> 'visitor', 100))));
end $$;

-- ---------------------------------------------------------------- the own domain (paid): written, proven by a TXT record, served while the plan has it
create function app.page_domain_set(p_subject uuid, p_domain text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare g app.personal_page; v text := nullif(regexp_replace(regexp_replace(lower(btrim(coalesce(p_domain, ''))), '^https?://', ''), '[/:?#].*$', ''), '');
begin
  select * into g from app.personal_page where subject = p_subject for update;
  if g.id is null then raise exception 'Save your page first.' using errcode = 'P0001'; end if;
  if v is not null and not app.page_allows(p_subject, 'own_domain') then raise exception 'Your own web address comes with the paid plan.' using errcode = 'P0001'; end if;
  if v is not null and v !~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$' then raise exception 'Write your domain like www.example.com.' using errcode = 'P0001'; end if;
  if v is not null then perform app.page_text(v, 'Domain', 253); end if;
  if v is distinct from g.custom_domain then
    -- a name nobody has proven holds nobody up: whoever can add the DNS record gets it
    update app.personal_page set custom_domain = null, domain_token = null where custom_domain = v and domain_verified_at is null and id <> g.id;
    update app.personal_page set custom_domain = v, domain_token = case when v is not null then replace(gen_random_uuid()::text, '-', '') end, domain_verified_at = null, domain_checked_at = null, updated_at = now() where id = g.id;
    perform app.live_bump(array['pages']);
  end if;
  return app.page_get(p_subject);
exception when unique_violation then raise exception 'That domain is used by another page.' using errcode = 'P0001';
end $$;
-- The tick: domains to look up. TXT _page-verify.<domain> holds the token. A proven domain is looked at again each day: a lapsed one stops.
create function app.page_domains_due() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'domain', q.custom_domain, 'token', q.domain_token)), '[]'::jsonb)
    from (select * from app.personal_page where custom_domain is not null and (domain_checked_at is null or domain_checked_at < now() - case when domain_verified_at is null then interval '5 minutes' else interval '1 day' end)
          order by domain_checked_at nulls first limit 20) q $$;
-- p: id, domain, found (true, false; null: the lookup itself failed, nothing changes but the time)
create function app.page_domain_result(p jsonb) returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.personal_page set domain_checked_at = now(), domain_verified_at = case (p ->> 'found')::boolean when true then coalesce(domain_verified_at, now()) when false then null else domain_verified_at end
   where id = (p ->> 'id')::uuid and custom_domain = p ->> 'domain';
  perform app.live_bump(array['pages']);
end $$;

-- ---------------------------------------------------------------- telling a person about their page
insert into app.notification_type (code, audience, category, label) values
  ('staff_plan_granted', 'staff', 'staff', 'Staff: Pro is included for your page'),
  ('staff_plan_ended', 'staff', 'staff', 'Staff: your page is on the Free plan'),
  ('staff_page_taken_down', 'staff', 'staff', 'Staff: your page was taken down');
create function app.page_tell(p_who uuid, p_code text, p_vars jsonb, p_title text, p_dedupe text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.staff;
begin
  select * into s from app.staff where id = p_who and active and suspended_at is null;
  if s.id is null then return; end if;
  insert into app.alert (staff_id, code, tier, title, url, grp) values (s.id, p_code, 'normal', left(p_title, 200), '/staff/my-page', 'page');
  perform app.live_bump(array['alerts']);
  if exists (select 1 from app.notification_type where code = p_code) then perform app.notify(p_code, s.email, jsonb_build_object('first_name', split_part(s.name, ' ', 1)) || p_vars, p_dedupe); end if;
end $$;

-- ---------------------------------------------------------------- whose lead
-- A new lead that came through a live page is told to that person and the Admins; any other lead to all of Sales, as before.
create function app.lead_new_tell(p_owner uuid, p_code text, p_roles text[], p_vars jsonb, p_title text, p_url text, p_tier text, p_dedupe text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.staff;
begin
  if p_owner is null then perform app.notify_staff(p_code, p_roles, p_vars, p_title, p_url, p_tier, p_dedupe); return; end if;
  perform app.notify_staff(p_code, '{}'::text[], p_vars, p_title, p_url, p_tier, p_dedupe);
  select * into s from app.staff where id = p_owner and role <> 'admin' and not owner;
  if s.id is null then return; end if;   -- an Admin was told with the others
  insert into app.alert (staff_id, code, tier, title, url, grp) values (s.id, p_code, p_tier, left(p_title, 200), p_url, split_part(p_code, '_', 2));
  perform app.notify(p_code, s.email, p_vars, p_dedupe || ':' || s.id);
end $$;
select pg_temp.patch_fn('app.lead_capture(jsonb)'::regprocedure, $o$p ->> 'dedupe_key', ''); v_list jsonb;$o$, $n$p ->> 'dedupe_key', ''); v_list jsonb; v_page jsonb := app.page_ref(p ->> 'page');$n$);
select pg_temp.patch_fn('app.lead_capture(jsonb)'::regprocedure, $o$  returning id, token into v_id, v_token;$o$, $n$  returning id, token into v_id, v_token;
  -- the visitor came through a Sales person's page (0110): the lead is theirs, claimed now
  if v_page is not null then
    update app.lead set owner_id = (v_page ->> 'subject')::uuid, claimed_at = now() where id = v_id;
    insert into app.lead_note (lead_id, body, kind) values (v_id, 'Came through the page /p/' || (v_page ->> 'handle') || ', so it went to the person of that page.', 'status');
  end if;$n$);
select pg_temp.patch_fn('app.lead_capture(jsonb)'::regprocedure, $o$  perform app.notify_staff(case v_kind$o$, $n$  perform app.lead_new_tell((v_page ->> 'subject')::uuid, case v_kind$n$);
select pg_temp.patch_fn('app.phone_box(jsonb)'::regprocedure, $o$'path', left(p ->> 'path', 300), 'visitor', left(p ->> 'visitor', 64),
    'dedupe_key', 'callback:'$o$, $n$'path', left(p ->> 'path', 300), 'visitor', left(p ->> 'visitor', 64), 'page', p ->> 'page',
    'dedupe_key', 'callback:'$n$);

-- ---------------------------------------------------------------- an address stays with its person: old links and printed cards never lead to somebody else
alter table app.personal_page add column past_handles text[] not null default '{}';
create function app.page_handle_keep() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if exists (select 1 from app.personal_page g where g.subject <> new.subject and new.handle = any (g.past_handles)) then raise exception 'That address is taken. Choose another.' using errcode = 'P0001'; end if;
  if tg_op = 'UPDATE' and new.handle <> old.handle and old.handle <> all (old.past_handles) then new.past_handles := old.past_handles || old.handle; end if;
  return new;
end $$;
create trigger page_handle_keep before insert or update of handle on app.personal_page for each row execute function app.page_handle_keep();

-- ---------------------------------------------------------------- what the site asks
-- The proxy: whose page a host shows (null: none), if a visit counts (only for a live page), and for how many days.
create function app.page_route(p_host text default null, p_via text default null) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('handle', (select g.handle from app.personal_page g where g.custom_domain = lower(p_host) and app.page_domain_live(g)), 'via', app.page_ref(p_via) ->> 'handle',
    'ref_days', least(greatest(coalesce((app.plan_config() #>> '{page,ref_days}')::integer, 30), 1), 365)) $$;
-- The Contact page lists every live page; the sitemap leaves out the ones with a domain, because their canonical address is there.
create function app.page_live_paths() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('handle', g.handle, 'name', g.name, 'headline', g.headline, 'updated_at', g.updated_at, 'domain', case when app.page_domain_live(g) then g.custom_domain end) order by g.name, g.handle), '[]'::jsonb)
    from app.personal_page g where app.page_is_live(g) $$;

-- ---------------------------------------------------------------- the portal and the app: a person's own page. The session is the subject: no call names another person.
create function app.my_page(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  if not app.page_subject_ok('staff', app.staff_now()) then raise exception 'A page comes with the Sales role.' using errcode = '42501'; end if;
  return (select jsonb_build_object('mine', app.page_get(s.id), 'plan', app.plan_view(s.id), 'name', s.name) from app.staff s where s.id = app.staff_now());
end $$;
create function app.my_page_save(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_old text := (select photo_key from app.personal_page where subject = app.staff_now()); v jsonb;
begin
  perform app.my_page('{}'), app.page_save(app.staff_now(), (p - 'kind') || '{"kind": "staff"}'::jsonb);
  v := app.my_page('{}');
  -- the photo that is no longer shown, so the site can delete its file
  return case when v_old is distinct from v #>> '{mine,page,photo_key}' then v || jsonb_build_object('replaced', v_old) else v end;
end $$;
create function app.my_page_publish(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.my_page('{}'), app.page_publish(app.staff_now(), coalesce((p ->> 'live')::boolean, false));
  return app.my_page('{}');
end $$;
create function app.my_page_domain(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  -- never this brand's own name, a name under it or a look-alike
  if regexp_replace(lower(coalesce(p ->> 'domain', '')), '[^a-z0-9]', '', 'g') ~ 'buybackprogram' then raise exception 'That address belongs to BuyBack Program. Use a domain you own.' using errcode = 'P0001'; end if;
  perform app.my_page('{}'), app.page_domain_set(app.staff_now(), p ->> 'domain');
  return app.my_page('{}');
end $$;

-- ---------------------------------------------------------------- Admin: everybody who may have a page, take one down, include Pro, and the settings
create function app.staff_pages(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('settings', app.plan_config(), 'rows', coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'may', app.page_subject_ok('staff', s.id), 'handle', g.handle, 'live', app.page_is_live(g),
      'taken_down', g.taken_down_at is not null, 'reason', g.taken_down_reason, 'items', coalesce(cardinality(g.items), 0), 'domain', g.custom_domain, 'domain_live', app.page_domain_live(g), 'plan', app.plan_of(s.id) ->> 'key',
      'leads', (select count(*) from app.lead l where l.path = '/p/' || g.handle), 'last_day', u.period_end - interval '1 second', 'granted', u.id is not null, 'note', u.note)
      order by g.created_at desc nulls last, s.name), '[]'::jsonb))
    from app.staff s left join app.personal_page g on g.subject = s.id left join app.plan_subscription u on u.subject = s.id and u.family = 'site' and u.status = 'active'
   where app.page_subject_ok('staff', s.id) or g.id is not null or u.id is not null $$;
create function app.staff_page_takedown(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_who uuid := (p ->> 'id')::uuid; v_on boolean := coalesce((p ->> 'on')::boolean, true); v_was timestamptz := (select taken_down_at from app.personal_page where subject = v_who);
begin
  perform app.page_takedown(app.staff_now(), jsonb_build_object('subject', v_who, 'on', v_on, 'reason', p ->> 'reason'));
  if v_on then perform app.page_tell(v_who, 'staff_page_taken_down', jsonb_build_object('reason', left(btrim(p ->> 'reason'), 300)), 'Your page was taken down: ' || btrim(p ->> 'reason'), 'page-down:' || v_who || ':' || extract(epoch from now()));
  elsif v_was is not null then perform app.page_tell(v_who, 'staff_page_back', '{}', 'You can publish your page again', null); end if;
  return '{"ok": true}';
exception when sqlstate '22023' then raise exception '%', sqlerrm using errcode = 'P0001';
end $$;
create function app.staff_page_grant(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.staff := (select x from app.staff x where x.id = (p ->> 'id')::uuid);
begin
  if s.id is null or not app.page_subject_ok('staff', s.id) then raise exception 'Pro is for active people in Sales and Admins.' using errcode = 'P0001'; end if;
  return app.plan_grant(app.staff_now(), jsonb_build_object('subject', s.id, 'plan', 'pro', 'until', p ->> 'until', 'email', s.email, 'name', s.name, 'note', nullif(btrim(p ->> 'note'), '')));
exception when sqlstate '22023' then raise exception '%', sqlerrm using errcode = 'P0001';
  when invalid_datetime_format or datetime_field_overflow then raise exception 'Write the last day as a date, like 2027-01-31.' using errcode = 'P0001';
end $$;
create function app.staff_page_grant_end(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  return app.plan_grant_end(app.staff_now(), jsonb_build_object('subject', p ->> 'id'));
exception when sqlstate '22023' then raise exception '%', sqlerrm using errcode = 'P0001';
end $$;
create function app.staff_page_settings(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb := app.plan_config();
begin
  if coalesce(p ->> 'items', '') !~ '^[0-9]{1,3}$' or (p ->> 'items')::integer not between 1 and 200 then raise exception 'A Free page shows 1 to 200 devices.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'ref_days', '') !~ '^[0-9]{1,3}$' or (p ->> 'ref_days')::integer not between 1 and 365 then raise exception 'A visit counts for 1 to 365 days.' using errcode = 'P0001'; end if;
  v := v || jsonb_build_object(
    'plans', (select jsonb_agg(case x ->> 'key' when 'free' then jsonb_set(x, '{limits,items}', to_jsonb((p ->> 'items')::integer)) else x end order by n) from jsonb_array_elements(v -> 'plans') with ordinality t(x, n)),
    'page', (v -> 'page') || jsonb_build_object('on', coalesce((p ->> 'on')::boolean, false), 'ref_days', (p ->> 'ref_days')::integer,
      'reserved', (select coalesce(jsonb_agg(distinct w), '[]'::jsonb) from regexp_split_to_table(lower(left(p ->> 'reserved', 2000)), '[^a-z0-9-]+') w where w <> ''),
      'blocked_words', (select coalesce(jsonb_agg(distinct btrim(w)), '[]'::jsonb) from regexp_split_to_table(lower(left(p ->> 'blocked_words', 2000)), '[,\n\r]+') w where length(regexp_replace(w, '[^a-z0-9]', '', 'g')) >= 3)));
  return app.plan_settings_set(app.staff_now(), v);
exception when sqlstate '22023' then raise exception '%', sqlerrm using errcode = 'P0001';
end $$;

insert into app.door_route (route, fn, roles, refusal) values
  ('staff_read:my_page', 'app.my_page', array['sales'], 'A page comes with the Sales role.'),
  ('staff_do:page_save', 'app.my_page_save', array['sales'], 'A page comes with the Sales role.'),
  ('staff_do:page_publish', 'app.my_page_publish', array['sales'], 'A page comes with the Sales role.'),
  ('staff_do:page_domain', 'app.my_page_domain', array['sales'], 'A page comes with the Sales role.'),
  ('admin_read:staff_pages', 'app.staff_pages', array[]::text[], null),
  ('admin_do:page_takedown', 'app.staff_page_takedown', array[]::text[], null),
  ('admin_do:plan_grant', 'app.staff_page_grant', array[]::text[], null),
  ('admin_do:plan_grant_end', 'app.staff_page_grant_end', array[]::text[], null),
  ('admin_do:page_settings', 'app.staff_page_settings', array[]::text[], null);

-- ---------------------------------------------------------------- grants
-- The web server calls only the functions pinned in db/tests/02_security.sql. The rest run inside the door or inside these.
do $$
declare f regprocedure; t text;
begin
  foreach t in array array['plan_setting', 'plan_subscription', 'plan_event', 'personal_page'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated, service_role', t);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and (p.proname like 'plan\_%' or p.proname like 'page\_%' or p.proname like 'my\_page%' or p.proname like 'staff\_page%' or p.proname = 'lead_new_tell') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
grant execute on function app.plan_sweep(), app.page_public(jsonb), app.page_host_allowed(text), app.page_route(text, text), app.page_live_paths(), app.page_lead(jsonb), app.page_domains_due(), app.page_domain_result(jsonb) to service_role;

update app.schema_marker set version = 110, applied_at = now();
