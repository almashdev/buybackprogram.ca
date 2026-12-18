-- 0081 REQ-106 (Abbas, Dec 15): the iPhone market price database. Raw price samples (eBay, Kijiji, our own buys, a manual
-- Marketplace sample) roll up weekly into one row per model, storage and condition: median, quartiles, sample size and the
-- source mix. The offer price is median x offer factor (default 0.60); the listing price is median x listing factor (0.90).
-- Both factors are Admin settings. The job may write the offer into app.device_price (setting market_apply) only for rows an
-- Admin has not set by hand: an Admin price_set pins the row (market_pinned). No Marketplace scraping, by decision.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

alter table app.device_price add column market_pinned boolean not null default false;

create table app.market_sample (
  id          bigint generated always as identity primary key,
  model_id    uuid not null references app.device_model (id) on delete cascade,
  storage     text not null check (storage ~ '^[0-9]{1,4}(GB|TB)$'),
  condition   text not null references app.condition_grade (id),
  source      text not null check (source in ('ebay', 'kijiji', 'own_buy', 'manual_marketplace')),
  price_cents integer not null check (price_cents between 1000 and 500000),
  observed_on date not null default current_date,
  ref         text not null check (length(ref) between 1 and 80),
  created_by  uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (source, ref)
);
create index market_sample_group on app.market_sample (model_id, storage, condition, observed_on);
create index market_sample_by on app.market_sample (created_by);
create index market_sample_condition on app.market_sample (condition);

create table app.market_price (
  model_id     uuid not null references app.device_model (id) on delete cascade,
  storage      text not null,
  condition    text not null references app.condition_grade (id),
  median_cents integer not null,
  p25_cents    integer not null,
  p75_cents    integer not null,
  sample_n     integer not null,
  source_mix   jsonb not null,
  updated_at   timestamptz not null default now(),
  primary key (model_id, storage, condition)
);
create index market_price_condition on app.market_price (condition);

insert into app.setting (key, value, label, grp, is_public) values
  ('market_offer_factor', '0.60', 'Offer price as a share of the market median', 'pricing', false),
  ('market_listing_factor', '0.90', 'Listing price as a share of the market median', 'pricing', false),
  ('market_min_sample', '5', 'Fewest samples before a market price counts', 'pricing', false),
  ('market_window_days', '60', 'Days of samples the market price looks at', 'pricing', false),
  ('market_apply', 'false', 'Write market offers into the price table for rows no Admin set by hand', 'pricing', false);

