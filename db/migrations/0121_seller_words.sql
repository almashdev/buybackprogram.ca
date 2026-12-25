-- 0121: the check of the name on the bill of sale, in words that both staff and the seller can read (REQ-029, REQ-120). Its message goes
-- into the reminder email to the seller; it named "the seller" there. The account page and the app give the seller their own fix
-- (forSeller in seller-shape.ts). Test: db/tests/50_data_checks.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.dc_sale_name_mismatch(uuid)'::regprocedure,
  $o$'The bill of sale is signed in a name that is not the seller''s.'$o$, $n$'The name signed on the bill of sale is not the name on the account.'$n$);

update app.schema_marker set version = 121, applied_at = now();
