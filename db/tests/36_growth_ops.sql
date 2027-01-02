-- Release 4, parts 4 and 5: call me now, touch-ups, videos, events, marketing photos, drive imports, ads, directories and
-- feeds; photo readings, guide rewrites and screenshots, the CRM sync, French openings and the finance model.
select test.suite('growth media and ops depth');
select test.mk_staff('go_admin', 'admin'); select test.mk_staff('go_sales', 'sales'); select test.mk_staff('go_intake', 'intake'); select test.mk_staff('go_fin', 'finance');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;

-- call me now
select app.site_call_start('{"phone":"+15550100177","ip_key":"go-test","path":"/worth/iphone-13"}');
select test.ok('a call me now request makes a call-now lead and rings Sales', exists (select 1 from app.lead l join app.site_call c on c.lead_id = l.id where l.phone = '+15550100177' and l.form = 'call_now')
  and exists (select 1 from app.alert where code = 'staff_site_call' and staff_id = test.id('staff:go_sales')));
select test.throws('a bad number is refused', $$select app.site_call_start('{"phone":"12","ip_key":"go-test"}')$$, 'area code');
update app.site_call set created_at = now() - interval '10 minutes' where phone = '+15550100177';
select app.site_calls_tick();
select test.ok('a request nobody took becomes a call-back To do', (select status = 'missed' from app.site_call where phone = '+15550100177') and exists (select 1 from app.todo where source like 'sitecall:%'));
select pg_temp.d('go_sales', 'staff_do', 'site_call_take', jsonb_build_object('lead_id', (select lead_id from app.site_call where phone = '+15550100177')));
select test.ok('pressing Call takes it and claims the lead', (select c.status = 'taken' and l.owner_id = test.id('staff:go_sales') from app.site_call c join app.lead l on l.id = c.lead_id where c.phone = '+15550100177'));
select test.throws('Intake cannot take a call request', $$select pg_temp.d('go_intake', 'staff_do', 'site_call_take', '{"lead_id":"00000000-0000-0000-0000-000000000000"}')$$, 'Sales');

-- touch-ups from originals only
insert into app.sale (id, code, title, offer_cents, status) values (test.id('go-sale'), 'BB-GO0001', 'One phone', 20000, 'received');
insert into app.document (id, kind, sale_id, storage_key, content_type, bytes, sha256) values (test.id('go-photo'), 'intake_photo', test.id('go-sale'), 'intake/go-test.jpg', 'image/jpeg', 10, 'x'),
  (test.id('go-label'), 'label', test.id('go-sale'), 'labels/go-test.pdf', 'application/pdf', 10, 'y');
select pg_temp.d('go_intake', 'staff_do', 'photo_edit_request', jsonb_build_object('doc_id', test.id('go-photo'), 'kind', 'clean'));
select test.throws('a touch-up is made only from a device photo', format($$select pg_temp.d('go_intake', 'staff_do', 'photo_edit_request', '{"doc_id":"%s"}')$$, test.id('go-label')), 'intake or seller photo');
select test.throws('Sales cannot ask for touch-ups', format($$select pg_temp.d('go_sales', 'staff_do', 'photo_edit_request', '{"doc_id":"%s"}')$$, test.id('go-photo')), 'Intake');
select app.photo_edit_result(jsonb_build_object('id', (select id from app.photo_edit where doc_id = test.id('go-photo')), 'ok', true, 'key', 'edits/' || gen_random_uuid() || '.jpg', 'content_type', 'image/jpeg'));
select pg_temp.d('go_intake', 'staff_do', 'photo_edit_decide', jsonb_build_object('id', (select id from app.photo_edit where doc_id = test.id('go-photo')), 'approve', 'true'));
select test.ok('a finished touch-up is approved by a person; the original stays', (select status = 'approved' from app.photo_edit where doc_id = test.id('go-photo')) and exists (select 1 from app.document where id = test.id('go-photo')));

-- photo readings
select test.ok('a new device photo is queued for reading', exists (select 1 from app.vision_read where doc_id = test.id('go-photo') and kind = 'device'));
select app.vision_result(jsonb_build_object('doc_id', test.id('go-photo'), 'ok', true, 'fields', jsonb_build_object('imei', '356789012345678', 'secret', 'dropped')));
select test.ok('only the known fields are kept', (select fields = '{"imei": "356789012345678"}'::jsonb from app.vision_read where doc_id = test.id('go-photo')));
select test.ok('Intake sees the reading on the sale', jsonb_array_length(pg_temp.d('go_intake', 'staff_read', 'vision_for_sale', jsonb_build_object('sale_id', test.id('go-sale')))) = 1);
update app.document set purged_at = now() where id = test.id('go-photo');
select test.ok('a purged photo has its reading cleared', (select status = 'cleared' and fields = '{}' from app.vision_read where doc_id = test.id('go-photo')));

