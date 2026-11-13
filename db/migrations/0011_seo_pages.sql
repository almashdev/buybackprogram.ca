-- BuyBack 0011: programmatic SEO pages behind the price-table quality gate, sitemap rows, IndexNow queue, redirects.
-- Ported from CarmaCars 0095 (places, the one-read page function), 0097 (IndexNow queue), 0115 and 2402 section D
-- (synonyms answer 301), 2350 and 2402 (region and scope switches). Changed: terms are device models from the price
-- table; the gate is ON (a new domain); a page is indexable only with a current offer price and, for a place page, a
-- local signal. The shared place set is not in the kit yet, so this seeds the 60 largest Ontario municipalities by name;
-- the full Ontario set loads when the kit's places module ships (same table).

create table app.place (
  slug     text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{1,79}$'),
  name     text not null,
  province text not null default 'ON',
  kind     text not null default 'municipality',
  sort     integer not null default 0,
  active   boolean not null default true
);
-- Carrier days by province. A row counts as a local signal only once a person has confirmed it against the carrier.
create table app.carrier_days (
  province  text primary key,
  days_min  integer not null check (days_min > 0),
  days_max  integer not null check (days_max >= days_min),
  confirmed boolean not null default false,
  region_on boolean not null default false
);
insert into app.carrier_days (province, days_min, days_max, confirmed, region_on) values ('ON', 1, 3, false, true);
insert into app.place (slug, name, sort) values
  ('toronto', 'Toronto', 1),
  ('ottawa', 'Ottawa', 2),
  ('mississauga', 'Mississauga', 3),
  ('brampton', 'Brampton', 4),
  ('hamilton', 'Hamilton', 5),
  ('london', 'London', 6),
  ('markham', 'Markham', 7),
  ('vaughan', 'Vaughan', 8),
  ('kitchener', 'Kitchener', 9),
  ('windsor', 'Windsor', 10),
  ('richmond-hill', 'Richmond Hill', 11),
  ('oakville', 'Oakville', 12),
  ('burlington', 'Burlington', 13),
  ('greater-sudbury', 'Greater Sudbury', 14),
  ('oshawa', 'Oshawa', 15),
  ('barrie', 'Barrie', 16),
  ('st-catharines', 'St. Catharines', 17),
  ('guelph', 'Guelph', 18),
  ('cambridge', 'Cambridge', 19),
  ('whitby', 'Whitby', 20),
  ('kingston', 'Kingston', 21),
  ('ajax', 'Ajax', 22),
  ('milton', 'Milton', 23),
  ('thunder-bay', 'Thunder Bay', 24),
  ('waterloo', 'Waterloo', 25),
  ('chatham-kent', 'Chatham-Kent', 26),
  ('brantford', 'Brantford', 27),
  ('clarington', 'Clarington', 28),
  ('pickering', 'Pickering', 29),
  ('niagara-falls', 'Niagara Falls', 30),
  ('newmarket', 'Newmarket', 31),
  ('peterborough', 'Peterborough', 32),
  ('kawartha-lakes', 'Kawartha Lakes', 33),
  ('sault-ste-marie', 'Sault Ste. Marie', 34),
  ('sarnia', 'Sarnia', 35),
  ('caledon', 'Caledon', 36),
  ('norfolk-county', 'Norfolk County', 37),
  ('halton-hills', 'Halton Hills', 38),
  ('aurora', 'Aurora', 39),
  ('welland', 'Welland', 40),
  ('north-bay', 'North Bay', 41),
  ('belleville', 'Belleville', 42),
  ('cornwall', 'Cornwall', 43),
  ('whitchurch-stouffville', 'Whitchurch-Stouffville', 44),
  ('georgina', 'Georgina', 45),
  ('quinte-west', 'Quinte West', 46),
  ('timmins', 'Timmins', 47),
  ('woodstock', 'Woodstock', 48),
  ('st-thomas', 'St. Thomas', 49),
  ('innisfil', 'Innisfil', 50),
  ('bradford-west-gwillimbury', 'Bradford West Gwillimbury', 51),
  ('orangeville', 'Orangeville', 52),
  ('orillia', 'Orillia', 53),
  ('stratford', 'Stratford', 54),
  ('leamington', 'Leamington', 55),
  ('cobourg', 'Cobourg', 56),
  ('collingwood', 'Collingwood', 57),
  ('brockville', 'Brockville', 58),
  ('owen-sound', 'Owen Sound', 59),
  ('grimsby', 'Grimsby', 60);

