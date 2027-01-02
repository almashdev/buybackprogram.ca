-- 0169: late mail, new devices, the offer link again, drop-offs of today, a partner's notice, "it arrived", the name in the chat.
select test.suite('gaps jan 1');
select test.mk_staff('gj_ada', 'sales'); select test.mk_staff('gj_ivy', 'intake'); select test.mk_staff('gj_fin', 'finance'); select test.mk_staff('gj_root', 'admin');
create function pg_temp.sent(p_code text, p_tag text) returns bigint language sql as $$ select count(*) from app.notification_outbox where code = p_code and to_address = 'gj-' || p_tag || '@people.example' $$;
create function pg_temp.sale(p_tag text, p_status text) returns uuid language plpgsql as $$
declare v uuid := test.id('gj:' || p_tag);
begin
  insert into app.sale (id, code, title, status, contact, offer_cents, token, accepted_at, expires_at)
  values (v, app.sale_code(), 'iPhone 13', p_status, jsonb_build_object('email', 'gj-' || p_tag || '@people.example', 'name', 'Lee Example'), 10000, md5('gj' || p_tag) || md5(p_tag || 'gj'), case when p_status <> 'offered' then now() end, now() + interval '5 days');
  return v;
end $$;
create function pg_temp.by(p_who text, p_call text, p_name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.q(p_who text, p_name text, p jsonb) returns text language sql as $$ select format('select app.door(%L, ''aal2'', ''staff_do'', %L, %L)', test.id('staff:' || p_who), p_name, p) $$;

-- 1. late mail
select pg_temp.sale('booked', 'dropoff_booked'), pg_temp.sale('over', 'dropoff_booked'), pg_temp.sale('took', 'accepted');
update app.sale set dropoff_at = now() + interval '3 hours' where id = test.id('gj:booked'); update app.sale set dropoff_at = now() - interval '1 minute' where id = test.id('gj:over');
insert into app.notification_outbox (to_address, subject, html, body_text, category, code, vars, created_at, send_after, attempts, claimed_at) select 'gj-late@people.example', k, '', '', 'transactional', c, v::jsonb, now() - a, now() - s, t, cl from (values
  ('link-old', 'account_sign_in_link', '{"link_token":"x"}', interval '31 minutes', interval '31 minutes', 0, null::timestamptz), ('link-new', 'account_sign_in_link', '{"link_token":"x"}', interval '29 minutes', interval '29 minutes', 0, null),
  ('request-page', 'account_sign_in_link', '{"link_token":"","request_token":"x"}', interval '2 days', interval '2 days', 0, null), ('in-hand', 'account_sign_in_link', '{"link_token":"x"}', interval '31 minutes', interval '31 minutes', 0, now()),
  ('tried', 'staff_digest_sales', '{}', interval '21 hours', interval '1 minute', 3, null), ('planned', 'holiday_greeting', '{}', interval '3 days', interval '1 hour', 0, null),
  ('receipt', 'payout_sent', '{}', interval '9 days', interval '9 days', 0, null), ('security', 'account_security_notice', '{}', interval '9 days', interval '9 days', 0, null), ('answer', 'chat_reply', '{}', interval '9 days', interval '9 days', 0, null),
  ('soon', 'dropoff_reminder', jsonb_build_object('sale_id', test.id('gj:booked'))::text, interval '1 hour', interval '1 hour', 0, null), ('missed', 'dropoff_reminder', jsonb_build_object('sale_id', test.id('gj:over'))::text, interval '1 hour', interval '1 hour', 0, null),
  ('answered', 'offer_reminder', jsonb_build_object('sale_id', test.id('gj:took'))::text, interval '1 hour', interval '1 hour', 0, null)) x(k, c, v, a, s, t, cl);
update app.notification_outbox set status = 'queued', last_error = 'no answer' where subject = 'tried' and to_address = 'gj-late@people.example';
select app.outbox_drop_late();
select test.eq('what is about a moment that is over is dropped, and only that', (select string_agg(subject, ',' order by subject) from app.notification_outbox where to_address = 'gj-late@people.example' and status = 'suppressed'), 'answered,link-old,missed,tried');
select test.eq('with a reason that keeps what went wrong', (select last_error from app.notification_outbox where subject = 'tried' and to_address = 'gj-late@people.example'), 'too late to send. no answer');
select test.ok('staff see it in the list of emails that did not arrive', exists (select 1 from jsonb_array_elements(pg_temp.by('gj_root', 'staff_read', 'emails_undelivered', '{}')) r where r ->> 'why' = 'It waited until its moment was over' and r ->> 'to' = 'gj-late@people.example'));
delete from app.notification_outbox where to_address = 'gj-late@people.example';
-- an offer that waited while the sale went on, or whose last day is over
select pg_temp.sale('off', 'offered'), pg_temp.sale('offold', 'offered'), pg_temp.sale('fin', 'final_offer_sent'), pg_temp.sale('finold', 'final_offer_sent');
update app.sale set expires_at = now() - interval '1 minute' where id = test.id('gj:offold'); update app.sale set final_offer_at = now() - interval '1 day' where id = test.id('gj:fin'); update app.sale set final_offer_at = now() - interval '60 days' where id = test.id('gj:finold');
insert into app.notification_outbox (to_address, subject, html, body_text, category, code, vars) select 'gj-late@people.example', c || ' ' || t, '', '', 'transactional', c, jsonb_build_object('sale_id', test.id('gj:' || t))
  from (values ('offer_ready', 'off'), ('offer_ready', 'offold'), ('offer_ready', 'took'), ('bulk_offer_ready', 'off'), ('bulk_offer_ready', 'offold'), ('bulk_offer_ready', 'took'), ('final_offer_ready', 'fin'), ('final_offer_ready', 'finold'), ('final_offer_ready', 'took')) x(c, t);
select app.outbox_drop_late();
select test.eq('an offer email goes only while the offer is open', (select string_agg(subject, ',' order by subject) from app.notification_outbox where to_address = 'gj-late@people.example' and status = 'queued'), 'bulk_offer_ready off,final_offer_ready fin,offer_ready off');
delete from app.notification_outbox where to_address = 'gj-late@people.example';

-- 2. a device the account never used
select test.eq('devices in words', array[app.device_words('Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605 (KHTML, like Gecko) Version/19.1 Mobile/15E Safari/604'), app.device_words('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537 (KHTML, like Gecko) Chrome/140.0 Safari/537 Edg/140.0'),
  app.device_words('BuyBack app okhttp/4.12'), app.device_words(null)]::text, array['Safari on iPhone', 'Edge on Windows', 'the BuyBack app on Android', 'a device we do not know']::text);
insert into app.seller (id, email, name, email_verified_at) values (test.id('gj:dev'), 'gj-dev@people.example', 'Dev Example', now());
select app.seller_session_open(test.id('gj:dev'), 'gjh1', 'Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537');
select test.eq('the first device says nothing', pg_temp.sent('account_security_notice', 'dev'), 0::bigint);
select app.seller_session_open(test.id('gj:dev'), 'gjh2', 'Mozilla/5.0 (Windows NT 10.0) Chrome/141.0 Safari/537');
select test.eq('nor the same one after an update of its browser', pg_temp.sent('account_security_notice', 'dev'), 0::bigint);
select app.seller_session_open(test.id('gj:dev'), 'gjh3', 'Mozilla/5.0 (Android 16) Firefox/140.0'), app.seller_session_open(test.id('gj:dev'), 'gjh4', 'Mozilla/5.0 (Android 16) Firefox/140.0');
select test.eq('a new device is told, once', pg_temp.sent('account_security_notice', 'dev'), 1::bigint);
select test.ok('with the device', (select vars ->> 'what' like 'New sign-in: Firefox on Android, %' from app.notification_outbox where code = 'account_security_notice' and to_address = 'gj-dev@people.example'));

-- 3. only the seller accepts
select pg_temp.sale('open', 'offered'), pg_temp.sale('done', 'accepted'), pg_temp.sale('day', 'offered'); update app.sale set expires_at = now() - interval '1 minute' where id = test.id('gj:day');
select pg_temp.by('gj_ada', 'staff_do', 'offer_resend', jsonb_build_object('id', test.id('gj:open')));
select test.eq('the offer goes out again and is not accepted', pg_temp.sent('offer_ready', 'open') || (select status from app.sale where id = test.id('gj:open')), '1offered');
select test.throws('not twice in ten minutes', pg_temp.q('gj_ada', 'offer_resend', jsonb_build_object('id', test.id('gj:open'))), 'The offer went out a few minutes ago. Give it ten minutes to arrive.');
select test.throws('nor for an offer that was answered', pg_temp.q('gj_ada', 'offer_resend', jsonb_build_object('id', test.id('gj:done'))), 'There is no open offer to send again.');
select test.throws('nor after its last day', pg_temp.q('gj_ada', 'offer_resend', jsonb_build_object('id', test.id('gj:day'))), 'This offer has passed its last day.');
select test.throws('Intake does not send offers', pg_temp.q('gj_ivy', 'offer_resend', jsonb_build_object('id', test.id('gj:open'))), 'This is for Sales and administrators.');
select test.throws('staff cannot accept for a seller', pg_temp.q('gj_root', 'offer_accept_staff', jsonb_build_object('id', test.id('gj:open'))), 'That action is not available.');

-- 4. who comes in
select pg_temp.sale('today', 'dropoff_booked'), pg_temp.sale('tomorrow', 'dropoff_booked'), pg_temp.sale('later', 'dropoff_booked'), pg_temp.sale('here', 'received');
update app.sale set dropoff_at = (app.today_toronto() + case id when test.id('gj:today') then 0 when test.id('gj:here') then 0 when test.id('gj:tomorrow') then 1 else 2 end + time '14:30') at time zone 'America/Toronto' where id in (test.id('gj:today'), test.id('gj:tomorrow'), test.id('gj:later'), test.id('gj:here'));
create function pg_temp.coming(p_who text) returns text language sql as $$ select string_agg(r ->> 'day' || ' ' || (r ->> 'time') || ' ' || (r ->> 'seller_name'), ', ' order by r ->> 'day') from jsonb_array_elements(pg_temp.by(p_who, 'staff_read', 'today', '{}') -> 'dropoffs') r where r ->> 'id' in (test.id('gj:today')::text, test.id('gj:tomorrow')::text, test.id('gj:later')::text, test.id('gj:here')::text) $$;
select test.eq('Intake sees today and tomorrow, with the time in Toronto', pg_temp.coming('gj_ivy'), 'Today 2:30 pm Lee Example, Tomorrow 2:30 pm Lee Example');
select test.eq('Finance does not', pg_temp.coming('gj_fin'), null::text);

-- 5. a partner hears it before it starts
create function pg_temp.partner(p jsonb) returns jsonb language sql as $$ select pg_temp.by('gj_root', 'admin_do', 'partner_save', '{"name":"Gap Shop","slug":"gj-shop","contact_email":"gj-shop@people.example"}'::jsonb || p) $$;
create function pg_temp.pays() returns text language sql as $$ select commission_cents || ':' || coalesce(commission_next_cents || ' in ' || commission_next_on - app.today_toronto(), 'none') from app.partner where slug = 'gj-shop' $$;
select pg_temp.partner('{"commission_cents":5000}'), pg_temp.partner('{"commission_cents":1000}');
select test.eq('a partner who is being set up changes at once', pg_temp.pays(), '1000:none');
update app.partner set created_at = now() - interval '30 days' where slug = 'gj-shop'; delete from app.notification_outbox where to_address = 'gj-shop@people.example';
select pg_temp.partner('{"commission_cents":600}'), pg_temp.partner('{"commission_cents":600}');
select test.eq('a lower amount waits seven days', pg_temp.pays(), '1000:600 in 7');
select test.eq('and is told now, once, with its day', (select string_agg((vars ->> 'old_price') || ' ' || (vars ->> 'new_price') || ' ' || (vars ->> 'from_day'), '|') from app.notification_outbox where to_address = 'gj-shop@people.example'), '$10 $6 ' || to_char(app.today_toronto() + 7, 'FMMonth FMDD'));
select pg_temp.partner('{}');
select test.eq('an empty amount changes nothing', pg_temp.pays(), '1000:600 in 7');
select app.partner_commission_start();
select test.eq('it does not start early', pg_temp.pays(), '1000:600 in 7');
select pg_temp.partner('{"commission_cents":1000}');
select test.eq('the old amount again cancels it, and that is told', pg_temp.pays() || (select vars ->> 'stays' from app.notification_outbox where to_address = 'gj-shop@people.example' order by created_at desc, (vars ->> 'stays') desc limit 1), '1000:nonetrue');
select pg_temp.partner('{"commission_cents":600}'); update app.partner set commission_next_on = app.today_toronto() where slug = 'gj-shop'; delete from app.notification_outbox where to_address = 'gj-shop@people.example';
insert into app.lead (id, kind, form, email, name, status, partner_id) select test.id('gj:plead'), 'sell', 'estimator', 'gj-plead@people.example', 'Lee Example', 'won', id from app.partner where slug = 'gj-shop';
select pg_temp.sale('paid', 'inspected'); update app.sale set lead_id = test.id('gj:plead') where id = test.id('gj:paid');
insert into app.partner_earning (partner_id, sale_id, cents) select p.id, test.id('gj:done'), 1000 from app.partner p where slug = 'gj-shop';
update app.sale set status = 'paid_out', paid_at = now() where id = test.id('gj:paid');
select test.eq('a sale paid on the day earns the new amount, and earlier ones keep theirs', (select string_agg(cents::text, ',' order by cents) from app.partner_earning e join app.partner p on p.id = e.partner_id where p.slug = 'gj-shop') || ' ' || pg_temp.pays(), '600,1000 600:none');
select test.eq('with no second email', (select count(*) from app.notification_outbox where to_address = 'gj-shop@people.example'), 0::bigint);
select pg_temp.partner('{"commission_cents":900}');
select test.eq('a higher amount starts at once and is told', pg_temp.pays() || (select vars ->> 'from_day' from app.notification_outbox where to_address = 'gj-shop@people.example'), '900:none' || to_char(app.today_toronto(), 'FMMonth FMDD'));

-- 6. it arrived
create function pg_temp.mail(p_tag text, p_id text, p_auto boolean default false) returns text language sql as $$ select app.inbound_email_take(jsonb_build_object('from', 'gj-' || p_tag || '@people.example', 'to', 'sales@example.test', 'subject', 'Re: my phone', 'text', 'When do I come?', 'message_id', p_id, 'auto', p_auto)) ->> 'matched' $$;
select test.eq('an automatic answer gets none', pg_temp.mail('open', '<gj0@x>', true) || pg_temp.sent('message_received', 'open'), 'set_aside0');
select test.eq('an email on an open sale is answered at once', pg_temp.mail('open', '<gj1@x>') || pg_temp.sent('message_received', 'open'), 'sale1');
select test.eq('a second one while they wait is not', pg_temp.mail('open', '<gj2@x>') || pg_temp.sent('message_received', 'open'), 'sale1');
update app.notification_outbox set created_at = now() - interval '2 days' where code = 'message_received' and to_address = 'gj-open@people.example';
select test.eq('also not two days later', pg_temp.mail('open', '<gj3@x>') || pg_temp.sent('message_received', 'open'), 'sale1');
insert into app.sale_message (sale_id, sender, body) values (test.id('gj:open'), 'staff', 'Friday is fine.');
select test.eq('after our answer, a new question is', pg_temp.mail('open', '<gj4@x>') || pg_temp.sent('message_received', 'open'), 'sale2');
insert into app.seller (id, email, name, person_only) values (test.id('gj:hand'), 'gj-today@people.example', 'Lee Example', true);
select test.eq('never to someone only a person writes to', pg_temp.mail('today', '<gj5@x>') || pg_temp.sent('message_received', 'today'), 'sale0');

-- to the address that wrote, and only when it is this seller's own
insert into app.seller (id, email, name, email_verified_at) values (test.id('gj:two'), 'gj-two@people.example', 'Two Example', now()); insert into app.seller_alias (email, seller_id) values ('gj-twoold@people.example', test.id('gj:two'));
select pg_temp.sale('twosale', 'received'); update app.sale set seller_id = test.id('gj:two') where id = test.id('gj:twosale');
select test.eq('a receipt by its sorting is kept on the sale and gets no answer', (app.inbound_email_take('{"from":"gj-two@people.example","to":"sales@example.test","subject":"Receipt","text":"Your order is paid","message_id":"<gj6@x>","why":"receipt"}') ->> 'matched') || pg_temp.sent('message_received', 'two'), 'sale0');
select test.eq('an older address of the seller gets the answer itself', pg_temp.mail('twoold', '<gj7@x>') || pg_temp.sent('message_received', 'twoold') || pg_temp.sent('message_received', 'two'), 'sale10');
delete from app.notification_outbox where code = 'message_received';
select test.eq('an address that is not of this seller gets none', pg_temp.mail('twosale', '<gj8@x>') || (select count(*) from app.notification_outbox where code = 'message_received'), 'sale0');

-- 7. who writes in the chat
create temp table gjc as select app.chat_send(jsonb_build_object('body', 'Is my phone there yet?', 'seller', test.id('gj:dev'))) ->> 'token' as t;
select test.eq('the desk sees the name and address of a signed-in seller', (select (r ->> 'name') || ' ' || (r ->> 'has_email') || ' ' || (pg_temp.by('gj_ada', 'staff_read', 'chat_get', jsonb_build_object('id', r ->> 'id')) ->> 'email') from jsonb_array_elements(pg_temp.by('gj_ada', 'staff_read', 'chats_list', '{}') -> 'rows') r
  where r ->> 'id' = (select id::text from app.chat where token = (select t from gjc))), 'Dev Example true gj-dev@people.example');
select test.ok('the page of the chat does not show them', not (app.chat_view((select t from gjc), test.id('gj:dev')) ?| array['name', 'email']));
select test.eq('a visitor has no name', (select contact_name from app.chat where token = app.chat_send('{"body":"Hello there"}') ->> 'token'), null::text);
-- the next person on the same phone holds the same key
create function pg_temp.say(p_token text, p_seller text, p_body text default 'Hello again') returns text language sql as $$ select app.chat_send(jsonb_build_object('token', p_token, 'body', p_body, 'seller', case when p_seller <> '' then test.id('gj:' || p_seller) end)) ->> 'token' $$;
select test.ok('the seller who wrote reads the chat', app.chat_view((select t from gjc), test.id('gj:dev')) is not null);
select test.ok('nobody else reads it, signed in or not', app.chat_view((select t from gjc)) is null and app.chat_view((select t from gjc), test.id('gj:two')) is null);
create temp table gjn as select pg_temp.say((select t from gjc), 'two') as two, pg_temp.say((select t from gjc), '') as nobody, pg_temp.say((select t from gjc), 'dev') as dev;
select test.ok('their lines start a chat of their own', (select two <> t and nobody <> t and nobody <> two and dev = t from gjn, gjc));
select test.eq('and the first chat has only the lines of its seller', (select count(*) from app.chat_message m join app.chat c on c.id = m.chat_id where c.token = (select t from gjc) and m.sender = 'visitor'), 2::bigint);
create temp table gja as select pg_temp.say(null, '', 'Is it open today?') as plain, pg_temp.say(null, '', 'Write to other@people.example') as typed;
create temp table gjb as select pg_temp.say((select plain from gja), 'two') as plain, pg_temp.say((select typed from gja), 'two') as typed;
select test.eq('a chat that names nobody goes on after the sign-in, as theirs', (select (b.plain = a.plain) || ' ' || (select contact_name || ' ' || email from app.chat where token = a.plain) || ' ' || (app.chat_view(a.plain) is null) from gja a, gjb b), 'true Two Example gj-two@people.example true');
select test.ok('a typed address never gets the name of another person', (select b.typed <> a.typed and app.chat_view(a.typed, test.id('gj:two')) is null and (select contact_name is null and seller_id is null from app.chat where token = a.typed) from gja a, gjb b));
create temp table gjd as select id from app.chat where token = (select t from gjc);
select app.seller_delete(test.id('gj:dev'));
select test.eq('a deleted account leaves no name, address or device', (select count(*) from app.chat where id = (select id from gjd) and (contact_name is not null or email is not null or seller_id is not null or status <> 'closed')) + (select count(*) from app.seller_device where seller_id = test.id('gj:dev')), 0::bigint);
select test.ok('and its key opens the chat for nobody', app.chat_view((select t from gjc)) is null);
