-- A text STOP also stops marketing email (REQ-132). The kit tests its own SQL; here: the numbers we hold for an address,
-- and what still goes.
select test.suite('text_stop');
insert into app.seller (email, name, phone) values ('stopper@stop.example.test', 'Sam Stopper', '(416) 555-0141'), ('other@stop.example.test', 'Ola Other', '416-555-0142');
insert into app.seller_alias (email, seller_id) select 'oldname@stop.example.test', id from app.seller where email = 'stopper@stop.example.test';
insert into app.lead (name, email, phone) values ('Lee Lead', ' Lead@stop.example.test ', '+1 647 555 0143 ext. 7');
insert into app.sale (code, title, offer_cents, contact) values (app.sale_code(), 'A phone', 1000, '{"email":"Buyer@stop.example.test","phone":"+16475550144"}');
insert into app.contact_consent (email, brand_id, channel, status, basis) select e, 'buyback', 'email', 'granted', 'express'
  from unnest(array['stopper@stop.example.test', 'lead@stop.example.test', 'buyer@stop.example.test', 'other@stop.example.test']) e;
create function pg_temp.may() returns text language sql as $$
  select string_agg(app.may_market_email(e)::text || ' ' || app.greeting_may(e)::text, ', ' order by o)
    from unnest(array['stopper@stop.example.test', 'lead@stop.example.test', 'buyer@stop.example.test', 'other@stop.example.test']) with ordinality x(e, o) $$;
create function pg_temp.mail(p_to text, p_code text, p_category text) returns text language sql as $$
  insert into app.notification_outbox (to_address, code, subject, html, body_text, category, unsubscribe_url)
  values (p_to, p_code, 's', 'h', 't', p_category, case when p_category = 'marketing' then 'https://example.test/u' end) returning status $$;

select test.eq('before a STOP all may be written', pg_temp.may(), 'true true, true true, true true, true true');
select pg_temp.mail('stopper@stop.example.test', 'comeback_1w', 'marketing');
select app.text_stops_set('["+14165550141", "+16475550143", "+16475550144"]');
select test.eq('a seller, a person with an enquiry only and one with a sale only get no marketing email and no greeting', pg_temp.may(), 'false false, false false, false false, true true');
select test.ok('nor an address merged into the seller''s', app.email_texted_stop('oldname@stop.example.test'));
select test.eq('marketing email already waiting is held', (select status from app.notification_outbox where to_address = 'stopper@stop.example.test' and code = 'comeback_1w'), 'suppressed');
select test.eq('email about a sale still goes', pg_temp.mail('stopper@stop.example.test', 'offer_ready', 'transactional'), 'queued');
select test.eq('offers filed under another category do not: ' || c, pg_temp.mail('lead@stop.example.test', c, 'transactional'), 'suppressed')
  from unnest(array['rewards_bonus', 'sell_continue_request']) c;
select test.ok('nor an agent''s follow-up nobody waits for', app._agent_opted_out('lead@stop.example.test', null));
select app.text_stops_set('[]');
select test.eq('START ends it', pg_temp.may(), 'true true, true true, true true, true true');
select test.eq('and offers go again', pg_temp.mail('lead@stop.example.test', 'rewards_bonus', 'transactional'), 'queued');

delete from app.notification_outbox where to_address like '%@stop.example.test';
delete from app.text_stop_sync where singleton;
delete from app.contact_consent where email like '%@stop.example.test';
delete from app.sale where lower(contact ->> 'email') like '%@stop.example.test';
delete from app.lead where name = 'Lee Lead';
delete from app.seller where email like '%@stop.example.test';