-- short videos and slots
select pg_temp.d('go_admin', 'admin_do', 'video_draft', '{"model":"iphone-13","seconds":"20"}');
select test.ok('a video script uses only table prices', (select script -> 1 ->> 'text' like 'Up to $%' from app.social_video order by created_at desc limit 1));
select test.throws('an unrendered video cannot be scheduled', format($$select pg_temp.d('go_admin', 'admin_do', 'video_schedule', '{"id":"%s"}')$$, (select id from app.social_video order by created_at desc limit 1)), 'rendered');
select app.video_result(jsonb_build_object('id', (select id from app.social_video order by created_at desc limit 1), 'ok', true, 'url', 'https://video.example.test/v.mp4'));
select pg_temp.d('go_admin', 'admin_do', 'video_schedule', jsonb_build_object('id', (select id from app.social_video order by created_at desc limit 1)));
select test.ok('a rendered video takes the next available slot as a social post', (select v.status = 'scheduled' and p.video_url is not null and p.publish_at > now() from app.social_video v join app.social_post p on p.id = v.post_id order by v.created_at desc limit 1));
select test.throws('Sales cannot make videos', $$select pg_temp.d('go_sales', 'admin_do', 'video_draft', '{"model":"iphone-13"}')$$, '');

-- events
select pg_temp.d('go_admin', 'admin_do', 'event_save', jsonb_build_object('slug', 'go-test-day', 'title', 'Trade-in day test', 'summary', 'Bring your old phones and get paid after a quick check.', 'starts_at', to_char(now() + interval '3 days', 'YYYY-MM-DD"T"10:00'),
  'ends_at', to_char(now() + interval '3 days', 'YYYY-MM-DD"T"16:00'), 'place_name', 'Community hall', 'address', '1 Example Street', 'town', 'Toronto'));
select test.ok('a draft event is not public', app.event_public('go-test-day') is null);
select pg_temp.d('go_admin', 'admin_do', 'event_status', jsonb_build_object('id', (select id from app.marketing_event where slug = 'go-test-day'), 'status', 'published'));
select test.ok('a published event is public and listed', app.event_public('go-test-day') ->> 'town' = 'Toronto' and app.events_public()::text like '%go-test-day%');
select test.throws('an event that ends before it starts is refused', $$select pg_temp.d('go_admin', 'admin_do', 'event_save', '{"slug":"bad-event","title":"Bad event","summary":"A summary long enough.","starts_at":"2026-12-05T16:00","ends_at":"2026-12-05T10:00","place_name":"Hall","address":"1 Example St","town":"Toronto"}')$$, 'starts');

-- marketing photos and drive imports
select pg_temp.d('go_admin', 'admin_do', 'marketing_photo_queue', '{"model":"iphone-13","scene":"desk"}');
select test.throws('one photo per model and scene', $$select pg_temp.d('go_admin', 'admin_do', 'marketing_photo_queue', '{"model":"iphone-13","scene":"desk"}')$$, 'already');
select test.ok('a photo waiting for approval is not public', app.marketing_photo_public((select id from app.marketing_photo where scene = 'desk' limit 1)) is null);
select test.throws('a drive link that is not a folder is refused', $$select pg_temp.d('go_admin', 'admin_do', 'drive_import_start', '{"folder":"http://"}')$$, 'shared Google Drive');
select pg_temp.d('go_admin', 'admin_do', 'drive_import_start', '{"folder":"https://drive.google.com/drive/folders/1GoTestFolder123"}');
select test.ok('only the folder id is kept from the link', exists (select 1 from app.drive_import where folder_id = '1GoTestFolder123'));
select app.drive_import_result(jsonb_build_object('id', (select id from app.drive_import where folder_id = '1GoTestFolder123'), 'ok', true, 'files', '[{"id":"GoFileAbc12345","name":"a.jpg"},{"id":"../bad","name":"b"}]'::jsonb));
select test.ok('each listed photo with a good id becomes a library photo to fetch', (select added = 1 from app.drive_import where folder_id = '1GoTestFolder123'));

-- ads
select pg_temp.d('go_admin', 'admin_do', 'ad_save', '{"channel":"google","kind":"model","model":"iphone-13","headline":"Sell your iPhone 13","body":"Instant quote and a free label.","daily_cents":"1000"}');
update app.ad_campaign set status = 'active' where headline = 'Sell your iPhone 13';
insert into app.ad_day (campaign_id, day, spend_cents) select id, app.today_toronto() - 1, 6000 from app.ad_campaign where headline = 'Sell your iPhone 13';
select app.ads_tick();
select test.ok('a campaign costing more per lead than the setting is paused', (select status = 'paused' and paused_reason like 'Cost per lead%' from app.ad_campaign where headline = 'Sell your iPhone 13'));
select test.throws('a campaign for one model needs the model', $$select pg_temp.d('go_admin', 'admin_do', 'ad_save', '{"channel":"google","kind":"model","headline":"Sell it","body":"Instant quote and a free label.","daily_cents":"1000"}')$$, 'model');

