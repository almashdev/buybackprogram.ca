-- 0113: a carrier-locked phone at the counter, and "when do I get paid" in chat.
-- A walk-in sale takes the locked price and keeps the lock on the device, like every other offer. A question about when the money
-- comes gets our answer about payment, not a price, also when it names a model.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.sale_walk_in(jsonb)'::regprocedure, $o$v_email text := nullif(lower(trim(p ->> 'email')), '');$o$, $n$v_email text := nullif(lower(trim(p ->> 'email')), ''); v_locked boolean := coalesce((p ->> 'carrier_locked')::boolean, false);$n$);
select pg_temp.patch_fn('app.sale_walk_in(jsonb)'::regprocedure, $o$from app.price_current(m.id, v_storage, p ->> 'condition') pc;$o$, $n$from app.price_for(m.id, v_storage, p ->> 'condition', v_locked) pc;$n$);
select pg_temp.patch_fn('app.sale_walk_in(jsonb)'::regprocedure, $o$quoted_condition, unit_cents) values (v_id, 1, m.id, m.name, v_storage, p ->> 'condition', v_unit);$o$,
  $n$quoted_condition, carrier_locked, unit_cents) values (v_id, 1, m.id, m.name, v_storage, p ->> 'condition', v_locked, v_unit);$n$);
select pg_temp.patch_fn('app.chat_send(jsonb)'::regprocedure, 'a := app.chat_price_answer(v_body);',
  $n$if not (lower(v_body) ~ '\m(when|how (soon|fast|quick|quickly|long))\M[^.?!]*\m(paid|pay me|pay out|payout|payment|money)\M' and lower(v_body) !~ '(how much|worth|\mprices?\M|\moffer\M|\mvalue\M)') then a := app.chat_price_answer(v_body); end if;$n$);

update app.schema_marker set version = 113, applied_at = now();
