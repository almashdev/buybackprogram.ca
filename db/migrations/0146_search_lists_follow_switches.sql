-- 0146: the search lists follow the switches again (almash REQ-134, review of 0136). 0136 left out the device type's own switch, so
-- the models of a type that is off stayed offered; and the town pages (/sell/<model>/<town>) went with the switch of the price pages.
-- New key in app.seo_lists(): sell_models. Backward compatible: the old image does not read it.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.seo_page(text,text,text,text,text)'::regprocedure, 'if not m.active then', 'if not (m.active and exists (select 1 from app.device_type t where t.id = m.type_id and t.active)) then');
select pg_temp.patch_fn('app.seo_compare_page(text,text)'::regprocedure, $o$  if not app.setting_bool('seo_index_compare', true)$o$,
  $n$  if not exists (select 1 from app.device_type t where t.id = m.type_id and t.active) then v_reasons := array_append(v_reasons, 'not a device we buy today'); end if;
  if not app.setting_bool('seo_index_compare', true)$n$);
select pg_temp.patch_fn('app.seo_sitemap()'::regprocedure, 'from app.device_model m where m.active', 'from app.device_model m join app.device_type dt on dt.id = m.type_id and dt.active where m.active');
select pg_temp.patch_fn('app.seo_lists()'::regprocedure, 'on t.id = m.type_id where m.active', 'on t.id = m.type_id and t.active where m.active');
select pg_temp.patch_fn('app.seo_lists()'::regprocedure, $o$    'sell', case$o$,
  $n$    'sell_models', case when app.setting_bool('seo_index_sell', true) then (select coalesce(jsonb_agg(m.slug order by m.seo_top desc, t.sort, m.sort, m.slug), '[]'::jsonb) from app.device_model m join app.device_type t on t.id = m.type_id and t.active where m.active) else '[]'::jsonb end,
    'sell', case$n$);
-- 0136 asked for the temporary schema last on every changed function
alter function app.seo_page(text,text,text,text,text) set search_path = app, pg_temp;
alter function app.seo_compare_page(text,text) set search_path = app, pg_temp;

update app.schema_marker set version = 146, applied_at = now();