-- directories and feeds
select pg_temp.d('go_admin', 'admin_do', 'directory_set', '{"slug":"yelp","status":"live","listing_url":"https://www.yelp.ca/biz/example"}');
select test.ok('a directory is marked live with its link', (select status = 'live' from app.directory where slug = 'yelp'));
select pg_temp.d('go_admin', 'admin_do', 'channel_add', '{"name":"Go partner","format":"csv"}');
select test.ok('a feed by its token lists models with prices', jsonb_array_length(app.channel_feed((select token from app.listing_channel where name = 'Go partner')) -> 'rows') > 0);
select test.ok('and counts the pull', (select pulls = 1 from app.listing_channel where name = 'Go partner'));
select pg_temp.d('go_admin', 'admin_do', 'channel_off', jsonb_build_object('id', (select id from app.listing_channel where name = 'Go partner')));
select test.ok('a feed that is off answers nothing', app.channel_feed((select token from app.listing_channel where name = 'Go partner')) is null);

-- guide rewrites and screenshots
select pg_temp.d('go_admin', 'admin_do', 'guide_rewrite_queue', jsonb_build_object('section_id', (select id from app.guide_section where portal = 'staff' and slug = 'money')));
select app.guide_rewrite_written(jsonb_build_object('id', (select id from app.guide_rewrite where status = 'queued' order by created_at desc limit 1), 'draft_md', 'Plainer text.', 'source', 'ai'));
select pg_temp.d('go_admin', 'admin_do', 'guide_rewrite_decide', jsonb_build_object('id', (select id from app.guide_rewrite where status = 'written' order by created_at desc limit 1), 'approve', 'true', 'html', '<p>Plainer text.</p>'));
select test.ok('an approved rewrite goes live', (select body_md = 'Plainer text.' from app.guide_section where portal = 'staff' and slug = 'money'));
select app.guide_shots_sync();
select test.ok('each page a guide shows has a screenshot record', (select count(*) > 10 from app.guide_shot));
select app.guide_shot_result(jsonb_build_object('portal', 'staff', 'section', 'money', 'path', '/staff/money', 'ok', false, 'error', 'timeout'));
select test.ok('a failed shot retries in an hour', (select status = 'failed' and next_try_at > now() + interval '50 minutes' from app.guide_shot where page_path = '/staff/money' and section_slug = 'money'));
select app.guide_shot_result(jsonb_build_object('portal', 'staff', 'section', 'money', 'path', '/staff/money', 'ok', false)) from generate_series(1, 3);
select test.ok('after the fourth failure it is given up with a To do', (select status = 'given_up' from app.guide_shot where page_path = '/staff/money' and section_slug = 'money') and exists (select 1 from app.todo where source like 'guideshot:staff:money:%'));
select pg_temp.d('go_admin', 'admin_do', 'guide_shots_retry');
select test.ok('clearing the queue starts it again', (select status = 'due' and attempts = 0 from app.guide_shot where page_path = '/staff/money' and section_slug = 'money'));

-- CRM sync
select test.ok('a lead is offered to the CRM without its message text', (select bool_and(not (x -> 'body' ? 'message')) and count(*) > 0 from jsonb_array_elements(app.crm_take(50)) x));
select app.crm_result(jsonb_build_object('lead_id', (select id from app.lead where phone = '+15550100177'), 'ok', true, 'external_id', 'crm-1', 'hash', md5(app.crm_payload((select l from app.lead l where phone = '+15550100177'))::text)));
select test.ok('a synced lead is not sent again until it changes', not app.crm_take(200)::text like '%' || (select id from app.lead where phone = '+15550100177')::text || '%');

-- French openings
update app.device_model set intro = 'We pay a fair price for a used iPhone 13 today, from the price table.' where slug = 'iphone-13';
select app.fr_intro_written(jsonb_build_object('model_id', (select id from app.device_model where slug = 'iphone-13'), 'body', 'Nous payons un juste prix pour un iPhone 13 usagé, selon notre grille de prix.'));
select test.ok('a French opening is not shown before approval', app.fr_intro('iphone-13') is null);
select pg_temp.d('go_admin', 'admin_do', 'fr_intro_decide', jsonb_build_object('model_id', (select id from app.device_model where slug = 'iphone-13'), 'approve', 'true'));
select test.ok('an approved French opening is shown', app.fr_intro('iphone-13') like 'Nous payons%');

-- finance model
select test.ok('the forecast has 24 months', jsonb_array_length(pg_temp.d('go_fin', 'staff_read', 'finance_model') -> 'forecast') = 24);
select test.throws('Finance cannot change an assumption', $$select pg_temp.d('go_fin', 'admin_do', 'finance_assumption_set', '{"key":"growth_pct","value":"5"}')$$, '');
select test.throws('a percent over 100 is refused', $$select pg_temp.d('go_admin', 'admin_do', 'finance_assumption_set', '{"key":"growth_pct","value":"500"}')$$, 'percent');
select test.throws('Sales cannot read the model', $$select pg_temp.d('go_sales', 'staff_read', 'finance_model')$$, 'Finance');
select app.finance_actuals_job();
select test.ok('the monthly job takes last month''s actuals', exists (select 1 from app.finance_actual where month = (date_trunc('month', now() at time zone 'America/Toronto') - interval '1 month')::date)
  or extract(day from now() at time zone 'America/Toronto') < 2);
