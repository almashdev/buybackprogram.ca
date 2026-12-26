-- 0135: every page is offered to search (almash REQ-134; the owner, Dec 26: "offering every single page, then use the same rules
-- for the other Almash builds"). A page that answers says index and stands in a sitemap file: a model with no price today says
-- "ask us", a place we do not buy from yet says "coming soon". No quality gate is left. What stays out: a retired model, a family an
-- Admin switched off, private pages, addresses that move. New: app.seo_lists(), the short lists the grid sitemaps are worked out
-- from. Backward compatible: the old image reads the same keys.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- /worth, /sell/<model>/<place>, /business/<place>
select pg_temp.patch_fn('app.seo_page(text,text,text,text,text)'::regprocedure, $o$  v_gate boolean := app.setting_bool('place_quality_gate', true); v_reasons$o$, $n$  v_reasons$n$);
select pg_temp.patch_fn('app.seo_page(text,text,text,text,text)'::regprocedure, $o$    if v_n = 0 then v_reasons := array_append(v_reasons, 'no current offer price'); end if;
    if p_storage is not null then v_reasons := array_append(v_reasons, 'one price only: the model page carries the table'); end if;$o$, $n$    if not m.active then v_reasons := array_append(v_reasons, 'not a model we buy today'); end if;$n$);
select pg_temp.patch_fn('app.seo_page(text,text,text,text,text)'::regprocedure, $o$    if not v_local then v_reasons := array_append(v_reasons, 'no local signal yet (carrier days not confirmed, no sales here)'); end if;
    if not app.place_has_facts(pl) then v_reasons := array_append(v_reasons, 'no place facts yet (population and coordinates from a named source)'); end if;
    if app.place_sellers_paid(pl) < app.setting_num('seo_place_min_sellers', 3) then v_reasons := array_append(v_reasons, 'too few sellers paid from this place in 12 months'); end if;
$o$, '');
select pg_temp.patch_fn('app.seo_page(text,text,text,text,text)'::regprocedure, $o$  if v_facts < app.setting_num('seo_min_facts', 8) then v_reasons := array_append(v_reasons, 'fewer page facts than the minimum'); end if;
  if v_nlinks < 3 then v_reasons := array_append(v_reasons, 'fewer than 3 related pages'); end if;
$o$, '');
select pg_temp.patch_fn('app.seo_page(text,text,text,text,text)'::regprocedure, $o$case when v_gate then array_length(v_reasons, 1) is null else (p_family = 'business' or v_n > 0) and p_storage is null end;$o$, $n$array_length(v_reasons, 1) is null;$n$);

-- /sell-<type>/<place>
select pg_temp.patch_fn('app.seo_type_page(text,text)'::regprocedure, $o$  if v_n < 3 then v_reasons := array_append(v_reasons, 'fewer than 3 models with a current price'); end if;
  if not (cd.confirmed and app.place_has_facts(pl) and app.place_sellers_paid(pl) >= app.setting_num('seo_place_min_sellers', 3)) then v_reasons := array_append(v_reasons, 'no local signal yet (carrier days not confirmed, too few sellers paid here)'); end if;
  if v_nl < 3 then v_reasons := array_append(v_reasons, 'fewer than 3 related pages'); end if;
$o$, '');
select pg_temp.patch_fn('app.seo_type_page(text,text)'::regprocedure, $o$case when app.setting_bool('place_quality_gate', true) then array_length(v_reasons, 1) is null else v_n > 0 end$o$, 'array_length(v_reasons, 1) is null');

-- /business/sell-<type>/<industry>[/<place>]
select pg_temp.patch_fn('app.seo_industry_page(text,text,text)'::regprocedure, $o$    if not (cd.confirmed and app.place_has_facts(pl) and app.place_sellers_paid(pl) >= app.setting_num('seo_place_min_sellers', 3)) then v_reasons := array_append(v_reasons, 'no local signal yet (carrier days not confirmed, too few sellers paid here)'); end if;
$o$, '');
select pg_temp.patch_fn('app.seo_industry_page(text,text,text)'::regprocedure, $o$  if v_n < 3 then v_reasons := array_append(v_reasons, 'fewer than 3 models with a current price'); end if;
$o$, '');
select pg_temp.patch_fn('app.seo_industry_page(text,text,text)'::regprocedure, $o$  if t.id <> i.device_types[1] then v_reasons := array_append(v_reasons, 'not the industry''s main device type (the page is there for people, kept out of search)'); end if;
$o$, '');
select pg_temp.patch_fn('app.seo_industry_page(text,text,text)'::regprocedure, $o$case when app.setting_bool('place_quality_gate', true) then array_length(v_reasons, 1) is null else v_n > 0 end$o$, 'array_length(v_reasons, 1) is null');

-- /compare/sell-vs-<way>/<model>
select pg_temp.patch_fn('app.seo_compare_page(text,text)'::regprocedure, $o$  if v_n = 0 then v_reasons := array_append(v_reasons, 'no current offer price'); end if;
  if v_n + 4 < app.setting_num('seo_min_facts', 8) then v_reasons := array_append(v_reasons, 'fewer page facts than the minimum'); end if;
$o$, '');

-- the pages of /sitemap.xml and the ones IndexNow may name: each model, each comparison, each guide, each business with its devices
create or replace function app.seo_sitemap() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  with models as (
    select m.slug, m.type_id, (select max(dp.set_on) from app.device_price dp where dp.model_id = m.id and dp.active) lastmod from app.device_model m where m.active
  )
  select coalesce(jsonb_agg(jsonb_build_object('path', path, 'lastmod', lastmod) order by path), '[]'::jsonb) from (
    select '/worth/' || slug path, lastmod from models where app.setting_bool('seo_index_worth', true)
    union all select '/business/sell-' || t.id || '/' || i.slug, (select max(m.lastmod) from models m where m.type_id = t.id) from app.industry i join app.device_type t on t.id = any (i.device_types)
      where i.active and t.active and app.setting_bool('seo_index_industry', true)
    union all select '/compare/sell-vs-' || c.ch || '/' || m.slug, m.lastmod from models m cross join (values ('trade-in'), ('private-sale')) c (ch) where app.setting_bool('seo_index_compare', true)
    union all select '/guides', max(updated_on) from app.howto where published and app.setting_bool('seo_index_guides', true) having count(*) > 0
    union all select '/guides/' || slug, updated_on from app.howto where published and app.setting_bool('seo_index_guides', true)
  ) u $$;

-- what the grid sitemaps are worked out from: the models with the storages and conditions that have a page, and the Ontario places,
-- device types and businesses of the page families that take one of those places. A family that is switched off comes back empty.
create function app.seo_lists() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  with places as (select p.slug, p.sort from app.place p join app.carrier_days c on c.province = p.province where p.active and c.region_on)
  select jsonb_build_object(
    'models', case when app.setting_bool('seo_index_worth', true) then (select coalesce(jsonb_agg(jsonb_build_object('slug', m.slug, 'specs', (
        select coalesce(jsonb_agg(lower(dp.storage) || '/' || dp.condition order by case when dp.storage like '%TB' then 1024 else 1 end * regexp_replace(dp.storage, '[^0-9]', '', 'g')::integer, g.sort), '[]'::jsonb)
          from app.device_price dp join app.condition_grade g on g.id = dp.condition where dp.model_id = m.id)) order by m.seo_top desc, t.sort, m.sort, m.slug), '[]'::jsonb)
      from app.device_model m join app.device_type t on t.id = m.type_id where m.active) else '[]'::jsonb end,
    'sell', case when app.setting_bool('seo_index_sell', true) then (select coalesce(jsonb_agg(slug order by sort, slug), '[]'::jsonb) from places) else '[]'::jsonb end,
    'business', case when app.setting_bool('seo_index_business', true) then (select coalesce(jsonb_agg(slug order by sort, slug), '[]'::jsonb) from places) else '[]'::jsonb end,
    'places', (select coalesce(jsonb_agg(slug order by sort, slug), '[]'::jsonb) from places),
    'types', case when app.setting_bool('seo_index_type', true) then (select coalesce(jsonb_agg(id order by sort, id), '[]'::jsonb) from app.device_type where active) else '[]'::jsonb end,
    'industries', case when app.setting_bool('seo_index_industry', true) then (select coalesce(jsonb_agg('sell-' || t.id || '/' || i.slug order by i.sort, t.sort), '[]'::jsonb) from app.industry i join app.device_type t on t.id = any (i.device_types) where i.active and t.active) else '[]'::jsonb end) $$;
revoke all on function app.seo_lists() from public, anon, authenticated;
grant execute on function app.seo_lists() to service_role;

-- the settings only the gate read
delete from app.setting where key = 'place_quality_gate';
delete from app.setting where key = 'seo_min_facts';
delete from app.setting where key = 'seo_place_min_sellers';

update app.schema_marker set version = 135, applied_at = now();
