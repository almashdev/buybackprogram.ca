-- The newest message of a waiting chat always shows in its To do: each of the last three is cut at 120, not the three together at 400,
-- so two long older ones no longer push it off the end. Follows 0188 (platform REQ-141).
create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $patch$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $patch$;

select pg_temp.patch_fn('app.reply_todo_words()'::regprocedure, $o$case when length(m.body) > 400 then left(m.body, 397) || '...' else m.body end$o$, 'm.body');
select pg_temp.patch_fn('app.reply_todo_words()'::regprocedure, $o$string_agg(y.body, ' / ' order by y.id)$o$, $n$string_agg(case when length(y.body) > 120 then left(y.body, 117) || '...' else y.body end, ' / ' order by y.id)$n$);

update app.schema_marker set version = 190, applied_at = now();