-- Admin or sales adds one sample by hand (a Marketplace sample, or a price seen anywhere). Dedupes on source and ref.
create function app.market_sample_add(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_model uuid; v_cents integer := (p ->> 'price_cents')::integer; v_id bigint; v_src text := coalesce(p ->> 'source', 'manual_marketplace');
begin
  select id into v_model from app.device_model where slug = p ->> 'model';
  if v_model is null then raise exception 'That model is not in the price table.' using errcode = 'P0001'; end if;
  if v_src not in ('ebay', 'kijiji', 'own_buy', 'manual_marketplace') then raise exception 'That source is not known.' using errcode = 'P0001'; end if;
  if v_cents is null or v_cents < 1000 or v_cents > 500000 then raise exception 'The price must be between $10 and $5,000.' using errcode = 'P0001'; end if;
  if not exists (select 1 from app.condition_grade where id = p ->> 'condition') then raise exception 'That condition is not known.' using errcode = 'P0001'; end if;
  insert into app.market_sample (model_id, storage, condition, source, price_cents, observed_on, ref, created_by)
  values (v_model, upper(p ->> 'storage'), p ->> 'condition', v_src, v_cents, coalesce((p ->> 'observed_on')::date, current_date),
          coalesce(nullif(p ->> 'ref', ''), md5(random()::text || clock_timestamp()::text)), app.staff_now())
  on conflict (source, ref) do nothing returning id into v_id;
  return jsonb_build_object('ok', true, 'added', v_id is not null);
end $$;

-- Our own buys count as samples. We paid offer-factor times the market, so the market value is what we paid divided by it.
create function app.market_collect_own() returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer; f numeric := greatest(0.1, app.setting_num('market_offer_factor', 0.60));
begin
  insert into app.market_sample (model_id, storage, condition, source, price_cents, observed_on, ref)
  select sd.model_id, upper(sd.storage), sd.graded_condition, 'own_buy', round(sd.final_unit_cents / f)::integer, coalesce(sd.graded_at::date, current_date), sd.id::text
    from app.sale_device sd join app.device_model m on m.id = sd.model_id
   where m.type_id = 'iphone' and sd.final_unit_cents > 0 and sd.storage ~ '^[0-9]{1,4}(GB|TB)$' and sd.graded_condition is not null
     and round(sd.final_unit_cents / f) between 1000 and 500000
  on conflict (source, ref) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Roll the window's samples up: drop outliers (outside half to 1.8 times the first median), then median and quartiles.
create function app.market_refresh() returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer; v_days integer := greatest(1, app.setting_num('market_window_days', 60)::integer);
begin
  with med as (
    select model_id, storage, condition, percentile_cont(0.5) within group (order by price_cents) as m0
      from app.market_sample where observed_on >= current_date - v_days group by 1, 2, 3
  ), win as (
    select s.*, d.m0 from app.market_sample s join med d using (model_id, storage, condition) where s.observed_on >= current_date - v_days
  ), kept as (
    select * from win where price_cents between m0 * 0.5 and m0 * 1.8
  ), agg as (
    select model_id, storage, condition,
           round(percentile_cont(0.5) within group (order by price_cents))::integer as med,
           round(percentile_cont(0.25) within group (order by price_cents))::integer as p25,
           round(percentile_cont(0.75) within group (order by price_cents))::integer as p75,
           count(*)::integer as cnt
      from kept group by model_id, storage, condition
  ), mix as (
    select model_id, storage, condition, jsonb_object_agg(source, c) as mix
      from (select model_id, storage, condition, source, count(*) as c from kept group by 1, 2, 3, 4) x group by 1, 2, 3
  )
  insert into app.market_price (model_id, storage, condition, median_cents, p25_cents, p75_cents, sample_n, source_mix, updated_at)
  select a.model_id, a.storage, a.condition, a.med, a.p25, a.p75, a.cnt, m.mix, now()
    from agg a join mix m using (model_id, storage, condition)
  on conflict (model_id, storage, condition) do update set median_cents = excluded.median_cents, p25_cents = excluded.p25_cents,
    p75_cents = excluded.p75_cents, sample_n = excluded.sample_n, source_mix = excluded.source_mix, updated_at = now();
  get diagnostics n = row_count;
  return n;
end $$;

-- The offer is the median times the factor, to the nearest $5 (the table's whole dollars).
create function app.market_offer_cents(p_median integer) returns integer
language sql stable security definer set search_path = app, pg_temp as $$
  select greatest(500, round(p_median * app.setting_num('market_offer_factor', 0.60) / 500.0)::integer * 500) $$;
create function app.market_listing_cents(p_median integer) returns integer
language sql stable security definer set search_path = app, pg_temp as $$
  select greatest(500, round(p_median * app.setting_num('market_listing_factor', 0.90) / 500.0)::integer * 500) $$;

-- Write the offer into the price table where the sample is big enough and no Admin set the row by hand.
create function app.market_apply() returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer := 0; r record;
begin
  if not app.setting_bool('market_apply', false) then return 0; end if;
  for r in select mp.* from app.market_price mp join app.device_model m on m.id = mp.model_id
            where m.type_id = 'iphone' and m.active and mp.sample_n >= app.setting_num('market_min_sample', 5)::integer
  loop
    insert into app.device_price (model_id, storage, condition, price_cents, set_on, active)
    values (r.model_id, r.storage, r.condition, app.market_offer_cents(r.median_cents), current_date, true)
    on conflict (model_id, storage, condition) do update set price_cents = excluded.price_cents, set_on = current_date, active = true
      where not app.device_price.market_pinned;
    n := n + 1;
  end loop;
  if n > 0 then perform app.live_bump(array['prices']); end if;
  return n;
end $$;

create function app.market_tick() returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare a integer := app.market_collect_own(); b integer := app.market_refresh(); c integer := app.market_apply();
begin
  return jsonb_build_object('own_buys_added', a, 'groups', b, 'applied', c);
end $$;

-- The iPhone models the job searches for (active ones, newest first).
create function app.market_models() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'name', name) order by sort), '[]'::jsonb) from app.device_model where type_id = 'iphone' and active $$;

-- The Admin and Sales view: one row per model, storage and condition with both prices.
create function app.market_prices(p jsonb default '{}'::jsonb) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('model', m.name, 'slug', m.slug, 'storage', mp.storage, 'condition', mp.condition,
           'median_cents', mp.median_cents, 'p25_cents', mp.p25_cents, 'p75_cents', mp.p75_cents, 'samples', mp.sample_n, 'sources', mp.source_mix,
           'offer_cents', app.market_offer_cents(mp.median_cents), 'listing_cents', app.market_listing_cents(mp.median_cents),
           'enough', mp.sample_n >= app.setting_num('market_min_sample', 5)::integer, 'updated_at', mp.updated_at)
           order by m.sort, m.name, mp.storage, mp.condition), '[]'::jsonb)
    from app.market_price mp join app.device_model m on m.id = mp.model_id
   where p ->> 'model' is null or m.slug = p ->> 'model' $$;

select pg_temp.patch_fn('app.price_set(jsonb)'::regprocedure, 'set_by = excluded.set_by, active = excluded.active',
  'set_by = excluded.set_by, active = excluded.active, market_pinned = true');
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:prices_reviewed' then return app.prices_reviewed(p);$old$,
  $new$    when 'staff_do:prices_reviewed' then return app.prices_reviewed(p);
    when 'staff_read:price_market' then return app.market_prices(p);
    when 'staff_do:price_market_sample' then return app.market_sample_add(p);$new$);

do $$
declare t text;
begin
  foreach t in array array['market_sample', 'market_price'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;
revoke all on function app.market_sample_add(jsonb), app.market_collect_own(), app.market_refresh(), app.market_offer_cents(integer), app.market_listing_cents(integer),
  app.market_apply(), app.market_tick(), app.market_prices(jsonb), app.market_models() from public, anon, authenticated;
grant execute on function app.market_tick(), app.market_models(), app.market_sample_add(jsonb) to service_role;
update app.schema_marker set version = 81, applied_at = now();
