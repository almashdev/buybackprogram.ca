-- 0158 A day shown to people is the day in Toronto. The server's clock is UTC, so from 7 or 8 in the evening
-- current_date and a time cut to its day gave tomorrow: "Price table last set on", the date of a guide and of a review,
-- tips of the month, and the check that a cost, a review or an answer day is not in the future or past. These functions
-- now work on Toronto time. A copied review shows the day it was written, not the day it was copied here.
-- Backward compatible: same names, same answers. Test: db/tests/99_zz_toronto_days.sql.
create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $patch$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $patch$;
select pg_temp.patch_fn('app.reviews_public(text,integer)'::regprocedure, $$'date', published_at::date$$, $$'date', coalesce(written_on, published_at::date)$$);
-- newest first by the day that is shown
select pg_temp.patch_fn('app.reviews_public(text,integer)'::regprocedure, $$order by published_at desc), $$, $$order by coalesce(written_on, published_at::date) desc, published_at desc), $$);
select pg_temp.patch_fn('app.reviews_public(text,integer)'::regprocedure, $$from r order by published_at desc limit$$, $$from r order by coalesce(written_on, published_at::date) desc, published_at desc limit$$);

alter function app.reviews_public(text, integer) set timezone = 'America/Toronto';
alter function app.price_set(jsonb) set timezone = 'America/Toronto';
alter function app.prices_reviewed(jsonb) set timezone = 'America/Toronto';
alter function app.market_apply() set timezone = 'America/Toronto';
alter function app.howto_save(jsonb) set timezone = 'America/Toronto';
alter function app.outside_review_add(jsonb) set timezone = 'America/Toronto';
alter function app.outside_reviews_sync(jsonb) set timezone = 'America/Toronto';
alter function app.expense_add(jsonb) set timezone = 'America/Toronto';
alter function app.dispute_open(jsonb) set timezone = 'America/Toronto';
alter function app.my_tips(jsonb) set timezone = 'America/Toronto';
alter table app.device_price alter column set_on set default (now() at time zone 'America/Toronto')::date;
alter table app.howto alter column updated_on set default (now() at time zone 'America/Toronto')::date;

update app.schema_marker set version = 158, applied_at = now();
