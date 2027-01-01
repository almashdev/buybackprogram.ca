-- 0162: reminders, answers to a request, a lead nobody took, email that came back, a cancelled sale, sell again, a text for a phone-only request.
select test.suite('emails and leads');
select test.mk_staff('el_ada', 'sales');
select test.mk_staff('el_ivy', 'intake');
create function pg_temp.set(p_key text, p_value text) returns void language sql as $$ update app.setting set value = p_value::jsonb where key = p_key $$;
create function pg_temp.sent(p_code text, p_tag text) returns bigint language sql as $$ select count(*) from app.notification_outbox where code = p_code and to_address = p_tag || '@people.example' $$;
create function pg_temp.sale(p_tag text, p_status text) returns uuid language plpgsql as $$
declare v uuid := test.id('el:' || p_tag);
begin
  insert into app.sale (id, code, title, status, contact, offer_cents, token, accepted_at)
  values (v, app.sale_code(), 'iPhone 13', p_status, jsonb_build_object('email', p_tag || '@people.example', 'name', 'Lee Example'), 10000, md5('el' || p_tag) || md5(p_tag || 'el'), case when p_status <> 'offered' then now() end);
  return v;
end $$;
create function pg_temp.lead(p_tag text, p_more text default 'new') returns uuid language plpgsql as $$
declare v uuid := test.id('el:' || p_tag);
begin
  insert into app.lead (id, kind, form, email, name, status, device) values (v, 'sell', 'estimator', p_tag || '@people.example', 'Lee Example', p_more, '{"model_name":"iPhone 13"}');
  return v;
