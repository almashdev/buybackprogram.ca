-- 0158: a day shown to people is the day in Toronto, also in the evening when the server's clock (UTC) says tomorrow.
select test.suite('days in Toronto');
create temp table was_r as select status, id from app.review;
update app.review set status = 'hidden' where status = 'published';
insert into app.review (source, external_id, rating, body, display_name, status, published_at, written_on) values
  ('profile', 'toronto-day-0001', 5, 'Shown by its time', 'Test A.', 'published', '2026-12-01T02:00:00Z', null),
  ('profile', 'toronto-day-0002', 5, 'Shown by the day it was written', 'Test B.', 'published', '2026-12-20T15:00:00Z', '2026-03-05');
select test.eq('a review at 9 p.m. shows that day', app.reviews_public(null, 9) -> 'rows' -> 0 ->> 'date', '2026-11-30');
select test.eq('a copied review shows the day it was written, and stands in that place', app.reviews_public(null, 9) -> 'rows' -> 1 ->> 'date', '2026-03-05');
delete from app.review where external_id like 'toronto-day-%';
update app.review r set status = w.status from was_r w where w.id = r.id and r.status is distinct from w.status;
select test.eq('every function that writes or checks a day for people works on Toronto time', (select string_agg(p.proname, ', ' order by p.proname) from pg_proc p
  where p.pronamespace = 'app'::regnamespace and p.proname in ('reviews_public', 'price_set', 'prices_reviewed', 'market_apply', 'howto_save', 'outside_review_add', 'outside_reviews_sync', 'expense_add', 'dispute_open', 'my_tips')
    and not coalesce('TimeZone=America/Toronto' = any (p.proconfig), false)), null);
