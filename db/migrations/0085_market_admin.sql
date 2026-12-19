-- 0085 REQ-106 (Abbas, Dec 15): the Admin and Sales price screen. The market list also answers the table price and the pinned flag
-- of each row, and a pin or unpin action sets market_pinned without changing the price. Kijiji needs no change here: 0081 already
-- allows source 'kijiji' on app.market_sample.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.market_prices(jsonb)'::regprocedure, $old$join app.device_model m on m.id = mp.model_id$old$,
  $new$join app.device_model m on m.id = mp.model_id
    left join app.device_price dp on dp.model_id = mp.model_id and dp.storage = mp.storage and dp.condition = mp.condition$new$);
select pg_temp.patch_fn('app.market_prices(jsonb)'::regprocedure, $old$'updated_at', mp.updated_at)$old$,
  $new$'updated_at', mp.updated_at, 'price_cents', dp.price_cents, 'pinned', coalesce(dp.market_pinned, false))$new$);

-- Pin or unpin one price-table row. A pinned row is never overwritten by the daily job. The row must exist (set a price first).
create function app.market_pin_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_pin boolean := coalesce((p ->> 'pinned')::boolean, false); v_id uuid;
begin
  update app.device_price dp set market_pinned = v_pin
   from app.device_model m
   where m.id = dp.model_id and m.slug = p ->> 'model' and dp.storage = upper(p ->> 'storage') and dp.condition = p ->> 'condition'
  returning dp.id into v_id;
  if v_id is null then raise exception 'That row is not in the price table yet. Set its price first.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['prices']);
  return jsonb_build_object('ok', true, 'pinned', v_pin);
end $$;
revoke all on function app.market_pin_set(jsonb) from public, anon, authenticated;

-- A sample added by a person is always a Marketplace sample (the source the browser sends is ignored), at most market_sample_daily_cap
-- a day and 5 a minute per person. The jobs call market_sample_add directly with their own source.
insert into app.setting (key, value, label, grp, is_public) values
  ('market_sample_daily_cap', '30', 'Most market samples one staff member may add in a day', 'pricing', false);
create function app.market_sample_staff(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if not app.rate_check('market_sample_min:' || p_staff, 5, '1 minute') then raise exception 'Too many samples at once. Wait a minute and try again.' using errcode = 'P0001'; end if;
  if not app.rate_check('market_sample_day:' || p_staff, greatest(1, app.setting_num('market_sample_daily_cap', 30)::integer), '1 day') then
    raise exception 'You reached the daily limit for samples. Try again tomorrow.' using errcode = 'P0001'; end if;
  return app.market_sample_add(p || jsonb_build_object('source', 'manual_marketplace'));
end $$;
revoke all on function app.market_sample_staff(jsonb, uuid) from public, anon, authenticated, service_role;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:price_market_sample' then return app.market_sample_add(p);$old$,
  $new$    when 'staff_do:price_market_sample' then return app.market_sample_staff(p, p_staff);
    when 'staff_do:price_market_pin' then return app.market_pin_set(p);$new$);
update app.schema_marker set version = 85, applied_at = now();