alter table app.device_model add column seo_top boolean not null default false;
update app.device_model set seo_top = true where type_id = 'iphone' or (type_id = 'ipad' and sort <= 5);
-- "Also searched as": a synonym URL answers a permanent redirect to the model's own URL.
update app.device_model set synonyms = array[replace(slug, 'iphone-', ''), replace(slug, '-', '')] where type_id = 'iphone';

insert into app.setting (key, value, label, grp, is_public) values
  ('place_quality_gate', 'true', 'Quality gate: only pages that pass may be indexed', 'search', false),
  ('seo_min_facts', '8', 'Page-specific facts a page needs to be indexed', 'search', false),
  ('search_scope', '"core"', 'Search scope: core (launch slice) or full', 'search', false),
  ('seo_index_worth', 'true', 'Index the "what is it worth" pages', 'search', false),
  ('seo_index_sell', 'true', 'Index the "sell a model in a place" pages', 'search', false),
  ('seo_index_business', 'true', 'Index the business pages by place', 'search', false),
  ('indexnow_key', '""', 'IndexNow key (empty: nothing is sent)', 'search', false),
  ('indexnow_daily_max', '10000', 'IndexNow URLs a day at most', 'search', false),
  ('bulk_min_devices', '10', 'Devices from which a sale is a bulk deal', 'bulk', true),
  ('bulk_pickup_min_devices', '25', 'Devices from which courier pickup is offered', 'bulk', true);

create table app.indexnow_queue (
  path      text primary key,
  queued_at timestamptz not null default now(),
  sent_at   timestamptz,
  status    integer
);
create index indexnow_queue_due on app.indexnow_queue (queued_at) where sent_at is null;
create function app.indexnow_on_price() returns trigger language plpgsql security definer set search_path = app as $$
begin
  insert into app.indexnow_queue (path) select '/worth/' || slug from app.device_model where id = new.model_id
  on conflict (path) do update set queued_at = now(), sent_at = null, status = null;
  return new;
end $$;
create trigger indexnow_on_price after insert or update of price_cents, active on app.device_price for each row execute function app.indexnow_on_price();

create table app.redirect (
  from_path text primary key check (from_path ~ '^/[^ ?#]*$'),
  to_path   text not null check (to_path ~ '^/[^ ]*$'),
  created_at timestamptz not null default now()
);
create function app.redirect_for(p_path text) returns text language sql stable security definer set search_path = app as $$
  select to_path from app.redirect where from_path = lower(p_path) $$;

-- One read for a programmatic page. family: worth | sell | business.
create function app.seo_page(p_family text, p_term text, p_place text, p_storage text default null, p_condition text default null) returns jsonb
language plpgsql stable security definer set search_path = app as $$
declare
  m app.device_model; pl app.place; cd app.carrier_days; v_prices jsonb; v_n integer := 0; v_facts integer := 0; v_updated date; v_local boolean := false;
  v_gate boolean := app.setting_bool('place_quality_gate', true); v_reasons text[] := '{}'; v_links jsonb; v_nlinks integer; v_index boolean; v_syn text; v_one integer;
