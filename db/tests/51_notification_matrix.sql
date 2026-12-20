-- REQ-035: the notification matrix. Every email in emails/catalogue.json has a recipient and a channel in
-- app.notification_type (the audience and category the outbox sends by), and every type the database can send has an email.
select test.suite('51 notification matrix');
\set cat `cat "$(git rev-parse --show-toplevel 2>/dev/null || pwd)/emails/catalogue.json"`
create temp table nm_cat as select e ->> 'code' code, e ->> 'audience' aud, e ->> 'category' cat from jsonb_array_elements(:'cat'::jsonb) e;
select test.ok('the catalogue was read', (select count(*) from nm_cat) > 50);
select test.eq('every catalogued email has a recipient and a channel in the database',
  (select string_agg(c.code, ', ' order by c.code) from nm_cat c left join app.notification_type t on t.code = c.code
    where t.code is null or t.audience is null or t.category is null), null);
select test.eq('the recipient matches the catalogue (seller or staff)',
  (select string_agg(c.code, ', ' order by c.code) from nm_cat c join app.notification_type t on t.code = c.code
    where t.audience <> case when c.aud = 'seller' then 'seller' else 'staff' end), null);
select test.eq('the channel matches the catalogue (marketing, seller transactional, staff)',
  (select string_agg(c.code, ', ' order by c.code) from nm_cat c join app.notification_type t on t.code = c.code
    where t.category <> case when c.cat = 'marketing' then 'marketing' when c.aud = 'seller' then 'transactional' else 'staff' end), null);
select test.eq('every type the database can send has an email in the catalogue',
  (select string_agg(t.code, ', ' order by t.code) from app.notification_type t where not exists (select 1 from nm_cat c where c.code = t.code)), null);
drop table nm_cat;