end $$;
create function pg_temp.as_ada(p_call text, p_name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:el_ada'), 'aal2', p_call, p_name, p) $$;

-- 1. a booked drop-off, and a label nobody used
select pg_temp.sale('drop', 'dropoff_booked'), pg_temp.sale('later', 'dropoff_booked'), pg_temp.sale('past', 'dropoff_booked'), pg_temp.sale('gone', 'cancelled'), pg_temp.sale('bounced', 'dropoff_booked');
update app.sale set dropoff_at = now() + interval '20 hours' where id in (test.id('el:drop'), test.id('el:gone'), test.id('el:bounced'));
update app.sale set dropoff_at = now() + interval '3 days' where id = test.id('el:later');
update app.sale set dropoff_at = now() - interval '1 hour' where id = test.id('el:past');
insert into app.email_suppression (address, reason) values ('bounced@people.example', 'bounce');
select pg_temp.set('dropoff_reminder_hours', '0'), pg_temp.set('label_reminder_days', '0');
select app.sale_reminders();
select test.eq('0 hours: no reminder', pg_temp.sent('dropoff_reminder', 'drop'), 0::bigint);
select pg_temp.set('dropoff_reminder_hours', '24'), pg_temp.set('label_reminder_days', '3');
select app.sales_tick();
select test.eq('a day before a drop-off the seller is reminded', pg_temp.sent('dropoff_reminder', 'drop'), 1::bigint);
select app.sale_reminders();
select test.eq('once', pg_temp.sent('dropoff_reminder', 'drop'), 1::bigint);
select test.eq('not days before, not after the time, not for a cancelled sale', pg_temp.sent('dropoff_reminder', 'later') + pg_temp.sent('dropoff_reminder', 'past') + pg_temp.sent('dropoff_reminder', 'gone'), 0::bigint);
select test.eq('an address that sends mail back gets nothing', (select count(*) from app.notification_outbox where to_address = 'bounced@people.example' and status = 'queued'), 0::bigint);
select pg_temp.sale('label', 'label_sent'), pg_temp.sale('old', 'label_sent'), pg_temp.sale('here', 'received');
update app.sale set label_tracking = 'ELTEST123', label_sent_at = now() - interval '2 days' where id = test.id('el:label');
update app.sale set label_tracking = 'ELTEST124', label_sent_at = now() - interval '20 days' where id = test.id('el:old');
update app.sale set label_tracking = 'ELTEST125', label_sent_at = now() - interval '4 days' where id = test.id('el:here');
select app.sale_reminders();
select test.eq('two days after the label: nothing yet', pg_temp.sent('label_reminder', 'label'), 0::bigint);
select app.sale_reminders(now() + interval '36 hours'), app.sale_reminders(now() + interval '37 hours');
select test.eq('after three days: one reminder', pg_temp.sent('label_reminder', 'label'), 1::bigint);
select app.sale_reminders(now() + interval '5 days'), app.sale_reminders(now() + interval '9 days');
select test.eq('and one more, never a third', pg_temp.sent('label_reminder', 'label'), 2::bigint);
select test.eq('nothing for a label of weeks ago, or a device that is here', pg_temp.sent('label_reminder', 'old') + pg_temp.sent('label_reminder', 'here'), 0::bigint);

-- 2. an answer to a request
select pg_temp.lead('ask'), pg_temp.lead('no'), pg_temp.lead('half'), pg_temp.lead('closed', 'won');
update app.lead set source = 'unfinished_form' where id = test.id('el:half');
select pg_temp.as_ada('staff_do', 'lead_ask_details', jsonb_build_object('id', test.id('el:ask'), 'question', 'Which storage does it have?'));
select test.eq('a question goes by email', pg_temp.sent('request_needs_info', 'ask'), 1::bigint);
select test.eq('with the words', (select vars ->> 'question' from app.notification_outbox where code = 'request_needs_info' and to_address = 'ask@people.example'), 'Which storage does it have?');
select test.throws('the same question is not sent twice', format($q$select app.door(%L, 'aal2', 'staff_do', 'lead_ask_details', %L)$q$, test.id('staff:el_ada'), jsonb_build_object('id', test.id('el:ask'), 'question', 'Which storage does it have?')));
select test.eq('the lead stays open, with a first reply', (select status || (first_reply_at is not null)::text from app.lead where id = test.id('el:ask')), 'contactedtrue');
select pg_temp.as_ada('staff_do', 'lead_decline', jsonb_build_object('id', test.id('el:no'), 'why', 'We do not buy this model any more.'));
select test.eq('a refusal goes by email and closes the lead', pg_temp.sent('request_declined', 'no') || (select status from app.lead where id = test.id('el:no')), '1lost');
select test.throws('a closed lead is not answered again', format($q$select app.door(%L, 'aal2', 'staff_do', 'lead_decline', %L)$q$, test.id('staff:el_ada'), jsonb_build_object('id', test.id('el:no'), 'why', 'We do not buy it, sorry.')));
select test.throws('an unfinished form is no request', format($q$select app.door(%L, 'aal2', 'staff_do', 'lead_decline', %L)$q$, test.id('staff:el_ada'), jsonb_build_object('id', test.id('el:half'), 'why', 'We do not buy it, sorry.')));
select test.throws('Intake does not answer leads', format($q$select app.door(%L, 'aal2', 'staff_do', 'lead_decline', %L)$q$, test.id('staff:el_ivy'), jsonb_build_object('id', test.id('el:ask'), 'why', 'We do not buy it, sorry.')));

-- a lead with a phone number that nobody called, a message, and the page of a closed request
select pg_temp.lead('ring'), pg_temp.lead('hello');
update app.lead set phone = '+14165550144', token = repeat('e7', 32) where id = test.id('el:ring');
update app.lead set kind = 'contact' where id = test.id('el:hello');
insert into app.quote (id, model_id, storage, condition, unit_price_cents, price_set_on, valid_until) select test.id('el:quote'), id, '128GB', 'good', 10000, app.today_toronto(), now() + interval '5 days' from app.device_model where slug = 'iphone-13';
update app.lead set quote_id = test.id('el:quote') where id = test.id('el:ring');
select test.eq('an open request can take its quote', app.my_request(repeat('e7', 32)) ->> 'can_accept_now', 'true');
select pg_temp.as_ada('staff_do', 'lead_decline', jsonb_build_object('id', test.id('el:ring'), 'why', 'We do not buy this model any more.'));
select test.eq('a refusal needs no call, and is no first reply to a phone lead', (select status || ':' || coalesce(first_reply_at::text, 'none') from app.lead where id = test.id('el:ring')), 'lost:none');
select test.eq('the page of a closed request hides the button', app.my_request(repeat('e7', 32)) ->> 'can_accept_now', 'false');
select test.throws('and the quote is refused', format('select app.accept_now(%L)', repeat('e7', 32)), 'closed');
select test.throws('a message is no request to sell', format($q$select app.door(%L, 'aal2', 'staff_do', 'lead_decline', %L)$q$, test.id('staff:el_ada'), jsonb_build_object('id', test.id('el:hello'), 'why', 'We do not buy it, sorry.')), 'not a request to sell');
select test.throws('nor is it asked for a detail', format($q$select app.door(%L, 'aal2', 'staff_do', 'lead_ask_details', %L)$q$, test.id('staff:el_ada'), jsonb_build_object('id', test.id('el:hello'), 'question', 'Which storage?')), 'not a request to sell');

-- 3. whose contacts may stand in a message
create temp table el_phones as select key, value from app.setting where key in ('site_phone', 'site_whatsapp');
select pg_temp.set('site_phone', '"+14165550100"'), pg_temp.set('site_whatsapp', '""');
select test.eq('our own address and number pass', app.contact_out_error('Write to hello@buybackprogram.ca or call 416-555-0100', ''), null::text);
select test.eq('another address does not', app.contact_out_error('Ask bob@other.example', 'lee@people.example') like 'Take out bob@other.example%', true);
select test.eq('another number does not', app.contact_out_error('Call (416) 555-0111 please', '+14165550109') like 'Take out (416) 555-0111%', true);
select test.eq('a picture or file name is no address', app.contact_out_error('See logo@2x.png and box@3x.jpg', ''), null::text);
select test.eq('serial, IMEI, order and tracking numbers are no phone numbers', app.contact_out_error('IMEI 356938035643809, serial number: 416-555-0111, order # 416 555 0112, tracking 7023 2100 3941 4604, $1,250.00 on 2026-03-02, part 416-555-0111-22', ''), null::text);
select test.eq('a phone number after the word order still counts', app.contact_out_error('To finish your order call 416-555-0111', '') like 'Take out%', true);
select pg_temp.set('site_phone', '""');
select test.eq('no number of ours in Settings: no number is refused', app.contact_out_error('Call 416-555-0111', ''), null::text);
select pg_temp.set('site_phone', '"+14165550100"');
insert into app.seller (id, email, name, phone, payout_method, payout_detail) values (test.id('el:pat'), 'pat@people.example', 'Pat Example', '+14165550121', 'etransfer', 'pay-pat@people.example');
select pg_temp.sale('pat', 'accepted');
update app.sale set seller_id = test.id('el:pat'), contact = contact || '{"phone":"+14165550122"}' where id = test.id('el:pat');
insert into app.sale_message (sale_id, sender, body) values (test.id('el:pat'), 'seller', 'Call my work line 416 555 0123 or write to work@people.example');
select app.sale_message_send(jsonb_build_object('id', test.id('el:pat'), 'body', 'We pay to pay-pat@people.example, and call 416-555-0121, 416-555-0122 or 416-555-0123. We copy work@people.example.'));
select test.eq('what the seller gave may be said back: payout address, both numbers, and the ones they wrote', (select count(*) from app.sale_message where sale_id = test.id('el:pat') and sender = 'staff'), 1::bigint);
select test.throws('a message to a seller is checked', format('select app.sale_message_send(%L)', jsonb_build_object('id', test.id('el:pat'), 'body', 'Write to bob@other.example')), 'Take out');
update app.setting s set value = w.value from el_phones w where w.key = s.key;

-- 4. a lead nobody took. Noon of a day in Toronto.
select pg_temp.lead('wait'), pg_temp.lead('taken');
update app.lead set created_at = '2026-03-02 11:00-05', unassigned_alerted_at = '2026-03-02 11:30-05' where id in (test.id('el:wait'), test.id('el:taken'));
update app.lead set owner_id = test.id('staff:el_ada') where id = test.id('el:taken');
create function pg_temp.rung(p_tag text) returns bigint language sql as $$ select count(*) from app.alert where staff_id = test.id('staff:el_ada') and url = '/staff/leads/' || test.id('el:' || p_tag) $$;
select app.leads_waiting_again('2026-03-02 12:00-05');
select test.eq('half an hour later: not again yet', pg_temp.rung('wait'), 0::bigint);
select app.leads_waiting_again('2026-03-02 12:31-05'), app.leads_waiting_again('2026-03-02 12:35-05');
select test.eq('after an hour Sales hear of it again, once', pg_temp.rung('wait'), 1::bigint);
select app.leads_waiting_again('2026-03-02 13:40-05');
select test.eq('the next wait is two hours', pg_temp.rung('wait'), 1::bigint);
select app.leads_waiting_again('2026-03-02 14:35-05');
select test.eq('then again', pg_temp.rung('wait'), 2::bigint);
select app.leads_waiting_again('2026-03-02 23:00-05');
select test.eq('not in the night', pg_temp.rung('wait'), 2::bigint);
select app.leads_waiting_again('2026-03-03 09:00-05'), app.leads_waiting_again('2026-03-04 09:00-05'), app.leads_waiting_again('2026-03-06 09:00-05'), app.leads_waiting_again('2026-03-09 09:00-04');
select test.eq('five times at most', pg_temp.rung('wait'), 5::bigint);
select test.eq('a lead somebody took is quiet', pg_temp.rung('taken'), 0::bigint);

-- 5. email that came back
select pg_temp.sale('back', 'accepted');
select app.notify('offer_reminder', 'back@people.example', jsonb_build_object('sale_id', test.id('el:back'), 'offer_price', '$400.00', 'device_name', 'iPhone 13', 'offer_valid_until', 'January 20, 2027'), 'el:back');
update app.notification_outbox set status = 'sent' where to_address = 'back@people.example';
create function pg_temp.back_todos() returns bigint language sql as $$ select count(*) from app.todo where source = 'mail_undelivered:' || md5('back@people.example') $$;
select app.email_suppress('back@people.example', 'unsubscribe');
select test.eq('unsubscribed is no failure', pg_temp.back_todos(), 0::bigint);
select app.email_suppress('Back@people.example', 'bounce'), app.email_suppress('back@people.example', 'bounce');
select test.eq('a bounce is one To do for Sales', pg_temp.back_todos(), 1::bigint);
select test.eq('it opens the sale', (select url from app.todo where source = 'mail_undelivered:' || md5('back@people.example')), '/staff/sales/' || test.id('el:back'));
-- the topic of Amazon reports the mail of every sender of the account
create function pg_temp.event(p_to text, p_kind text, p_id text, p_from text) returns text language plpgsql as $$
declare v boolean := app.ses_event(p_to, p_kind, p_id, p_from);
begin return v::text || ':' || (select count(*) from app.email_suppression where address = p_to); end $$;
insert into app.notification_outbox (to_address, subject, html, body_text, category, code, status, message_id, sent_at, vars) select 'known@people.example', 'x', 'x', 'x', 'transactional', 'offer_reminder', 'sent', 'el-' || n, now() - make_interval(days => n), jsonb_build_object('n', n) from generate_series(1, 3) n;
select test.eq('a bounce of an address we never wrote to is ignored', pg_temp.event('elsewhere@people.example', 'bounce', 'other-1', 'hi@other.example'), 'false:0');
select test.eq('a complaint about another sender is ignored, also for an address we know', pg_temp.event('known@people.example', 'complaint', 'other-2', 'Shop <hi@other.example>'), 'false:0');
select test.eq('a look-alike domain is another sender', pg_temp.event('known@people.example', 'complaint', null, 'hi@notbuybackprogram.ca'), 'false:0');
select test.eq('a complaint about our message counts', pg_temp.event('known@people.example', 'complaint', 'el-2', null), 'true:1');
select test.eq('a complaint about our domain counts', pg_temp.event('ours@people.example', 'complaint', 'unknown', 'BuyBack Program <sales@mail.buybackprogram.ca>'), 'true:1');
select test.eq('the list has the email just before the report, not every one', (select string_agg(to_char((x ->> 'at')::timestamptz, 'YYYY'), ',') is not null and count(*) = 1 from jsonb_array_elements(pg_temp.as_ada('staff_read', 'emails_undelivered', '{}')) x where x ->> 'to' = 'k•••@people.example'), true);
insert into app.notification_outbox (to_address, subject, html, body_text, category, code, status, sent_at) values ('wrote@people.example', 'x', 'x', 'x', 'transactional', 'offer_reminder', 'sent', now() - interval '1 hour');
select test.eq('a bounce of an address we wrote to counts', pg_temp.event('wrote@people.example', 'bounce', 'any', null), 'true:1');
select app.email_suppress('stranger@people.example', 'bounce');
select test.eq('nothing open with the person: no To do', (select count(*) from app.todo where source = 'mail_undelivered:' || md5('stranger@people.example')), 0::bigint);
select test.eq('the list has it, with the address masked for Sales', (select x ->> 'to' from jsonb_array_elements(pg_temp.as_ada('staff_read', 'emails_undelivered', '{}')) x where x ->> 'url' = '/staff/sales/' || test.id('el:back') limit 1), 'b•••@people.example');

-- 6. a seller cancels
select pg_temp.sale('mind', 'label_sent'), pg_temp.sale('late', 'received'), pg_temp.sale('ours', 'accepted');
update app.sale set label_sent_at = now(), label_carrier = 'Canada Post', label_tracking = 'ELTEST126' where id = test.id('el:mind');
create function pg_temp.act(p_tag text, p jsonb) returns text language sql as $$ select format('select app.seller_act(%L, null, null, %L, %L)', (select token from app.sale where id = test.id('el:' || p_tag)), 'cancel', p) $$;
select test.throws('not without the tick that the device is still there', pg_temp.act('mind', '{}'));
select test.throws('not once the device is here', pg_temp.act('late', '{"have_it":true}'));
select app.seller_act((select token from app.sale where id = test.id('el:mind')), null, null, 'cancel', '{"have_it":true,"reason":"I keep it"}');
select test.eq('the sale is cancelled', (select status from app.sale where id = test.id('el:mind')), 'cancelled');
select test.eq('the seller gets the email of their own cancel', pg_temp.sent('sale_cancelled_by_seller', 'mind') || ':' || pg_temp.sent('offer_withdrawn', 'mind'), '1:0');
create function pg_temp.told(p_who text, p_tag text) returns bigint language sql as $$ select count(*) from app.alert where staff_id = test.id('staff:' || p_who) and url = '/staff/sales/' || test.id('el:' || p_tag) and title like 'Sale cancelled%' $$;
select test.eq('Sales and Intake are told', pg_temp.told('el_ada', 'mind') || ':' || pg_temp.told('el_ivy', 'mind'), '1:1');
select test.eq('a label that was made is to void', (select count(*) from app.notification_outbox where code = 'staff_sale_cancelled' and vars ->> 'sale_id' = test.id('el:mind')::text and vars ->> 'to_void' = 'prepaid label Canada Post ELTEST126') > 0, true);
select test.throws('a second press is refused', pg_temp.act('mind', '{"have_it":true}'));
select set_config('app.actor', '', false);
select pg_temp.as_ada('staff_do', 'offer_withdraw', jsonb_build_object('id', test.id('el:ours'), 'reason', 'We made a mistake'));
select test.eq('when we cancel, the seller gets our email', pg_temp.sent('offer_withdrawn', 'ours') || ':' || pg_temp.sent('sale_cancelled_by_seller', 'ours'), '1:0');
select test.eq('no label, nothing to void', (select count(*) from app.notification_outbox where code = 'staff_sale_cancelled' and vars ->> 'sale_id' = test.id('el:ours')::text and vars ->> 'to_void' <> ''), 0::bigint);

-- 7. sell again: marketing
select pg_temp.sale('yes', 'paid_out'), pg_temp.sale('mute', 'paid_out'), pg_temp.sale('again', 'paid_out'), pg_temp.sale('ages', 'paid_out');
update app.sale set paid_at = now() - interval '61 days' where id in (test.id('el:yes'), test.id('el:mute'), test.id('el:again'));
update app.sale set paid_at = now() - interval '300 days' where id = test.id('el:ages');
insert into app.contact_consent (email, brand_id, channel, status, basis) select e || '@people.example', 'buyback', 'email', 'granted', 'express' from unnest(array['yes', 'again', 'ages']) e;
select pg_temp.lead('again');
create temp table el_was as select key, value from app.setting where key in ('company_address', 'comeback_enabled', 'marketing_per_day');
select pg_temp.set('company_address', '""'), pg_temp.set('comeback_enabled', 'true'), pg_temp.set('marketing_per_day', '100000');
select test.eq('no mailing address: nothing', app.sell_again_ask(), 0);
select pg_temp.set('company_address', '"1 Test St, Toronto"'), pg_temp.set('comeback_enabled', 'false');
select test.eq('the switch is off: nothing', app.sell_again_ask(), 0);
select test.eq('and nobody is marked', (select count(*) from app.sale where id = test.id('el:yes') and sell_again_at is not null), 0::bigint);
select pg_temp.set('comeback_enabled', 'true');
select app.sell_again_ask(), app.sell_again_ask();
select test.eq('who agreed is asked once', pg_temp.sent('sell_again', 'yes'), 1::bigint);
select test.eq('it is marketing', (select category from app.notification_outbox where code = 'sell_again' and to_address = 'yes@people.example'), 'marketing');
select test.eq('not without consent, not when they came back, not for an old sale', pg_temp.sent('sell_again', 'mute') + pg_temp.sent('sell_again', 'again') + pg_temp.sent('sell_again', 'ages'), 0::bigint);
update app.setting s set value = w.value from el_was w where w.key = s.key;

-- 8. only a phone number
create function pg_temp.texts(p_phone text) returns bigint language sql as $$ select count(*) from app.text_outbox where to_phone = p_phone and code = 'contact_received' $$;
create function pg_temp.ring(p_phone text, p_email text default null) returns void language sql as $$ select app.lead_capture(jsonb_strip_nulls(jsonb_build_object('kind', 'contact', 'phone', p_phone, 'email', p_email, 'message', 'Call me'))) $$;
select pg_temp.set('texts_enabled', 'false');
select pg_temp.ring('+14165550131');
select test.eq('texts are off: no text', pg_temp.texts('+14165550131'), 0::bigint);
select pg_temp.set('texts_enabled', 'true'), pg_temp.set('notify_text_urgent', 'true');
select pg_temp.ring('+14165550131'), pg_temp.ring('+14165550131');
select test.eq('texts are on: one, also for a second request', pg_temp.texts('+14165550131'), 1::bigint);
select pg_temp.ring('+14165550132', 'mailed@people.example');
select test.eq('with an email address the email says it', pg_temp.texts('+14165550132'), 0::bigint);
insert into app.contact_consent (phone, brand_id, channel, status, basis) values ('+14165550133', 'buyback', 'text', 'withdrawn', 'express');
select pg_temp.ring('+14165550133');
select test.eq('STOP is kept', pg_temp.texts('+14165550133'), 0::bigint);

select pg_temp.ring('+442079460018');
select test.eq('a number outside Canada and the United States gets no text', pg_temp.texts('+442079460018'), 0::bigint);

-- 9. a partner's commission
insert into app.partner (id, name, slug, contact_email, commission_cents) values (test.id('el:partner'), 'Corner Shop', 'el-corner', 'corner@people.example', 1000);
select test.eq('a new partner gets no such email', pg_temp.sent('partner_commission_changed', 'corner'), 0::bigint);
update app.partner set commission_cents = 1000, name = 'Corner Store' where id = test.id('el:partner');
select test.eq('nor when something else changes', pg_temp.sent('partner_commission_changed', 'corner'), 0::bigint);
update app.partner set commission_cents = 1500 where id = test.id('el:partner');
select test.eq('a new commission is told', (select (vars ->> 'old_price') || ' ' || (vars ->> 'new_price') from app.notification_outbox where code = 'partner_commission_changed' and to_address = 'corner@people.example'), '$10 $15');
update app.partner set commission_cents = 1550 where id = test.id('el:partner');
select test.eq('cents are shown', (select count(*) from app.notification_outbox where code = 'partner_commission_changed' and vars ->> 'new_price' = '$15.50'), 1::bigint);

-- where a lead came from
update app.lead set source_channel = 'Google', search_terms = 'sell my phone' where id = test.id('el:wait');
select test.eq('the list of leads shows the source', (select (x ->> 'source_channel') || ', ' || (x ->> 'search_terms') from jsonb_array_elements(pg_temp.as_ada('staff_read', 'leads_list', '{"scope":"open"}') -> 'rows') x where x ->> 'id' = test.id('el:wait')::text), 'Google, sell my phone');

-- nothing of these made-up people is left to send (the browser checks run on this database after the suite)
update app.notification_outbox set status = 'suppressed' where status = 'queued' and to_address like '%@people.example';
update app.text_outbox set status = 'dropped' where to_phone like '+1416555013%' and status = 'queued';
