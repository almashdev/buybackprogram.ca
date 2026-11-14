-- 0024 A place page needs a fact of its own before it is indexed (SEO_PAGES.md sections 2 and 3).
-- The carrier days are set per province and the drop-off rule is site wide, so every Ontario place page carried the
-- same local facts and differed only by its name: the smoke run's near-duplicate check found 92% of sibling pairs
-- alike once the province was confirmed. The local signal is now place level: sellers paid from that place in the
-- last 12 months (setting seo_place_min_sellers, default 3), shown on the page as a real count. Until then the page
-- still helps a person, carries noindex and stays out of the sitemap, IndexNow and the internal links.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, grp, is_public) values
  ('seo_place_min_sellers', '3', 'Sellers paid from a place in 12 months before its sell pages are indexed', 'search', false);

-- Sellers paid from a place in the last 12 months (the city on the signed bill of sale, same province).
create function app.place_sellers_paid(p app.place) returns integer
language sql stable security definer set search_path = app, pg_temp as $$
  select count(distinct s.seller_id)::integer from app.sale s join app.seller r on r.id = s.seller_id
  where s.paid_at > now() - interval '12 months' and lower(r.address ->> 'city') = lower(p.name) and coalesce(r.address ->> 'province', 'ON') = p.province $$;

select pg_temp.patch_fn('app.seo_page(text, text, text, text, text)'::regprocedure,
  $o$    if not app.place_has_facts(pl) then v_reasons := array_append(v_reasons, 'no place facts yet (population and coordinates from a named source)'); end if;$o$,
  $n$    if not app.place_has_facts(pl) then v_reasons := array_append(v_reasons, 'no place facts yet (population and coordinates from a named source)'); end if;
    if app.place_sellers_paid(pl) < app.setting_num('seo_place_min_sellers', 3) then v_reasons := array_append(v_reasons, 'too few sellers paid from this place in 12 months'); end if;$n$);
select pg_temp.patch_fn('app.seo_page(text, text, text, text, text)'::regprocedure,
  $o$'area', pl.area, 'tier', pl.tier, 'population', pl.population,$o$,
  $n$'area', pl.area, 'tier', pl.tier, 'population', pl.population, 'sellers_paid', app.place_sellers_paid(pl),$n$);
select pg_temp.patch_fn('app.seo_sitemap()'::regprocedure,
  $o$((c.confirmed and app.place_has_facts(p)) or not app.setting_bool('place_quality_gate', true))$o$,
  $n$((c.confirmed and app.place_has_facts(p) and app.place_sellers_paid(p) >= app.setting_num('seo_place_min_sellers', 3)) or not app.setting_bool('place_quality_gate', true))$n$);

revoke all on function app.place_sellers_paid(app.place) from public, anon, authenticated;
update app.schema_marker set version = 24, applied_at = now();