begin
  if p_family not in ('worth', 'sell', 'business') then return jsonb_build_object('status', 'not_found'); end if;
  if p_place is not null then
    select * into pl from app.place where slug = p_place and active;
    if pl.slug is null then return jsonb_build_object('status', 'not_found'); end if;
    select * into cd from app.carrier_days where province = pl.province;
    if cd.province is null or not cd.region_on then return jsonb_build_object('status', 'not_found'); end if;
    v_local := cd.confirmed;
  end if;
  if p_family <> 'business' then
    select * into m from app.device_model where slug = p_term;
    if m.id is null then
      select slug into v_syn from app.device_model where p_term = any (synonyms) limit 1;
      if v_syn is null then return jsonb_build_object('status', 'not_found'); end if;
      return jsonb_build_object('status', 'redirect', 'to', case p_family when 'worth' then '/worth/' || v_syn else '/sell/' || v_syn || coalesce('/' || p_place, '') end);
    end if;
    select coalesce(jsonb_agg(jsonb_build_object('storage', dp.storage, 'condition', dp.condition, 'label', g.label, 'price_cents', dp.price_cents, 'set_on', dp.set_on)
        order by case when dp.storage like '%TB' then 1024 else 1 end * regexp_replace(dp.storage, '[^0-9]', '', 'g')::integer, g.sort), '[]'::jsonb), count(*), max(dp.set_on)
      into v_prices, v_n, v_updated
    from app.device_price dp join app.condition_grade g on g.id = dp.condition
    where dp.model_id = m.id and (app.price_current(m.id, dp.storage, dp.condition)).price_cents is not null;
    if p_storage is not null then
      select (pc).price_cents into v_one from app.price_current(m.id, upper(p_storage), p_condition) pc;
      if not exists (select 1 from app.device_price where model_id = m.id and storage = upper(p_storage) and condition = p_condition) then return jsonb_build_object('status', 'not_found'); end if;
    end if;
    v_facts := v_n + case when v_updated is not null then 1 else 0 end;
    select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'name', name)), '[]'::jsonb), count(*) into v_links, v_nlinks from (
      select o.slug, o.name from app.device_model o where o.type_id = m.type_id and o.id <> m.id and o.active
        and exists (select 1 from app.device_price dp where dp.model_id = o.id and dp.active and dp.set_on >= current_date - app.setting_num('price_max_age_days', 14)::integer)
      order by abs(o.sort - m.sort), o.sort limit 6) r;
    if v_n = 0 then v_reasons := array_append(v_reasons, 'no current offer price'); end if;
    if p_storage is not null then v_reasons := array_append(v_reasons, 'one price only: the model page carries the table'); end if;
  else
    v_facts := 4;  -- bulk minimum, pickup threshold, payout terms, courier days: all from settings, none invented
    select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'name', name)), '[]'::jsonb), count(*) into v_links, v_nlinks from (select slug, name from app.place where active and slug <> pl.slug order by abs(sort - pl.sort), sort limit 6) r;
  end if;
  if pl.slug is not null then
    v_facts := v_facts + 2;  -- the carrier days for this province and the drop-off rule
    if not v_local then v_reasons := array_append(v_reasons, 'no local signal yet (carrier days not confirmed, no sales here)'); end if;
  end if;
  if v_facts < app.setting_num('seo_min_facts', 8) then v_reasons := array_append(v_reasons, 'fewer page facts than the minimum'); end if;
  if v_nlinks < 3 then v_reasons := array_append(v_reasons, 'fewer than 3 related pages'); end if;
  if not app.setting_bool('seo_index_' || p_family, true) then v_reasons := array_append(v_reasons, 'family switched off'); end if;
  v_index := case when v_gate then array_length(v_reasons, 1) is null else (p_family = 'business' or v_n > 0) and p_storage is null end;
  return jsonb_build_object('status', 'ok', 'index', v_index, 'reasons', to_jsonb(v_reasons), 'facts', v_facts,
    'model', case when m.id is null then null else jsonb_build_object('slug', m.slug, 'name', m.name, 'brand', m.brand, 'type', m.type_id, 'type_name', (select name from app.device_type where id = m.type_id), 'synonyms', to_jsonb(m.synonyms)) end,
    'prices', coalesce(v_prices, '[]'::jsonb), 'updated_on', v_updated, 'one_price_cents', v_one,
    'top_price_cents', (select max((x ->> 'price_cents')::integer) from jsonb_array_elements(coalesce(v_prices, '[]'::jsonb)) x),
    'low_price_cents', (select min((x ->> 'price_cents')::integer) from jsonb_array_elements(coalesce(v_prices, '[]'::jsonb)) x),
    'history', case when m.id is null then null else (select jsonb_build_object('changes', count(*), 'min_cents', min(h.price_cents), 'max_cents', max(h.price_cents))
      from app.device_price_history h join app.device_price dp on dp.id = h.price_id where dp.model_id = m.id and h.at > now() - interval '90 days') end,
    'place', case when pl.slug is null then null else jsonb_build_object('slug', pl.slug, 'name', pl.name, 'province', pl.province, 'days_min', cd.days_min, 'days_max', cd.days_max, 'carrier_confirmed', cd.confirmed) end,
    'related', v_links,
    'places', case when p_family = 'sell' and pl.slug is null and v_local then (select jsonb_agg(jsonb_build_object('slug', slug, 'name', name)) from (select slug, name from app.place where active order by sort limit 6) x) else '[]'::jsonb end);
end $$;

