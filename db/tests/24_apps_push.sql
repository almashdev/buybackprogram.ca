-- R2A: phone alerts in the store app for sellers and staff.
select test.suite('apps and push');
insert into app.seller (email, name, phone) values ('pushseller@example.test', 'Pia Push', '+15550100911'), ('pushother@example.test', 'Omar Other', null);
select id as seller from app.seller where email = 'pushseller@example.test' \gset
select id as other from app.seller where email = 'pushother@example.test' \gset
select test.mk_staff('pushsales', 'sales') as sales \gset

select test.throws('a phone registers only for a signed-in person', $$select app.push_register('{"platform": "ios", "token": "tok-ios-aaaaaaaaaaaaaaaaaaaa"}')$$, 'Sign in');
select test.throws('only iPhone and Android register', format($$select app.push_register('{"seller_id": "%s", "platform": "web", "token": "tok-web-aaaaaaaaaaaaaaaaaaaa"}')$$, :'seller'), 'could not be set up');
select app.push_register(jsonb_build_object('seller_id', :'seller', 'platform', 'ios', 'token', 'tok-seller-ios-aaaaaaaaaaaa', 'device', 'iPhone'));
select app.push_register(jsonb_build_object('seller_id', :'other', 'platform', 'android', 'token', 'tok-other-and-aaaaaaaaaaaa', 'device', 'Android phone'));
select app.push_register(jsonb_build_object('staff_id', :'sales', 'platform', 'ios', 'token', 'tok-staff-ios-aaaaaaaaaaaaa'));
select app.push_state(jsonb_build_object('seller_id', :'seller', 'token', 'tok-seller-ios-aaaaaaaaaaaa')) as st \gset
select test.ok('the state names this phone, the seller topics and every topic on by default', (:'st'::jsonb ->> 'this_device')::boolean and :'st'::jsonb -> 'all' = '["offers", "sale", "payouts", "messages"]'::jsonb and :'st'::jsonb -> 'topics' = :'st'::jsonb -> 'all' and :'st'::jsonb ->> 'role' = 'customer');
select test.eq('staff have their own topics', app.push_state(jsonb_build_object('staff_id', :'sales')) -> 'all', '["leads", "sales", "visitors", "alerts"]'::jsonb);

-- every seller notice is a phone alert on its topic
select app.notify('final_offer_ready', 'pushseller@example.test', '{"device_name":"iPad Air","final_price":"$300","answer_by":"December 4","sale_id":"00000000-0000-4000-8000-000000000002"}', 'push-1');
select test.ok('a final offer queues an urgent alert on the offers topic that opens the sale', exists (select 1 from app.push_outbox o join app.push_device d on d.id = o.device_id where d.seller_id = :'seller' and o.topic = 'offers' and o.urgent
  and o.payload ->> 'url' = '/account/sales/00000000-0000-4000-8000-000000000002' and o.payload ->> 'title' = 'Your final offer needs an answer'));
select app.notify('payout_sent', 'pushseller@example.test', '{"device_name":"iPad Air","amount":"$300"}', 'push-2');
select test.ok('a payout goes on the payouts topic, not urgent', exists (select 1 from app.push_outbox o join app.push_device d on d.id = o.device_id where d.seller_id = :'seller' and o.topic = 'payouts' and not o.urgent));
select test.eq('another seller''s phone gets nothing', (select count(*) from app.push_outbox o join app.push_device d on d.id = o.device_id where d.seller_id = :'other'), 0::bigint);
select test.eq('topics are sorted from the notice code', array[app.push_topic_of('offer_reminder'), app.push_topic_of('device_received'), app.push_topic_of('seller_identity_needed'), app.push_topic_of('payout_failed'), app.push_topic_of('seller_staff_message')],
  array['offers', 'sale', 'sale', 'payouts', 'messages']);

-- topics: a person's choice is kept; an alert for a topic that is off is not queued
select test.throws('topics come from the list', format($$select app.push_set_topics('{"seller_id": "%s", "topics": ["offers", "lottery"]}')$$, :'seller'), 'from the list');
select app.push_set_topics(jsonb_build_object('seller_id', :'seller', 'topics', '["payouts"]'::jsonb));
select test.eq('a topic that is off queues nothing', app.push_notify(:'seller', null, 'messages', 'New message', 'x', '/account'), 0);
select test.eq('a topic that is on queues one', app.push_notify(:'seller', null, 'payouts', 'Paid', 'Write to pay@example.test or 416 555 0144', 'https://evil.example.test/x'), 1);
select test.eq('an address outside the site becomes the home page', (select payload ->> 'url' from app.push_outbox order by id desc limit 1), '/');
select test.ok('an alert never carries an email or a phone number', (select payload::text !~ '555 0144|@example' from app.push_outbox order by id desc limit 1));

-- staff alerts reach staff phones
insert into app.alert (staff_id, code, tier, title, body, url, grp) values (:'sales', 'lead_waiting', 'urgent', 'A new lead has no owner', 'Take it or assign it.', '/staff/sales', 'leads');
insert into app.alert (staff_id, code, tier, title, body, url, grp) values (:'sales', 'morning', 'digest', 'Your morning list', 'x', '/staff', 'leads');
select test.ok('an urgent staff alert is queued as urgent for the staff phone', exists (select 1 from app.push_outbox o join app.push_device d on d.id = o.device_id where d.staff_id = :'sales' and o.urgent and o.topic = 'alerts'));
select test.eq('a digest is not pushed', (select count(*) from app.push_outbox o join app.push_device d on d.id = o.device_id where d.staff_id = :'sales'), 1::bigint);

-- the sender: due rows carry the token; outcomes are applied; a removed app loses its device
select app.push_test(jsonb_build_object('seller_id', :'other'));
select app.push_due('{"limit": 50}') as due \gset
select test.ok('due alerts carry the phone token and the payload', jsonb_array_length(:'due'::jsonb -> 'rows') >= 4 and :'due'::jsonb #>> '{rows,0,token}' is not null and :'due'::jsonb #>> '{rows,0,payload,title}' is not null);
select test.eq('rows handed out are not handed out again at once', jsonb_array_length(app.push_due('{"limit": 50}') -> 'rows'), 0);
select app.push_result(jsonb_build_object('results', (select jsonb_agg(jsonb_build_object('id', r ->> 'id', 'outcome', case when r ->> 'token' like 'tok-other%' then 'gone' else 'sent' end)) from jsonb_array_elements(:'due'::jsonb -> 'rows') r)));
select test.ok('sent alerts are marked and the phone remembers', (select count(*) from app.push_outbox where status = 'sent') >= 2 and (select last_sent_at is not null from app.push_device where seller_id = :'seller'));
select test.eq('a phone whose app was removed is forgotten', (select count(*) from app.push_device where seller_id = :'other'), 0::bigint);
select test.eq('another person cannot remove a phone that is not theirs', (app.push_unregister(jsonb_build_object('seller_id', :'seller', 'token', 'tok-staff-ios-aaaaaaaaaaaaa')) ->> 'n')::integer, 0);
select test.eq('turning alerts off removes the phone', (app.push_unregister(jsonb_build_object('seller_id', :'seller', 'token', 'tok-seller-ios-aaaaaaaaaaaa')) ->> 'n')::integer, 1);
select test.ok('the server role cannot read phone tokens directly', not has_table_privilege('service_role', 'app.push_device', 'select'));

delete from app.push_device where staff_id = :'sales';
delete from app.seller_notice where seller_id in (:'seller', :'other');
delete from app.text_outbox where to_phone = '+15550100911';
