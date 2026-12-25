-- 0110 (REQ-115): who has a page, what it may show, whose lead it brings, take down, Pro by an Admin, and the settings.
select test.suite('staff pages');
create function pg_temp.door(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
select test.mk_staff('sky', 'sales'); select test.mk_staff('oli', 'sales'); select test.mk_staff('admin', 'admin'); select test.mk_staff('intake', 'intake'); select test.mk_staff('finance', 'finance');
create function pg_temp.save(p_who text, p jsonb) returns jsonb language sql as $$ select pg_temp.door(p_who, 'staff_do', 'page_save', '{"handle":"sky-sales","name":"Sky Sales"}'::jsonb || p) $$;
create function pg_temp.public() returns jsonb language sql as $$ select app.page_public('{"handle":"sky-sales"}') $$;

-- who has a page
select test.throws('Intake has no page', $$select pg_temp.door('intake', 'staff_read', 'my_page')$$, 'comes with the Sales role');
select test.throws('nor Finance', $$select pg_temp.door('finance', 'staff_do', 'page_save', '{"handle":"fin-page","name":"Fin"}')$$, 'comes with the Sales role');
select test.throws('Sales cannot read the Admin list', $$select pg_temp.door('sky', 'admin_read', 'staff_pages')$$, 'administrators');
select test.ok('Sales starts on Free with no page, and nothing is on sale', (select v #>> '{mine,page}' is null and v #>> '{plan,current}' = 'free' and v #>> '{plan,on}' = 'false' and v #>> '{mine,item_limit}' = '10' from pg_temp.door('sky', 'staff_read', 'my_page') v));
select test.lives('an Admin may have a page too', $$select pg_temp.door('admin', 'staff_do', 'page_save', '{"handle":"ada-admin","name":"Ada Admin"}')$$);
select test.throws('no page yet: nothing to publish', $$select pg_temp.door('oli', 'staff_do', 'page_publish', '{"live":true}')$$, 'Save your page first');

-- what it may say
select test.throws('a reserved address', $$select pg_temp.save('sky', '{"handle":"buybackprogram"}')$$, 'address is taken');
select test.throws('a reserved address of the kit', $$select pg_temp.save('sky', '{"handle":"admin"}')$$, 'address is taken');
select test.throws('an address in another shape', $$select pg_temp.save('sky', '{"handle":"-sky--"}')$$, '3 to 30 small letters');
select test.throws('a blocked word', $$select pg_temp.save('sky', '{"bio":"I speak for Al-mash"}')$$, 'cannot be used here');
select test.throws('no markup', $$select pg_temp.save('sky', '{"bio":"<b>hi</b>"}')$$, 'plain text');
select test.throws('no name', $$select pg_temp.save('sky', '{"name":" "}')$$, 'Write the name');
select test.throws('a device we do not buy', $$select pg_temp.save('sky', '{"items":["model:toaster-9"]}')$$, 'your own list');
select test.throws('and anything else', $$select pg_temp.save('sky', '{"items":["https://example.test"]}')$$, 'your own list');
create temp table ms as select array_agg('model:' || slug order by slug) a from (select slug from app.device_model where active order by slug limit 11) x;
select test.throws('eleven devices on Free', $$select pg_temp.save('sky', jsonb_build_object('items', (select a from ms)))$$, 'shows 10');
select pg_temp.save('sky', jsonb_build_object('kind', 'owner', 'items', (select a[1:10] from ms)));
select test.eq('ten are saved, and the kind is never taken from the form', (select cardinality(items) || ' ' || kind from app.personal_page where handle = 'sky-sales'), '10 staff');
select test.throws('another person cannot take the address', $$select pg_temp.save('oli', '{}')$$, 'address is taken');
select test.throws('a photo in another folder', $$select pg_temp.save('sky', '{"photo_key":"devices/x.jpg"}')$$, 'Upload the photo again');
select pg_temp.save('sky', jsonb_build_object('items', jsonb_build_array('type:iphone', 'model:iphone-13'), 'photo_key', 'pages/' || test.id('staff:sky') || '/one.jpg'));
select test.eq('a new photo names the one it replaced', pg_temp.save('sky', jsonb_build_object('items', jsonb_build_array('type:iphone', 'model:iphone-13'), 'photo_key', 'pages/' || test.id('staff:sky') || '/two.jpg')) ->> 'replaced', 'pages/' || test.id('staff:sky') || '/one.jpg');

-- draft, then live
select test.ok('a draft is not public, not listed, and counts for nobody', pg_temp.public() is null and not app.page_live_paths() @> '[{"handle":"sky-sales"}]' and app.page_ref('sky-sales') is null);
select test.throws('and takes no message', $$select app.page_lead('{"handle":"sky-sales","name":"Ann","email":"ann.page@example.test","rate_key":"k109"}')$$, 'not taking messages');
select pg_temp.door('sky', 'staff_do', 'page_publish', '{"live":true}');
select test.ok('live: public with the badge of Free, and listed', pg_temp.public() ->> 'badge' = 'true' and app.page_live_paths() @> '[{"handle":"sky-sales","domain":null}]');
select test.throws('a live page keeps its address', $$select pg_temp.save('sky', '{"handle":"sky-north"}')$$, 'Unpublish the page');

-- whose lead
select test.throws('a message needs a way to answer', $$select app.page_lead('{"handle":"sky-sales","name":"Ann","rate_key":"k109"}')$$, 'email address or a phone');
create temp table pl as select (app.page_lead('{"handle":"sky-sales","name":"Ann Asker","email":"ann.page@example.test","message":"What do you pay for two iPads?","rate_key":"k109"}') ->> 'lead_id')::uuid id;
select test.ok('the lead is theirs, claimed now, and says where it came from', (select owner_id = test.id('staff:sky') and claimed_at is not null and status = 'new' and source = 'page:sky-sales' and path = '/p/sky-sales' from app.lead where id = (select id from pl)));
select test.ok('its timeline says so', exists (select 1 from app.lead_note where lead_id = (select id from pl) and body like 'Came through the page /p/sky-sales%'));
select test.eq('told: that person and the Admins, not the rest of Sales', (select array_agg(distinct s.id order by s.id) from app.alert a join app.staff s on s.id = a.staff_id where a.url = '/staff/leads/' || (select id from pl) and s.id in (test.id('staff:sky'), test.id('staff:oli'), test.id('staff:admin'))),
  (select array_agg(x order by x) from unnest(array[test.id('staff:sky'), test.id('staff:admin')]) x));
select test.ok('and by email', exists (select 1 from app.notification_outbox where code = 'staff_contact_new' and vars ->> 'lead_id' = (select id::text from pl) and to_address = (select email from app.staff where id = test.id('staff:sky')))
  and not exists (select 1 from app.notification_outbox where vars ->> 'lead_id' = (select id::text from pl) and to_address = (select email from app.staff where id = test.id('staff:oli'))));
select test.ok('another salesperson does not see it', pg_temp.door('oli', 'staff_read', 'lead_get', jsonb_build_object('id', (select id from pl))) is null);
select app.page_lead('{"handle":"sky-sales","name":"Ann Asker","email":"ann.page@example.test","message":"What do you pay for two iPads?","rate_key":"k109"}');
select test.eq('the same words twice are one lead', (select count(*) from app.lead where email = 'ann.page@example.test'), 1::bigint);
select app.page_lead(jsonb_build_object('handle', 'sky-sales', 'name', 'Bo', 'phone', '416 555 010' || i, 'rate_key', 'k109')) from generate_series(1, 3) i;
select test.throws('five messages an hour from one address', $$select app.page_lead('{"handle":"sky-sales","name":"Bo","phone":"416 555 0110","rate_key":"k109"}')$$, 'a lot of messages');
create temp table sl as select (app.lead_capture('{"kind":"sell","name":"Cy","email":"cy.page@example.test","device":{"model_name":"iPhone 13"},"page":"sky-sales"}') ->> 'id')::uuid id;
select test.eq('a sell request after a visit is theirs too', (select owner_id from app.lead where id = (select id from sl)), test.id('staff:sky'));
select app.lead_capture('{"kind":"contact","email":"di.page@example.test","page":"nobody-here"}');
select test.ok('a form with no visit, or a page nobody has, goes to all of Sales', exists (select 1 from app.alert a join app.lead l on a.url = '/staff/leads/' || l.id where l.email = 'di.page@example.test' and l.owner_id is null and a.staff_id = test.id('staff:oli')));
update app.lead set claimed_at = now() - interval '2 days' where id = (select id from sl);
select app.leads_tick();
select test.ok('a page lead nobody answers goes back to the pool as every claim does', (select owner_id is null from app.lead where id = (select id from sl)));

-- suspended or moved: gone at once, and back with the person
update app.staff set suspended_at = now() where id = test.id('staff:sky');
select test.ok('suspended for no use: hidden at once', pg_temp.public() is null and app.page_ref('sky-sales') is null);
update app.staff set suspended_at = null, active = false where id = test.id('staff:sky');
select test.ok('suspended in the hub: hidden at once', pg_temp.public() is null);
update app.staff set active = true, role = 'intake' where id = test.id('staff:sky');
select test.ok('no longer in Sales: hidden', pg_temp.public() is null);
update app.staff set role = 'sales' where id = test.id('staff:sky');
select test.ok('back in Sales: back', pg_temp.public() is not null);

-- take down
select test.throws('Sales cannot take a page down', format($$select pg_temp.door('oli', 'admin_do', 'page_takedown', '{"id":"%s","reason":"no no"}')$$, test.id('staff:sky')), 'administrators');
select test.throws('a reason is needed', format($$select pg_temp.door('admin', 'admin_do', 'page_takedown', '{"id":"%s"}')$$, test.id('staff:sky')), 'Write the reason');
select test.throws('a person without a page', format($$select pg_temp.door('admin', 'admin_do', 'page_takedown', '{"id":"%s","reason":"The photo"}')$$, test.id('staff:oli')), 'was not found');
select pg_temp.door('admin', 'admin_do', 'page_takedown', jsonb_build_object('id', test.id('staff:sky'), 'reason', 'The headline is not true'));
select test.ok('taken down: gone, told by email and alert', pg_temp.public() is null and exists (select 1 from app.notification_outbox where code = 'staff_page_taken_down' and vars ->> 'reason' = 'The headline is not true')
  and exists (select 1 from app.alert where staff_id = test.id('staff:sky') and code = 'staff_page_taken_down'));
select test.throws('its owner cannot publish it', $$select pg_temp.door('sky', 'staff_do', 'page_publish', '{"live":true}')$$, 'taken down: The headline');
select pg_temp.door('admin', 'admin_do', 'page_takedown', jsonb_build_object('id', test.id('staff:sky'), 'on', false)); select pg_temp.door('sky', 'staff_do', 'page_publish', '{"live":true}');
select test.ok('put back, it can be published again', pg_temp.public() is not null);

-- Pro: included by an Admin, never sold
select test.throws('an own domain comes with Pro', $$select pg_temp.door('sky', 'staff_do', 'page_domain', '{"domain":"www.sky-sales.example"}')$$, 'paid plan');
select test.throws('Sales cannot include Pro', format($$select pg_temp.door('sky', 'admin_do', 'plan_grant', '{"id":"%s"}')$$, test.id('staff:sky')), 'administrators');
select test.throws('not for Intake', format($$select pg_temp.door('admin', 'admin_do', 'plan_grant', '{"id":"%s"}')$$, test.id('staff:intake')), 'people in Sales');
select test.throws('not until yesterday', format($$select pg_temp.door('admin', 'admin_do', 'plan_grant', '{"id":"%s","until":"2020-01-01"}')$$, test.id('staff:sky')), 'end date from today');
select test.throws('a day is a day', format($$select pg_temp.door('admin', 'admin_do', 'plan_grant', '{"id":"%s","until":"soon"}')$$, test.id('staff:sky')), 'like 2027-01-31');
select pg_temp.door('admin', 'admin_do', 'plan_grant', jsonb_build_object('id', test.id('staff:sky'), 'note', 'Top of the month'));
select test.ok('Pro: no badge, no limit, an email', pg_temp.public() ->> 'badge' = 'false' and pg_temp.door('sky', 'staff_read', 'my_page') #>> '{mine,item_limit}' is null
  and exists (select 1 from app.notification_outbox where code = 'staff_plan_granted' and to_address = (select email from app.staff where id = test.id('staff:sky')) and vars ->> 'has_until' = 'false'));
select test.lives('eleven devices are fine now', $$select pg_temp.save('sky', jsonb_build_object('items', (select a from ms)))$$);
select test.throws('never our own address', $$select pg_temp.door('sky', 'staff_do', 'page_domain', '{"domain":"https://sky.buybackprogram.ca/x"}')$$, 'belongs to BuyBack');
select test.throws('nor a look-alike', $$select pg_temp.door('sky', 'staff_do', 'page_domain', '{"domain":"buyback-program-deals.example"}')$$, 'belongs to BuyBack');
select test.throws('nor a word that is no domain', $$select pg_temp.door('sky', 'staff_do', 'page_domain', '{"domain":"my page"}')$$, 'like www.example.com');
select pg_temp.door('sky', 'staff_do', 'page_domain', '{"domain":"www.sky-sales.example"}');
select test.ok('an unproven domain is not served', not app.page_host_allowed('www.sky-sales.example') and app.page_route('www.sky-sales.example') ->> 'handle' is null);
select app.page_domain_result(jsonb_build_object('id', x ->> 'id', 'domain', x ->> 'domain', 'found', true)) from jsonb_array_elements(app.page_domains_due()) x where x ->> 'domain' = 'www.sky-sales.example';
select test.ok('proven: it shows the page', app.page_host_allowed('WWW.sky-sales.example') and app.page_route('www.sky-sales.example') ->> 'handle' = 'sky-sales' and app.page_live_paths() @> '[{"handle":"sky-sales","domain":"www.sky-sales.example"}]');
select test.ok('a visit counts for 30 days and only for a live page', app.page_route(null, 'sky-sales') ->> 'via' = 'sky-sales' and app.page_route(null, 'nobody-here') ->> 'via' is null and app.page_route() ->> 'ref_days' = '30');
select pg_temp.door('admin', 'admin_do', 'plan_grant_end', jsonb_build_object('id', test.id('staff:sky')));
select test.ok('Pro ended: the domain stops, the badge is back, ten devices show, the page stays', not app.page_host_allowed('www.sky-sales.example') and pg_temp.public() ->> 'badge' = 'true' and jsonb_array_length(pg_temp.public() -> 'items') = 10
  and exists (select 1 from app.notification_outbox where code = 'staff_plan_ended'));
select test.throws('nothing to end twice', format($$select pg_temp.door('admin', 'admin_do', 'plan_grant_end', '{"id":"%s"}')$$, test.id('staff:sky')), 'No included plan');
select pg_temp.door('admin', 'admin_do', 'plan_grant', jsonb_build_object('id', test.id('staff:sky'), 'until', app.today_toronto()));
update app.plan_subscription set period_end = now() - interval '1 minute' where subject = test.id('staff:sky') and status = 'active';
select test.eq('after its last day the tick ends it', app.plan_sweep() ->> 'ended', '1');

-- an address stays with its person
select pg_temp.door('sky', 'staff_do', 'page_publish', '{"live":false}'); select pg_temp.save('sky', '{"handle":"sky-north"}');
select test.throws('nobody gets an address a page once had', $$select pg_temp.save('oli', '{"name":"Oli"}')$$, 'address is taken');
select pg_temp.save('sky', '{}'); select pg_temp.door('sky', 'staff_do', 'page_publish', '{"live":true}');

-- the settings
create function pg_temp.set(p jsonb) returns jsonb language sql as $$ select pg_temp.door('admin', 'admin_do', 'page_settings', '{"on":true,"items":"10","ref_days":"30","reserved":"buyback, almash","blocked_words":"almash"}'::jsonb || p) $$;
select test.throws('Sales cannot change them', $$select pg_temp.door('sky', 'admin_do', 'page_settings', '{}')$$, 'administrators');
select test.throws('no devices is not a number of devices', $$select pg_temp.set('{"items":"0"}')$$, '1 to 200');
select test.throws('days are a number', $$select pg_temp.set('{"ref_days":"x"}')$$, '1 to 365');
select test.ok('they are saved', (select v #>> '{plans,0,limits,items}' = '6' and v #>> '{page,ref_days}' = '45' from pg_temp.set('{"items":"6","ref_days":"45"}') v));
select pg_temp.set('{"on":false}');
select test.ok('pages off: every page is hidden', pg_temp.public() is null);
select pg_temp.set('{}');
select test.throws('Pro can never be put on sale here', $$select app.plan_settings_set(test.id('staff:admin'), app.plan_config() || '{"on":true}')$$, 'no card payments');
select test.eq('only features that are enforced are named', (select string_agg(distinct f, ',' order by f) from jsonb_array_elements(app.plan_config() -> 'plans') x, jsonb_array_elements_text(x -> 'features') f), 'no_badge,own_domain');
