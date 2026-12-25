-- 0105: the models sold in Canada since the price table was first filled, with their real storage sizes and no price. A model
-- with no price shows "ask us" and stays out of the search index and the sitemap, exactly as before, until Sales or an Admin
-- prices it. Sources for every model and size: docs/changes/2026-12-24-0099_new_models.md. New here:
--   app.device_model.storages   the sizes a model is sold in (the price form and "ask us" read it; a price still decides what is quoted)
--   app.catalogue()             each model also carries its best price today (top_cents) and its sizes
--   app.prices_list()           also the iPhone, iPad... models (models) and those with prices still to set (missing)
--   app.prices_model_set()      every price of one model in one save (door: staff_do:prices_model_set, Sales and Admin)
-- Backward compatible: the old image ignores the new keys and column.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

alter table app.device_model add column storages text[] not null default '{}'
  constraint device_model_storages_check check (array_to_string(storages, ',') ~ '^([0-9]{1,4}(GB|TB)(,[0-9]{1,4}(GB|TB))*)?$');

-- New models go first in their type, newest first; the older ones move down and keep their order.
create temp table new_model (type_id text, brand text, name text, slug text, storages text[], n serial) on commit drop;
insert into new_model (type_id, brand, name, slug, storages) values
  ('iphone', 'Apple', 'iPhone Duo', 'iphone-duo', '{256GB,512GB,1TB,2TB}'),
  ('iphone', 'Apple', 'iPhone 18 Pro Max', 'iphone-18-pro-max', '{256GB,512GB,1TB,2TB}'),
  ('iphone', 'Apple', 'iPhone 18 Pro', 'iphone-18-pro', '{256GB,512GB,1TB,2TB}'),
  ('iphone', 'Apple', 'iPhone 17 Pro Max', 'iphone-17-pro-max', '{256GB,512GB,1TB,2TB}'),
  ('iphone', 'Apple', 'iPhone 17 Pro', 'iphone-17-pro', '{256GB,512GB,1TB}'),
  ('iphone', 'Apple', 'iPhone Air', 'iphone-air', '{256GB,512GB,1TB}'),
  ('iphone', 'Apple', 'iPhone 17', 'iphone-17', '{256GB,512GB}'),
  ('iphone', 'Apple', 'iPhone 17e', 'iphone-17e', '{256GB,512GB}'),
  ('iphone', 'Apple', 'iPhone 16e', 'iphone-16e', '{128GB,256GB,512GB}'),
  ('ipad', 'Apple', 'iPad Pro 13" M5', 'ipad-pro-13-inch-m5', '{256GB,512GB,1TB,2TB}'),
  ('ipad', 'Apple', 'iPad Pro 11" M5', 'ipad-pro-11-inch-m5', '{256GB,512GB,1TB,2TB}'),
  ('ipad', 'Apple', 'iPad Air 13" M4', 'ipad-air-13-inch-m4', '{128GB,256GB,512GB,1TB}'),
  ('ipad', 'Apple', 'iPad Air 11" M4', 'ipad-air-11-inch-m4', '{128GB,256GB,512GB,1TB}'),
  ('ipad', 'Apple', 'iPad Air 13" M3', 'ipad-air-13-inch-m3', '{128GB,256GB,512GB,1TB}'),
  ('ipad', 'Apple', 'iPad Air 11" M3', 'ipad-air-11-inch-m3', '{128GB,256GB,512GB,1TB}'),
  ('ipad', 'Apple', 'iPad Mini (A20 Pro)', 'ipad-mini-a20-pro', '{128GB,256GB,512GB}'),
  ('ipad', 'Apple', 'iPad 11th Gen (A16)', 'ipad-11th-gen', '{128GB,256GB,512GB}'),
  ('macbook', 'Apple', 'MacBook Pro 16" PROLED', 'macbook-pro-16-inch-proled', '{1TB,2TB,4TB,8TB,16TB}'),
  ('macbook', 'Apple', 'MacBook Pro 14" PROLED', 'macbook-pro-14-inch-proled', '{1TB,2TB,4TB,8TB,16TB}'),
  ('macbook', 'Apple', 'MacBook Pro 14" M6', 'macbook-pro-14-inch-m6', '{1TB,2TB,4TB}'),
  ('macbook', 'Apple', 'MacBook Pro 16" M5 Pro or Max', 'macbook-pro-16-inch-m5-pro-max', '{1TB,2TB,4TB,8TB}'),
  ('macbook', 'Apple', 'MacBook Pro 14" M5 Pro or Max', 'macbook-pro-14-inch-m5-pro-max', '{1TB,2TB,4TB,8TB}'),
  ('macbook', 'Apple', 'MacBook Pro 14" M5', 'macbook-pro-14-inch-m5', '{512GB,1TB,2TB,4TB}'),
  ('macbook', 'Apple', 'MacBook Air 15" M5', 'macbook-air-15-inch-m5', '{512GB,1TB,2TB,4TB}'),
  ('macbook', 'Apple', 'MacBook Air 13" M5', 'macbook-air-13-inch-m5', '{512GB,1TB,2TB,4TB}'),
  ('macbook', 'Apple', 'MacBook Neo', 'macbook-neo', '{256GB,512GB}'),
  ('macbook', 'Apple', 'MacBook Air 15" M4', 'macbook-air-15-inch-m4', '{256GB,512GB,1TB,2TB}'),
  ('macbook', 'Apple', 'MacBook Air 13" M4', 'macbook-air-13-inch-m4', '{256GB,512GB,1TB,2TB}'),
  ('samsung-galaxy', 'Samsung', 'Samsung Galaxy S26 Ultra', 'samsung-galaxy-s26-ultra', '{256GB,512GB,1TB}'),
  ('samsung-galaxy', 'Samsung', 'Samsung Galaxy S26+', 'samsung-galaxy-s26-plus', '{256GB,512GB}'),
  ('samsung-galaxy', 'Samsung', 'Samsung Galaxy S26', 'samsung-galaxy-s26', '{256GB,512GB}'),
  ('samsung-galaxy', 'Samsung', 'Samsung Galaxy S26 FE', 'samsung-galaxy-s26-fe', '{128GB,256GB,512GB}'),
  ('samsung-galaxy', 'Samsung', 'Samsung Galaxy Z Fold 8 Ultra', 'samsung-galaxy-z-fold-8-ultra', '{256GB,512GB,1TB}'),
  ('samsung-galaxy', 'Samsung', 'Samsung Galaxy Z Fold 8', 'samsung-galaxy-z-fold-8', '{256GB,512GB,1TB}'),
  ('samsung-galaxy', 'Samsung', 'Samsung Galaxy Z Flip 8', 'samsung-galaxy-z-flip-8', '{256GB,512GB}'),
  ('samsung-galaxy', 'Samsung', 'Samsung Galaxy S25 Ultra', 'samsung-galaxy-s25-ultra', '{256GB,512GB,1TB}'),
  ('samsung-galaxy', 'Samsung', 'Samsung Galaxy S25 Edge', 'samsung-galaxy-s25-edge', '{256GB,512GB}'),
  ('samsung-galaxy', 'Samsung', 'Samsung Galaxy S25+', 'samsung-galaxy-s25-plus', '{256GB,512GB}'),
  ('samsung-galaxy', 'Samsung', 'Samsung Galaxy S25', 'samsung-galaxy-s25', '{128GB,256GB}'),
  ('samsung-galaxy', 'Samsung', 'Samsung Galaxy S25 FE', 'samsung-galaxy-s25-fe', '{128GB,256GB}'),
  ('samsung-galaxy', 'Samsung', 'Samsung Galaxy Z Fold 7', 'samsung-galaxy-z-fold-7', '{256GB,512GB,1TB}'),
  ('samsung-galaxy', 'Samsung', 'Samsung Galaxy Z Flip 7', 'samsung-galaxy-z-flip-7', '{256GB,512GB}'),
  ('samsung-galaxy', 'Samsung', 'Samsung Galaxy Z Fold 6', 'samsung-galaxy-z-fold-6', '{256GB,512GB,1TB}'),
  ('samsung-galaxy', 'Samsung', 'Samsung Galaxy Z Flip 6', 'samsung-galaxy-z-flip-6', '{256GB,512GB}'),
  ('samsung-galaxy', 'Samsung', 'Samsung Galaxy S24 FE', 'samsung-galaxy-s24-fe', '{128GB,256GB,512GB}'),
  ('samsung-galaxy', 'Samsung', 'Samsung Galaxy A57', 'samsung-galaxy-a57', '{128GB,256GB}'),
  ('samsung-galaxy', 'Samsung', 'Samsung Galaxy A37', 'samsung-galaxy-a37', '{128GB,256GB}'),
  ('samsung-galaxy', 'Samsung', 'Samsung Galaxy A56', 'samsung-galaxy-a56', '{128GB,256GB}'),
  ('samsung-galaxy', 'Samsung', 'Samsung Galaxy A36', 'samsung-galaxy-a36', '{128GB}'),
  ('samsung-galaxy', 'Samsung', 'Samsung Galaxy A17', 'samsung-galaxy-a17', '{128GB}'),
  ('google-pixel', 'Google', 'Google Pixel 11 Pro Fold', 'google-pixel-11-pro-fold', '{256GB,512GB,1TB}'),
  ('google-pixel', 'Google', 'Google Pixel 11 Pro XL', 'google-pixel-11-pro-xl', '{256GB,512GB,1TB}'),
  ('google-pixel', 'Google', 'Google Pixel 11 Pro', 'google-pixel-11-pro', '{256GB,512GB,1TB}'),
  ('google-pixel', 'Google', 'Google Pixel 11', 'google-pixel-11', '{256GB,512GB}'),
  ('google-pixel', 'Google', 'Google Pixel 10 Pro Fold', 'google-pixel-10-pro-fold', '{256GB,512GB}'),
  ('google-pixel', 'Google', 'Google Pixel 10 Pro XL', 'google-pixel-10-pro-xl', '{256GB,512GB,1TB}'),
  ('google-pixel', 'Google', 'Google Pixel 10 Pro', 'google-pixel-10-pro', '{128GB,256GB,512GB,1TB}'),
  ('google-pixel', 'Google', 'Google Pixel 10', 'google-pixel-10', '{128GB,256GB}'),
  ('google-pixel', 'Google', 'Google Pixel 10a', 'google-pixel-10a', '{128GB,256GB}'),
  ('google-pixel', 'Google', 'Google Pixel 9 Pro Fold', 'google-pixel-9-pro-fold', '{256GB,512GB}'),
  ('google-pixel', 'Google', 'Google Pixel 9a', 'google-pixel-9a', '{128GB,256GB}'),
  ('other-android', 'OnePlus', 'OnePlus 15', 'oneplus-15', '{256GB,512GB}'),
  ('other-android', 'OnePlus', 'OnePlus 15R', 'oneplus-15r', '{256GB,512GB}'),
  ('other-android', 'OnePlus', 'OnePlus 13', 'oneplus-13', '{256GB,512GB}'),
  ('other-android', 'OnePlus', 'OnePlus 13R', 'oneplus-13r', '{256GB}'),
  ('other-android', 'Motorola', 'Motorola Razr Fold', 'motorola-razr-fold', '{512GB}'),
  ('other-android', 'Motorola', 'Motorola Razr Ultra (2025)', 'motorola-razr-ultra-2025', '{512GB,1TB}'),
  ('other-android', 'Motorola', 'Motorola Razr (2025)', 'motorola-razr-2025', '{256GB}'),
  ('other-android', 'Nothing', 'Nothing Phone (3)', 'nothing-phone-3', '{256GB,512GB}'),
  ('other-android', 'Nothing', 'Nothing Phone (4a) Pro', 'nothing-phone-4a-pro', '{128GB,256GB}');

