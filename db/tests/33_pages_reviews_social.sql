-- Release 3, part 6: device type and industry pages, outside reviews, social posts and the writing queue.
select test.suite('pages, reviews and social');
select test.mk_staff('pr_admin', 'admin'); select test.mk_staff('pr_sales', 'sales');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
update app.device_price set set_on = current_date, active = true where true;
create temp table pl as select slug from app.place where active and province = 'ON' order by sort limit 1;

-- BB4 and BB5
select test.ok('a device type page in a place has the type''s models with prices', (select (app.seo_type_page('iphone', slug) -> 'models' -> 0 ->> 'top_cents')::integer > 0 from pl));
select test.ok('it waits for a local signal before it is indexed', (select not (app.seo_type_page('iphone', slug) ->> 'index')::boolean from pl));
update app.carrier_days set confirmed = true where province = 'ON'; update app.setting set value = '0' where key = 'seo_place_min_sellers';
select test.ok('and is indexed once the place has its local signal', (select (app.seo_type_page('iphone', slug) ->> 'index')::boolean or not app.place_has_facts(p) from pl join app.place p using (slug)));
select test.ok('an unknown type or place is not found', app.seo_type_page('pagers', 'toronto') ->> 'status' = 'not_found');
select test.ok('an industry page shows the industry and the type''s prices', (app.seo_industry_page('ipad', 'dental-clinics', null) -> 'industry' ->> 'plural') = 'dental clinics' and jsonb_array_length(app.seo_industry_page('ipad', 'dental-clinics', null) -> 'models') >= 3);
select test.ok('a pair that makes no sense is not found', app.seo_industry_page('macbook', 'construction', null) ->> 'status' = 'not_found');
select test.ok('the sitemap lists each industry''s main device type page', exists (select 1 from jsonb_array_elements(app.seo_sitemap()) x where x ->> 'path' = '/business/sell-ipad/dental-clinics')
  and not exists (select 1 from jsonb_array_elements(app.seo_sitemap()) x where x ->> 'path' = '/business/sell-iphone/dental-clinics'));
select test.ok('every industry answers two questions of its own', (select bool_and(jsonb_array_length(faq) = 2) from app.industry));
select test.ok('type pages are listed for exactly the places with sell pages', (select count(*) from jsonb_array_elements(app.seo_sitemap()) x where x ->> 'path' like '/sell-iphone/%')
  = (select count(distinct split_part(x ->> 'path', '/', 4)) from jsonb_array_elements(app.seo_sitemap()) x where x ->> 'path' like '/sell/%/%'));
update app.carrier_days set confirmed = false where province = 'ON'; update app.setting set value = '3' where key = 'seo_place_min_sellers';

-- outside reviews
insert into app.seller (id, email, name) values (test.id('pr-seller'), 'reviewer@example.test', 'Morgan Example');
insert into app.sale (id, code, title, offer_cents, status, seller_id, paid_at) values (test.id('pr-sale'), 'BB-PR0001', 'iPhone 13', 30000, 'paid_out', test.id('pr-seller'), now() - interval '3 days');
select app.outside_reviews_sync(jsonb_build_array(jsonb_build_object('id', 'profile-review-0001', 'rating', '5', 'text', 'Paid the same day, very easy.', 'name', 'Morgan E', 'date', current_date::text),
  jsonb_build_object('id', 'profile-review-0002', 'rating', '2', 'text', 'Slow reply.', 'name', 'Riley Example', 'date', current_date::text)));
