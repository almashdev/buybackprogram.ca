-- 0108: nobody keeps a way into an account whose address somebody else proved; the Almash login; confirmed price alerts; the locked grade.
select test.suite('account safety');
create function pg_temp.taken(p_email text) returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into app.seller (email, name, password_hash) values (p_email, 'Someone Else', 'attacker-hash') returning id into v;
  insert into app.seller_session (token_hash, seller_id, expires_at) values ('attacker-' || p_email, v, now() + interval '1 day');
  return v;
end $$;
create function pg_temp.clean(p_seller uuid) returns boolean language sql as $$
  select (select password_hash is null and email_verified_at is not null from app.seller where id = p_seller) and not exists (select 1 from app.seller_session where seller_id = p_seller) $$;
create temp table t as select pg_temp.taken('safe1@example.test') g, pg_temp.taken('safe2@example.test') l, pg_temp.taken('safe3@example.test') a;
select test.ok('Google: the owner signs in', app.seller_oauth('{"sub":"g-safe-0001","email":"safe1@example.test","email_verified":"true"}') = (select g from t));
select test.ok('and the password and sessions from before the proof are gone', pg_temp.clean((select g from t)));
insert into app.seller_link (token_hash, seller_id, purpose, expires_at) values (app.token_hash('safe-link-token'), (select l from t), 'sign_in', now() + interval '1 hour');
select test.ok('the emailed link: the same', app.seller_link_use('safe-link-token', 'sign_in') = (select l from t) and pg_temp.clean((select l from t)));
select test.ok('the Almash login: the same', app.seller_almash('Safe3@Example.test') ->> 'id' = (select a::text from t) and pg_temp.clean((select a from t)));
update app.seller set password_hash = 'own-hash' where email like 'safe%@example.test';
insert into app.seller_session (token_hash, seller_id, expires_at) select 'own-' || id, id, now() + interval '1 day' from app.seller where email like 'safe%@example.test';
select app.seller_oauth('{"sub":"g-safe-0001","email":"safe1@example.test","email_verified":"true"}'), app.seller_almash('safe3@example.test');
select test.eq('a proved account keeps its password and sessions', (select count(*) from app.seller s join app.seller_session x on x.seller_id = s.id where s.email like 'safe%@example.test' and s.password_hash = 'own-hash'), 3::bigint);
select test.ok('a new address is let in', (app.seller_almash('safe4@example.test') ->> 'ok')::boolean);
select test.ok('with an account of its own', exists (select 1 from app.seller where email = 'safe4@example.test' and email_verified_at is not null));
update app.setting set value = 'false' where key = 'signin_almash_on';
select test.eq('switched off in settings', app.seller_almash('safe3@example.test') ->> 'reason', 'switched_off');
update app.setting set value = 'true' where key = 'signin_almash_on';

-- price alerts start with the button in the email
create temp table w as select app.price_watch_add('{"email":"safe5@example.test","model":"iphone-13","storage":"128GB","condition":"good","consent_text":"Email me when this price goes up."}') r;
select test.ok('one email asks to start the alert', (select count(*) = 1 from app.notification_outbox where code = 'price_watch_confirm' and to_address = 'safe5@example.test'));
update app.price_watch set base_cents = 1000 where email = 'safe5@example.test'; create temp table keep_q as select key, value from app.setting where key in ('quiet_from_hour', 'quiet_until_hour');
update app.setting set value = '0' where key in ('quiet_from_hour', 'quiet_until_hour'); select app.price_watch_tick();
select test.eq('nothing is sent before that', (select count(*) from app.notification_outbox where code = 'price_watch_up' and to_address = 'safe5@example.test'), 0::bigint);
select app.price_watch_confirm((select token from app.price_watch where email = 'safe5@example.test')), app.price_watch_tick();
select test.eq('and after it the alert works', (select count(*) from app.notification_outbox where code = 'price_watch_up' and to_address = 'safe5@example.test'), 1::bigint);
select app.price_watch_add('{"email":"safe5@example.test","model":"iphone-15","storage":"128GB","condition":"good","consent_text":"Email me when this price goes up."}');
select test.eq('a second device needs no second answer', (select count(*) from app.price_watch where email = 'safe5@example.test' and confirmed_at is not null), 2::bigint);
select app.price_watch_add('{"email":"safe6@example.test","model":"iphone-13","storage":"128GB","condition":"good","consent_text":"Email me when this price goes up."}');
update app.price_watch set consent_at = now() - interval '8 days' where email = 'safe6@example.test'; select app.price_watch_tick();
select test.eq('an alert nobody started ends after a week', (select end_reason from app.price_watch where email = 'safe6@example.test'), 'expired');
select test.throws('a made-up link starts nothing', $$select app.price_watch_confirm(repeat('0', 64))$$, 'not valid');
update app.setting s set value = k.value from keep_q k where k.key = s.key;

select test.throws('February 31 is no birthday', format($$select app.seller_birthday_set('%s', '02-31')$$, (select a from t)), 'does not have that day');
select app.seller_birthday_set((select a from t), '02-29');
select test.eq('February 29 is', (select birth_md from app.seller where id = (select a from t)), '02-29');