update app.device_model m set sort = m.sort + c.n from (select type_id, count(*)::integer as n from new_model group by type_id) c where c.type_id = m.type_id;
-- A model an Admin already added by hand keeps its name, prices and on or off state; it only takes its sizes and its place in the list.
insert into app.device_model (type_id, slug, name, brand, sort, storages, seo_top, synonyms)
select type_id, slug, name, brand, row_number() over (partition by type_id order by n), storages, type_id = 'iphone',
       case when type_id = 'iphone' then array_remove(array[replace(slug, '-', ''), case when slug ~ '^iphone-[0-9]' then substr(slug, 8) end], null) else '{}' end
from new_model
on conflict (slug) do update set storages = excluded.storages, sort = excluded.sort;

-- The best price a model fetches today (null when it has none), and the sizes it is sold in when there is no price yet.
select pg_temp.patch_fn('app.catalogue()'::regprocedure, $o$jsonb_build_object('slug', m.slug, 'name', m.name,$o$,
  $n$jsonb_build_object('slug', m.slug, 'name', m.name, 'sizes', to_jsonb(m.storages),
            'top_cents', (select max(tp.price_cents) from app.device_price tp where tp.model_id = m.id and tp.active and tp.set_on >= current_date - app.setting_num('price_max_age_days', 14)::integer),$n$);

-- The price screen: the models of the type, and for each model with a size and condition nobody has priced, what is left to set.
-- A model with no sizes on file and no price is offered the four usual sizes; one already priced with no sizes on file is complete.
create function app.models_to_price(p_type text) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  with m as (
    select dm.id, dm.slug, dm.name, dm.type_id, dm.sort, count(dp.id) as priced,
           case when dm.storages <> '{}' then dm.storages when count(dp.id) = 0 then '{128GB,256GB,512GB,1TB}'::text[] else '{}'::text[] end as sizes
    from app.device_model dm join app.device_type t on t.id = dm.type_id and t.active left join app.device_price dp on dp.model_id = dm.id
    where dm.active and (p_type is null or dm.type_id = p_type) group by dm.id
  ), gap as (
    select m.id, s.size, s.n, jsonb_agg(g.id order by g.sort) as conditions
    from m cross join lateral unnest(m.sizes) with ordinality s(size, n) cross join app.condition_grade g
    where not exists (select 1 from app.device_price dp where dp.model_id = m.id and dp.storage = s.size and dp.condition = g.id)
    group by m.id, s.size, s.n
  )
  select coalesce(jsonb_agg(jsonb_build_object('slug', m.slug, 'name', m.name, 'type', m.type_id, 'priced', m.priced,
           'left', (select jsonb_agg(jsonb_build_object('storage', gap.size, 'conditions', gap.conditions) order by gap.n) from gap where gap.id = m.id)) order by (m.priced > 0), m.sort), '[]'::jsonb)
  from m where exists (select 1 from gap where gap.id = m.id) $$;
revoke all on function app.models_to_price(text) from public, anon, authenticated, service_role;

select pg_temp.patch_fn('app.prices_list(jsonb)'::regprocedure, $o$'rows', (select$o$,
  $n$'models', (select coalesce(jsonb_agg(jsonb_build_object('slug', dm.slug, 'name', dm.name) order by dm.sort, dm.name), '[]'::jsonb) from app.device_model dm where dm.active and ((p ->> 'type') is null or dm.type_id = p ->> 'type')),
    'conditions', (select jsonb_agg(jsonb_build_object('id', cg.id, 'label', cg.label) order by cg.sort) from app.condition_grade cg),
    'missing', app.models_to_price(p ->> 'type'),
    'rows', (select$n$);
select pg_temp.patch_fn('app.prices_list(jsonb)'::regprocedure, $o$jsonb_build_object('id', id, 'name', name, 'active', active)$o$,
  $n$jsonb_build_object('id', id, 'name', name, 'active', active, 'no_price', (select count(*) from app.device_model nm where nm.type_id = app.device_type.id and nm.active and not exists (select 1 from app.device_price np where np.model_id = nm.id)))$n$);

-- Every price of one model in one save: keys c_<size>_<condition> in cents (c_256gb_like_new). Empty boxes are left out. All or nothing.
create function app.prices_model_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare k text; v text; n integer := 0; m text[];
begin
  for k, v in select key, value from jsonb_each_text(p) where key ~ '^c_[0-9]{1,4}(gb|tb)_(like_new|good|fair|broken)$' and value <> '' loop
    m := regexp_match(k, '^c_([0-9]{1,4}(?:gb|tb))_(.+)$');
    perform app.price_set(jsonb_build_object('model', p ->> 'model', 'storage', upper(m[1]), 'condition', replace(m[2], '_', '-'), 'price_cents', v));
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'Type at least one price.' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true, 'rows', n);
end $$;
revoke all on function app.prices_model_set(jsonb) from public, anon, authenticated, service_role;
insert into app.door_route (route, fn, roles, refusal) values ('staff_do:prices_model_set', 'app.prices_model_set', '{sales}', 'This is for Sales and administrators.');

-- An Admin adding a model can give its sizes ("128GB, 256GB"), so its price boxes are the right ones.
select pg_temp.patch_fn('app.model_save(jsonb)'::regprocedure, $o$  returning id into v_id;$o$, $n$  returning id into v_id;
  if nullif(trim(p ->> 'storages'), '') is not null then
    if upper(regexp_replace(p ->> 'storages', '\s', '', 'g')) !~ '^[0-9]{1,4}(GB|TB)(,[0-9]{1,4}(GB|TB))*$' then raise exception 'Write the storage sizes like 128GB, 256GB.' using errcode = 'P0001'; end if;
    update app.device_model set storages = string_to_array(upper(regexp_replace(p ->> 'storages', '\s', '', 'g')), ',') where id = v_id;
  end if;$n$);

update app.schema_marker set version = 105, applied_at = now();
