-- 0101: one price for a carrier-locked device. The estimator took the locked factor off (the settings carrier_locked_multiplier and
-- quote_round_dollars), but an offer made with no valid quote paid the full table price. Both now ask app.price_for, and so does the
-- check that works out an offer of the Sales agent again (REQ-050). A quote that still holds is paid as shown, for the lock it was made
-- for. Tests: db/tests/99_locked_price.sql. Backward compatible: the same functions with the same fields.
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

-- Today's price of one device, locked to a carrier or not: the only place that takes the locked factor off the table price.
create function app.price_for(p_model uuid, p_storage text, p_condition text, p_locked boolean, out price_cents integer, out set_on date)
language sql stable security definer set search_path = app, pg_temp as $$
  select case when p_locked and pc.price_cents is not null then greatest((round(pc.price_cents * app.setting_num('carrier_locked_multiplier', 0.9) / r.cents) * r.cents)::integer, r.cents) else pc.price_cents end, pc.set_on
  from app.price_current(p_model, p_storage, p_condition) pc, (select greatest(app.setting_num('quote_round_dollars', 5)::integer, 1) * 100 as cents) r $$;
revoke all on function app.price_for(uuid, text, text, boolean) from public, anon, authenticated;

-- the estimator
select pg_temp.patch_fn('app.quote_make(jsonb)'::regprocedure, o, n) from (values
  ('select pc.price_cents, pc.set_on into v_price, v_set from app.price_current(v_model.id, p ->> ''storage'', p ->> ''condition'') pc;', 'select pc.price_cents, pc.set_on into v_unit, v_set from app.price_for(v_model.id, p ->> ''storage'', p ->> ''condition'', v_locked) pc;'),
  ('if v_price is null then', 'if v_unit is null then'),
  (E'  v_unit := case when v_locked then greatest((round(v_price * app.setting_num(''carrier_locked_multiplier'', 0.9) / v_round) * v_round)::integer, v_round) else v_price end;\n', ''),
  ('v_price integer; v_set date;', 'v_set date;'),
  (E'9999);\n  v_round integer := greatest(app.setting_num(''quote_round_dollars'', 5)::integer, 1) * 100;', '9999);')) x (o, n);

-- the offer: the lock as Sales give it, else as the quote says; the quote's price only for the same lock
select pg_temp.patch_fn('app.offer_create(jsonb)'::regprocedure, o, n) from (values
  ('v_bonus integer := 0;', 'v_bonus integer := 0; v_locked boolean;'),
  ('select pc.price_cents into v_table from app.price_current(m.id, v_storage, v_cond) pc;', E'v_locked := coalesce((p ->> ''carrier_locked'')::boolean, q.carrier_locked, false);\n  select pc.price_cents into v_table from app.price_for(m.id, v_storage, v_cond, v_locked) pc;'),
  ('and q.condition = v_cond and q.storage = v_storage then', 'and q.condition = v_cond and q.storage = v_storage and q.carrier_locked = v_locked then'),
  ('case when q.valid_until > now() then q.unit_price_cents end), 0)', 'case when q.valid_until > now() and q.carrier_locked = v_locked then q.unit_price_cents end), 0)'),
  ('coalesce((p ->> ''carrier_locked'')::boolean, q.carrier_locked, false), v_unit);', 'v_locked, v_unit);')) x (o, n);

-- the agent's offer, worked out again before it goes out
select pg_temp.patch_fn('app._agent_asked(app.lead)'::regprocedure, o, n) from (values
  (E'  -- the table price is for an unlocked phone: a locked one has its price only on a quote that still holds\n', ''),
  ('when locked is not true then (select p.price_cents from app.price_current(model_id, storage, condition) p) end;', 'else (select p.price_cents from app.price_for(model_id, storage, condition, coalesce(locked, false)) p) end;')) x (o, n);

update app.schema_marker set version = 101, applied_at = now();