-- The gated sitemap rows: only pages that pass the gate today. Place pages appear once a local signal exists.
create function app.seo_sitemap() returns jsonb
language sql stable security definer set search_path = app as $$
  with models as (
    select m.slug, m.seo_top, max(dp.set_on) lastmod, count(*) n from app.device_model m join app.device_price dp on dp.model_id = m.id
    where m.active and dp.active and dp.set_on >= current_date - app.setting_num('price_max_age_days', 14)::integer and exists (select 1 from app.device_type t where t.id = m.type_id and t.active)
    group by m.slug, m.seo_top having count(*) + 1 >= app.setting_num('seo_min_facts', 8) or not app.setting_bool('place_quality_gate', true)
  ), places as (
    select p.slug from app.place p join app.carrier_days c on c.province = p.province where p.active and c.region_on and (c.confirmed or not app.setting_bool('place_quality_gate', true))
  )
  select coalesce(jsonb_agg(jsonb_build_object('path', path, 'lastmod', lastmod) order by path), '[]'::jsonb) from (
    select '/worth/' || slug path, lastmod from models where app.setting_bool('seo_index_worth', true)
    union all select '/sell/' || m.slug || '/' || p.slug, m.lastmod from models m cross join places p where m.seo_top and m.n + 3 >= app.setting_num('seo_min_facts', 8) and app.setting_bool('seo_index_sell', true)
  ) u $$;

create function app.seo_admin(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'sitemap_urls', jsonb_array_length(app.seo_sitemap()),
    'models_priced', (select count(distinct model_id) from app.device_price where active and set_on >= current_date - app.setting_num('price_max_age_days', 14)::integer),
    'models_total', (select count(*) from app.device_model where active),
    'places', (select count(*) from app.place where active),
    'carrier', (select jsonb_agg(jsonb_build_object('province', province, 'days_min', days_min, 'days_max', days_max, 'confirmed', confirmed, 'region_on', region_on)) from app.carrier_days),
    'indexnow', (select jsonb_build_object('waiting', count(*) filter (where sent_at is null), 'sent_24h', count(*) filter (where sent_at > now() - interval '1 day')) from app.indexnow_queue),
    'gsc_connected', (select connected_at is not null from app.gsc_link limit 1),
    'redirects', (select coalesce(jsonb_agg(jsonb_build_object('from', from_path, 'to', to_path) order by created_at desc), '[]'::jsonb) from app.redirect)) $$;
create function app.carrier_days_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  update app.carrier_days set days_min = (p ->> 'days_min')::integer, days_max = (p ->> 'days_max')::integer, confirmed = coalesce((p ->> 'confirmed')::boolean, false) where province = p ->> 'province';
  if not found then raise exception 'That province is not set up.' using errcode = 'P0001'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.staff_now()::text, 'system'), 'carrier_days_set', p ->> 'province', p);
  return jsonb_build_object('ok', true);
end $$;
create function app.redirect_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  if (p ->> 'from') = (p ->> 'to') then raise exception 'A redirect cannot point at itself.' using errcode = 'P0001'; end if;
  insert into app.redirect (from_path, to_path) values (lower(p ->> 'from'), p ->> 'to') on conflict (from_path) do update set to_path = excluded.to_path;
  return jsonb_build_object('ok', true);
end $$;
create function app.indexnow_take(p_limit integer) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object('key', app.setting_text('indexnow_key', ''),
    'paths', (select coalesce(jsonb_agg(q.path), '[]'::jsonb) from (select path from app.indexnow_queue where sent_at is null and path in (select x ->> 'path' from jsonb_array_elements(app.seo_sitemap()) x) order by queued_at limit least(p_limit, 1000)) q)) $$;
create function app.indexnow_done(p jsonb) returns void
language sql security definer set search_path = app as $$
  update app.indexnow_queue set sent_at = now(), status = (p ->> 'status')::integer where path in (select jsonb_array_elements_text(p -> 'paths')) $$;

do $$
declare t text;
begin
  foreach t in array array['place', 'carrier_days', 'indexnow_queue', 'redirect'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;
revoke all on function app.indexnow_on_price(), app.redirect_for(text), app.seo_page(text, text, text, text, text), app.seo_sitemap(), app.seo_admin(jsonb), app.carrier_days_set(jsonb), app.redirect_save(jsonb),
  app.indexnow_take(integer), app.indexnow_done(jsonb) from public, anon, authenticated;
grant execute on function app.redirect_for(text), app.seo_page(text, text, text, text, text), app.seo_sitemap(), app.indexnow_take(integer), app.indexnow_done(jsonb) to service_role;
update app.schema_marker set version = 11, applied_at = now();