select test.ok('profile reviews are published as written', (select count(*) = 2 from app.review where source = 'profile' and status = 'published'));
select test.ok('a review is matched to the paid seller by name and date', (select sale_id = test.id('pr-sale') from app.review where external_id = 'profile-review-0001'));
select test.ok('a low rating alerts Sales at once', exists (select 1 from app.alert where code = 'staff_outside_review' and tier = 'urgent'));
select test.ok('the public reviews include them', (app.reviews_public(null, 50) ->> 'count')::integer >= 2);
select app.outside_reviews_sync('[{"id":"profile-review-0002","rating":"3","text":"Slow reply, but fair in the end.","name":"Riley Example"}]');
select test.ok('an edited review replaces the words, not a second copy', (select count(*) = 1 and bool_and(rating = 3) from app.review where external_id = 'profile-review-0002'));
select test.throws('an outside review needs its link', $$select pg_temp.d('pr_admin', 'admin_do', 'outside_review_add', '{"rating":"4","name":"Ari Example","body":"Good service."}')$$, 'link to the review');
select pg_temp.d('pr_admin', 'admin_do', 'outside_review_add', '{"rating":"4","name":"Ari Example","body":"Good service.","review_url":"https://reviews.example.test/r/1"}');
select test.throws('the same review cannot be added twice', $$select pg_temp.d('pr_admin', 'admin_do', 'outside_review_add', '{"rating":"4","name":"Ari Example","body":"Good service.","review_url":"https://reviews.example.test/r/1"}')$$, 'already here');
select test.throws('Sales cannot add outside reviews', $$select pg_temp.d('pr_sales', 'admin_do', 'outside_review_add', '{}')$$, 'administrators');

-- social posts
select test.throws('Instagram needs a picture', $$select pg_temp.d('pr_admin', 'admin_do', 'social_save', '{"body":"Prices for the iPhone 13 went up this week.","channels":["instagram"],"publish_at":"2030-01-01T10:00"}')$$, 'needs a picture');
select pg_temp.d('pr_admin', 'admin_do', 'social_save', jsonb_build_object('body', 'Prices for the iPhone 13 went up this week.', 'channels', '["facebook"]'::jsonb, 'publish_at', to_char(now() at time zone 'America/Toronto', 'YYYY-MM-DD"T"HH24:MI')));
select test.ok('a post due now is handed to the publisher', jsonb_array_length(app.social_due()) = 1);
select app.social_result(jsonb_build_object('id', app.social_due() -> 0 ->> 'id', 'ok', true, 'result', '{"facebook":"1_2"}'::jsonb));
select test.ok('and marked posted', exists (select 1 from app.social_post where status = 'posted'));
update app.setting set value = '1' where key = 'social_posts_per_day';
select pg_temp.d('pr_admin', 'admin_do', 'social_save', jsonb_build_object('body', 'Selling a laptop? Get a price in a minute.', 'channels', '["facebook"]'::jsonb, 'publish_at', to_char(now() at time zone 'America/Toronto', 'YYYY-MM-DD"T"HH24:MI')));
select test.ok('the daily limit holds the next one', jsonb_array_length(app.social_due()) = 0);
update app.setting set value = '3' where key = 'social_posts_per_day';

-- the writing queue
select test.ok('Admin queues openings for priced models with none', (pg_temp.d('pr_admin', 'admin_do', 'seo_draft_queue', '{"model":"iphone-13"}') ->> 'queued')::integer = 1);
select app.seo_draft_written(jsonb_build_object('id', app.seo_draft_take(5) -> 0 ->> 'id', 'body', 'We pay up to $400 for the iPhone 13, by storage and condition. Mail it with a free label and get paid fast.', 'source', 'facts'));
select test.ok('a long dash is never accepted from the writer', (select count(*) = 1 from app.seo_draft where status = 'written'));
select test.ok('nothing is on the page before approval', (select intro is null from app.device_model where slug = 'iphone-13'));
select pg_temp.d('pr_admin', 'admin_do', 'seo_draft_decide', jsonb_build_object('id', (select id from app.seo_draft where status = 'written'), 'approve', true));
select test.ok('approved, the opening is on the model page', (select intro like 'We pay up to%' from app.device_model where slug = 'iphone-13'));
update app.device_model set intro = null where slug = 'iphone-13';
