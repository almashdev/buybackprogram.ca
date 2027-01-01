-- 0159 buy by kind (REQ-053, platform REQ-148): a buyer picks a kind of device ("iPhone", "MacBook") and we pick the one with the lowest
-- price that is for sale and works. The kind is the type of its model, or is read from its title when it was added by hand.
-- Backward compatible: shop_item_json has two more fields. Test: db/tests/99_zzzz_buy_by_kind.sql.
create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $patch$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $patch$;

-- the kinds, in the order buyers see them; `type` is the device type of the price table, `re` how a title of one starts
create function app.resale_kinds() returns table (code text, label text, line text, type text, re text, n integer) language sql immutable set search_path = app, pg_temp as $$
  values ('iphone', 'iPhone', 'Any model', 'iphone', '(apple )?iphone ?(se|x[rs]?|[0-9])', 1), ('samsung', 'Samsung phone', 'Galaxy S, A or Z', 'samsung-galaxy', '((samsung )?galaxy|samsung) ?(s|a|z|m|note|xcover)[ 0-9]', 2),
    ('pixel', 'Google Pixel', 'Any model', 'google-pixel', '(google )?pixel ?([0-9]|fold)', 3), ('android', 'Android phone', 'Other makers', 'other-android', '(oneplus [0-9n]|(motorola )?moto [a-z]|motorola (edge|razr)|xiaomi (redmi|poco|mi|[0-9])|nothing phone|sony xperia)', 4),
    ('ipad', 'iPad', 'Any size', 'ipad', '(apple )?ipads?', 5), ('macbook', 'MacBook', 'Air or Pro', 'macbook', '(apple )?macbooks?', 6) $$;
-- A title starts with the device; what follows "with", "no", a comma or a dash is an extra. A part or a watch is no device of a kind.
create function app.resale_kind(p_model uuid, p_title text) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((select k.code from app.device_model m join app.resale_kinds() k on k.type = m.type_id where m.id = p_model),
    (select k.code from app.resale_kinds() k, (select regexp_replace(btrim(p_title), '(,|\(|\+| - | \m(with|without|no|new|and|includ\w*|for)\M).*$', '', 'i') as h) t where p_model is null and t.h ~* ('^((used|refurbished) )?' || k.re)
      and t.h !~* '\m(cases?|covers?|chargers?|cables?|protectors?|keyboards?|pencils?|batter(y|ies)|box(es)?|watch(es)?|buds|airpods|screens?|glass|boards?|docks?|adapt[eo]rs?|stands?|sleeves?|parts?|tabs?|tablets?|scooters?)\M' order by k.n limit 1)) $$;
-- The pick of a kind: listed, never reserved, and never one sold as broken. The lowest price, then the one that waits longest.
create function app.shop_pick(p_kind text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.shop_item_json(i) from app.resale_item i where i.status = 'listed' and i.condition <> 'broken' and app.resale_kind(i.model_id, i.title) = p_kind order by i.price_cents, i.listed_at, i.id limit 1 $$;
-- The kinds as tiles (kit src/by-category/model.ts). The price is the price of the pick.
create function app.shop_kinds() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_agg(jsonb_build_object('code', k.code, 'label', k.label, 'line', k.line, 'open', m.c is not null, 'from_cents', m.c, 'href', '/shop/pick/' || k.code) order by k.n)
    from app.resale_kinds() k left join (select app.resale_kind(i.model_id, i.title) as kind, min(i.price_cents) as c from app.resale_item i where i.status = 'listed' and i.condition <> 'broken' group by 1) m on m.kind = k.code $$;

select pg_temp.patch_fn('app.shop_item_json(app.resale_item)'::regprocedure, $o$'status', i.status,$o$,
  $n$'status', i.status, 'kind', app.resale_kind(i.model_id, i.title), 'kind_label', (select k.label from app.resale_kinds() k where k.code = app.resale_kind(i.model_id, i.title)),$n$);
-- A request that came from a pick says so wherever the device is named (the lead, the alert, the email): another one of the kind is fine.
select pg_temp.patch_fn('app.lead_capture(jsonb)'::regprocedure, $o$i.title || ' (' || i.number || ')'$o$,
  $n$i.title || ' (' || i.number || ')' || coalesce((select ', or any ' || k.label || ' at that price' from app.resale_kinds() k where i.condition <> 'broken' and k.code = p ->> 'pick' and k.code = app.resale_kind(i.model_id, i.title)), '')$n$);

-- One To do names the kinds with nothing for sale; its words follow the shop, it closes by itself. Closed by
-- hand, it stays closed for 30 days.
insert into app.todo_rule (src, role, url) values ('shop_kind', 'sales', '/staff/shop');
create function app.shop_kind_watch() returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare v text; n integer := 0;
begin
  select string_agg(x ->> 'label', ', ') into v from jsonb_array_elements(app.shop_kinds()) x where not (x ->> 'open')::boolean;
  if v is null then update app.todo set done_at = now(), detail = 'Closed by itself: every kind has a device.' where source = 'shop_kind' and done_at is null; return 0; end if;
  v := 'Nothing for sale in the shop under: ' || v || '. List one of each; the shop says so until then';
  if exists (select from app.todo where source = 'shop_kind' and done_at is null) then update app.todo set title = v where source = 'shop_kind' and done_at is null and title <> v;
  elsif not exists (select from app.todo where source = 'shop_kind' and detail is null and done_at > now() - interval '30 days') then
    insert into app.todo (title, priority, source, role, url) values (v, 3, 'shop_kind', 'sales', '/staff/shop'); n := 1;
  end if;
  return n;
end $$;

revoke all on function app.resale_kinds(), app.resale_kind(uuid, text), app.shop_pick(text), app.shop_kinds(), app.shop_kind_watch() from public, anon, authenticated;
grant execute on function app.shop_pick(text), app.shop_kinds(), app.shop_kind_watch() to service_role;
update app.schema_marker set version = 159, applied_at = now();
