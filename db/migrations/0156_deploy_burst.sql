-- 0156 The site steps back to its older build only when errors after a deploy go on: in three separate minutes or more (REQ-136; kit
-- sql/self-heal.sql.tmpl 0.108.2). One visitor who sends broken requests makes a burst, and a burst put an older build back.
-- Test: db/tests/99_zz_deploy_burst.sql.
create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $patch$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $patch$;

select pg_temp.patch_fn('app.heal_signals(timestamptz)'::regprocedure,
  $old$and x.at >= $1 - interval '1 hour') n_before$old$,
  $new$and x.at >= $1 - interval '1 hour') n_before,
                       count(distinct date_trunc('minute', x.at)) filter (where x.at >= $1) n_minutes$new$);
select pg_temp.patch_fn('app.heal_signals(timestamptz)'::regprocedure,
  $old$n_after > 3 * n_before$old$, $new$n_after > 3 * n_before and n_minutes >= 3$new$);

-- A lead that is given back is free at once: the giver's own hold ends with it.
select pg_temp.patch_fn('app.lead_release(jsonb)'::regprocedure, $old$claimed_at = null, updated_at$old$, $new$claimed_at = null, hold_until = null, hold_by = null, updated_at$new$);

update app.schema_marker set version = 156, applied_at = now();
