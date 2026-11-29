-- Release 3, part 6: more search pages, outside reviews, social posts and the writing queue.
--   * BB4 device type in a place (/sell-<type>/<place>) and BB5 business industry pages (/business/sell-<type>/<industry>
--     and /<place>), from the price table and the bulk settings only, behind the same quality gate as every page.
--   * Reviews from the business profile on the map (synced daily through an adapter with a fake) and reviews an Admin
--     adds from elsewhere, matched to a paid seller where the name and date fit, published as written.
--   * Social posts: written, scheduled and published to the Facebook page and Instagram (adapter behind env vars).
--   * The writing queue: the model drafts an opening paragraph for a model or industry page from our own figures,
--     inside the daily allowance; nothing goes on a page until an Admin approves it.
-- From CarmaCars 2002, 2210, 2220, 1860, 2402 and the industry pages of SEO_PAGES.md BB4 and BB5, adapted.

create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, grp, is_public) values
  ('seo_index_type', 'true', 'Device type pages in a place (sell iPhones in a town) may be indexed when they pass the gate', 'search', false),
  ('seo_index_industry', 'true', 'Business industry pages (sell an office''s iPads) may be indexed when they pass the gate', 'search', false),
  ('outside_reviews_sync', 'true', 'Bring in reviews from the business profile every day (once it is connected)', 'reviews', false),
  ('social_on', 'true', 'Publish scheduled social posts (once the page keys are set on the server)', 'growth', false),
  ('social_posts_per_day', '3', 'Most social posts published in one day', 'growth', false),
  ('seo_drafts_on', 'true', 'Let the assistant draft page openings for Admin to approve (inside its daily allowance)', 'search', false);

-- ------------------------------------------------------------------ industries and their page openings
create table app.industry (
  slug         text primary key check (slug ~ '^[a-z][a-z0-9-]{2,40}$'),
  name         text not null,
  plural       text not null,
  intro        text not null check (length(intro) between 40 and 600),
  uses         text not null check (length(uses) between 20 and 300),
  device_types text[] not null,
  sort         integer not null default 0,
  active       boolean not null default true
);
alter table app.industry enable row level security;
revoke all on app.industry from public, anon, authenticated;
insert into app.industry (slug, name, plural, intro, uses, device_types, sort) values
  ('dental-clinics', 'dental clinic', 'dental clinics', 'Clinics replace front desk tablets and staff phones on a schedule. We price each one from our table, collect them together and send one statement your office manager can file.', 'Front desk check-in tablets, treatment room iPads and staff phones.', array['ipad', 'iphone', 'samsung-galaxy', 'macbook'], 1),
  ('medical-clinics', 'medical clinic', 'medical clinics', 'Clinics move patient intake to new tablets and retire the old ones. We erase every device to a written standard and list each one, with the date it was erased, on your statement.', 'Intake tablets, physician phones and reception laptops.', array['ipad', 'iphone', 'macbook', 'samsung-galaxy'], 2),
  ('schools', 'school', 'schools', 'Schools refresh classroom iPads and staff laptops in batches. Send the asset list and we price every line from our table, then collect the whole batch at once.', 'Classroom iPad carts, teacher MacBooks and office phones.', array['ipad', 'macbook', 'iphone'], 3),
  ('construction', 'construction company', 'construction companies', 'Site crews go through phones quickly. We buy working phones and phones with cracked screens, priced by condition, and collect from the yard or the office.', 'Crew phones, site tablets and project manager laptops.', array['samsung-galaxy', 'iphone', 'ipad', 'other-android', 'google-pixel'], 4),
  ('real-estate', 'real estate brokerage', 'real estate brokerages', 'Agents upgrade phones every year or two. One pickup for the brokerage, one payment, and every agent''s data erased before the device is resold.', 'Agent phones, showing tablets and office laptops.', array['iphone', 'ipad', 'macbook', 'samsung-galaxy'], 5),
  ('retail', 'retail store', 'retail stores', 'Stores swap point of sale tablets and staff phones when systems change. We price every unit from our table and collect from one store or many.', 'Point of sale iPads, stock room phones and manager laptops.', array['ipad', 'iphone', 'samsung-galaxy', 'other-android'], 6),
  ('restaurants', 'restaurant', 'restaurants', 'Restaurants retire ordering tablets and the phones that ran delivery orders. Cracked and worn devices still have a price on our table.', 'Ordering and payment tablets, delivery phones and office laptops.', array['ipad', 'samsung-galaxy', 'other-android', 'iphone'], 7),
  ('law-firms', 'law firm', 'law firms', 'Firms need proof that client data is gone. Every device is erased to a written standard and listed on your statement with its serial ending and the erase date.', 'Lawyer phones, laptops and boardroom tablets.', array['iphone', 'macbook', 'ipad'], 8),
  ('logistics', 'delivery and logistics company', 'delivery and logistics companies', 'Driver phones and handhelds wear out fast. We buy them by condition, in any number, and pick up once your lot reaches the courier pickup size.', 'Driver phones, dispatch tablets and warehouse laptops.', array['samsung-galaxy', 'other-android', 'google-pixel', 'iphone', 'ipad'], 9),
  ('offices', 'office', 'offices', 'When an office moves to new laptops and phones, the old ones still have value. One list, one offer, one collection and one payment.', 'Staff laptops, phones and meeting room tablets.', array['macbook', 'iphone', 'ipad', 'samsung-galaxy', 'google-pixel'], 10),
  ('property-management', 'property management company', 'property management companies', 'Superintendents and leasing teams change phones often. We price the whole set from our table and pay the company, not each person.', 'Superintendent phones, leasing office tablets and laptops.', array['iphone', 'samsung-galaxy', 'ipad', 'macbook'], 11),
  ('call-centres', 'call centre', 'call centres', 'Contact centres refresh laptops in large batches. Send the asset export and every line is priced from our table, with flagged lines checked by a person.', 'Agent laptops, supervisor phones and floor tablets.', array['macbook', 'iphone', 'samsung-galaxy'], 12);

-- Two questions each industry asks, answered for that industry (shown on its pages, and as FAQ data).
alter table app.industry add column faq jsonb not null default '[]';
update app.industry i set faq = v.f from (values
  ('dental-clinics', '[{"q": "Can we sell the tablets that held patient check-in forms?", "a": "Yes. Sign out of every account, and we erase each tablet to a written standard on arrival. Your statement lists every device with its serial ending and the date it was erased."}, {"q": "Do you take tablets in protective cases with stands attached?", "a": "Remove the cases and stands before collection. We price the device alone, and fixtures stay with your clinic for the next set."}]'::jsonb),
  ('medical-clinics', '[{"q": "What record do we get that patient data is gone?", "a": "Each device is erased on arrival and listed on your statement with its serial ending and the erase date, so your privacy officer can file one page per collection."}, {"q": "Can we sell devices that are still enrolled in our device management?", "a": "Release them from device management first. A tablet still enrolled cannot be erased or resold, so we would have to send it back."}]'::jsonb),
  ('schools', '[{"q": "Do you buy classroom iPads with worn screens and chipped corners?", "a": "Yes. Worn devices are priced as Fair and cracked screens as Broken, straight from our table. Older models still have a price as long as they power on."}, {"q": "Can we sell at the end of the school year in one batch?", "a": "Yes. Send the asset list in June, we price every line, and one courier pickup collects the carts'' worth of devices once the count reaches the pickup size."}]'::jsonb),
  ('construction', '[{"q": "Do you buy phones with cracked screens from the job site?", "a": "Yes. A cracked screen is priced as Broken, not refused. Phones that do not power on are priced the same way when the model is on our table."}, {"q": "Our phones are in rugged cases. Do we send those?", "a": "Keep the cases. We price the phone alone, and a case left on is returned only on request."}]'::jsonb),
  ('real-estate', '[{"q": "Can agents send their own phones under the brokerage?", "a": "Yes. One brokerage deal covers every agent''s phone, with one statement. Each agent signs out of their accounts before the pickup."}, {"q": "How fast is the brokerage paid?", "a": "Once every device is counted and inspected, the brokerage is paid in one payment, with the statement listing each phone."}]'::jsonb),
  ('retail', '[{"q": "Do you buy point of sale tablets still mounted in stands?", "a": "Take the tablets out of the stands before pickup. We price the tablet itself; the stand and card reader stay with you."}, {"q": "We have stores in several towns. Is that one deal?", "a": "Yes. One list and one offer, then a pickup from each store that reaches the pickup size, or prepaid labels for the smaller ones."}]'::jsonb),
  ('restaurants', '[{"q": "Do you buy ordering tablets with grease marks and worn ports?", "a": "Yes. Clean them with a dry cloth; wear is graded as Good or Fair from our checklist. A tablet that charges and turns on has a price."}, {"q": "Can we sell the phones our delivery staff used?", "a": "Yes. Sign each phone out of its accounts and remove the SIM. Android phones are priced from the same table as everything else."}]'::jsonb),
  ('law-firms', '[{"q": "Can a lawyer''s phone be erased before it leaves the office?", "a": "Yes, and we erase it again on arrival to a written standard. Your statement records every device with its serial ending and the erase date."}, {"q": "Do you sign a confidentiality agreement for bulk sales?", "a": "The bulk agreement you sign covers how devices are handled and erased. Ask the bulk desk if your firm needs its own form signed as well."}]'::jsonb),
  ('logistics', '[{"q": "Do you buy driver phones in large numbers?", "a": "Yes, in any number. From the pickup size a courier collects them from your depot; smaller lots ship with prepaid labels."}, {"q": "What about phones with worn charging ports?", "a": "They are graded from our checklist. A phone that still charges is Good or Fair; one that does not is priced as Broken."}]'::jsonb),
  ('offices', '[{"q": "We are moving to new laptops. Do you take the old ones with chargers?", "a": "Send the chargers with the laptops if you have them. We price each laptop from our table by model, storage and condition."}, {"q": "Can IT send one list for laptops, phones and tablets?", "a": "Yes. One list with every device, one offer for all of them, and flagged lines checked by a person rather than guessed."}]'::jsonb),
  ('property-management', '[{"q": "Can superintendents'' phones be collected from several buildings?", "a": "Yes. One deal for the company, with a pickup from each building that reaches the pickup size and prepaid labels for the rest."}, {"q": "Who is paid, the company or each person?", "a": "The company, in one payment, with one statement listing every phone and the date it was erased."}]'::jsonb),
  ('call-centres', '[{"q": "Can you price an asset export with hundreds of laptops?", "a": "Yes. Paste or upload the export; every line is priced from our table, and lines we cannot match are flagged for a person to check."}, {"q": "How are laptops collected from a busy floor?", "a": "The courier collects packed boxes at a time you choose, and every laptop is counted against your list on arrival."}]'::jsonb)
) as v(slug, f) where i.slug = v.slug;

-- BB4: one device type in one place. Facts: the type's models with top prices, payout terms, mail-in days for the
-- province and the drop-off rule; indexable only with a local signal, like every place page.
create function app.seo_type_page(p_type text, p_place text) returns jsonb
language plpgsql stable security definer set search_path = app as $$
declare t app.device_type; pl app.place; cd app.carrier_days; v_models jsonb; v_n integer; v_reasons text[] := '{}'; v_links jsonb; v_nl integer;
begin
  select * into t from app.device_type where id = p_type and active;
  select * into pl from app.place where slug = p_place and active;
  if t.id is null or pl.slug is null then return jsonb_build_object('status', 'not_found'); end if;
  select * into cd from app.carrier_days where province = pl.province;
  if cd.province is null or not cd.region_on then return jsonb_build_object('status', 'not_found'); end if;
  select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'name', name, 'top_cents', top) order by top desc), '[]'), count(*) into v_models, v_n from (
    select m.slug, m.name, max(pc.price_cents) top from app.device_model m join app.device_price dp on dp.model_id = m.id, app.price_current(m.id, dp.storage, dp.condition) pc
    where m.type_id = t.id and m.active and pc.price_cents is not null group by m.slug, m.name order by max(pc.price_cents) desc limit 12) x;
  select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'name', name)), '[]'), count(*) into v_links, v_nl from (select slug, name from app.place where active and slug <> pl.slug and province = pl.province order by abs(sort - pl.sort), sort limit 8) r;
  if v_n < 3 then v_reasons := array_append(v_reasons, 'fewer than 3 models with a current price'); end if;
  if not (cd.confirmed and app.place_has_facts(pl) and app.place_sellers_paid(pl) >= app.setting_num('seo_place_min_sellers', 3)) then v_reasons := array_append(v_reasons, 'no local signal yet (carrier days not confirmed, too few sellers paid here)'); end if;
  if v_nl < 3 then v_reasons := array_append(v_reasons, 'fewer than 3 related pages'); end if;
  if not app.setting_bool('seo_index_type', true) then v_reasons := array_append(v_reasons, 'family switched off'); end if;
  return jsonb_build_object('status', 'ok', 'index', case when app.setting_bool('place_quality_gate', true) then array_length(v_reasons, 1) is null else v_n > 0 end, 'reasons', to_jsonb(v_reasons),
    'type', jsonb_build_object('id', t.id, 'name', t.name, 'plural', t.plural), 'models', v_models,
    'place', jsonb_build_object('slug', pl.slug, 'name', pl.name, 'province', pl.province, 'days_min', cd.days_min, 'days_max', cd.days_max, 'carrier_confirmed', cd.confirmed), 'related', v_links,
    'types', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'plural', plural) order by sort), '[]') from app.device_type where active and id <> t.id));
end $$;

-- BB5: one device type for one industry, nationally or in one place. Facts: the industry's typical devices, bulk terms
-- from settings, the type's top prices, and for a place the courier days; a pair that makes no sense is not found.
create function app.seo_industry_page(p_type text, p_industry text, p_place text) returns jsonb
language plpgsql stable security definer set search_path = app as $$
declare t app.device_type; i app.industry; pl app.place; cd app.carrier_days; v_models jsonb; v_n integer; v_reasons text[] := '{}'; v_links jsonb;
begin
  select * into t from app.device_type where id = p_type and active;
  select * into i from app.industry where slug = p_industry and active;
  if t.id is null or i.slug is null or not (t.id = any (i.device_types)) then return jsonb_build_object('status', 'not_found'); end if;
  if p_place is not null then
    select * into pl from app.place where slug = p_place and active;
    if pl.slug is null then return jsonb_build_object('status', 'not_found'); end if;
    select * into cd from app.carrier_days where province = pl.province;
    if cd.province is null or not cd.region_on then return jsonb_build_object('status', 'not_found'); end if;
    if not (cd.confirmed and app.place_has_facts(pl) and app.place_sellers_paid(pl) >= app.setting_num('seo_place_min_sellers', 3)) then v_reasons := array_append(v_reasons, 'no local signal yet (carrier days not confirmed, too few sellers paid here)'); end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'name', name, 'top_cents', top) order by top desc), '[]'), count(*) into v_models, v_n from (
    select m.slug, m.name, max(pc.price_cents) top from app.device_model m join app.device_price dp on dp.model_id = m.id, app.price_current(m.id, dp.storage, dp.condition) pc
    where m.type_id = t.id and m.active and pc.price_cents is not null group by m.slug, m.name order by max(pc.price_cents) desc limit 8) x;
  select coalesce(jsonb_agg(jsonb_build_object('slug', x.slug, 'name', x.name, 'type', x.ty) order by x.sort), '[]') into v_links from (
    select o.slug, o.plural name, t.id ty, o.sort from app.industry o where o.active and o.slug <> i.slug and t.id = any (o.device_types) order by o.sort limit 6) x;
  if v_n < 3 then v_reasons := array_append(v_reasons, 'fewer than 3 models with a current price'); end if;
  if not app.setting_bool('seo_index_industry', true) then v_reasons := array_append(v_reasons, 'family switched off'); end if;
  if t.id <> i.device_types[1] then v_reasons := array_append(v_reasons, 'not the industry''s main device type (the page is there for people, kept out of search)'); end if;
  return jsonb_build_object('status', 'ok', 'index', case when app.setting_bool('place_quality_gate', true) then array_length(v_reasons, 1) is null else v_n > 0 end, 'reasons', to_jsonb(v_reasons),
    'type', jsonb_build_object('id', t.id, 'name', t.name, 'plural', t.plural), 'industry', jsonb_build_object('slug', i.slug, 'name', i.name, 'plural', i.plural, 'intro', i.intro, 'uses', i.uses, 'faq', i.faq),
    'models', v_models, 'related', v_links,
    'other_types', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'plural', d.plural) order by d.sort), '[]') from app.device_type d where d.active and d.id <> t.id and d.id = any (i.device_types)),
    'place', case when pl.slug is null then null else jsonb_build_object('slug', pl.slug, 'name', pl.name, 'province', pl.province, 'days_min', cd.days_min, 'days_max', cd.days_max, 'carrier_confirmed', cd.confirmed) end);
end $$;
create function app.industries_public() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', i.slug, 'name', i.name, 'plural', i.plural, 'uses', i.uses,
    'types', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'plural', t.plural) order by t.sort), '[]') from app.device_type t where t.active and t.id = any (i.device_types))) order by i.sort), '[]')
  from app.industry i where i.active $$;

-- The sitemap gains the industry pages (national) and, where a local signal exists, the type and industry place pages.
select pg_temp.patch_fn('app.seo_sitemap()'::regprocedure,
  $o$    union all select '/sell/' || m.slug || '/' || p.slug, m.lastmod from models m cross join places p where m.seo_top and m.n + 3 >= app.setting_num('seo_min_facts', 8) and app.setting_bool('seo_index_sell', true)$o$,
  $n$    union all select '/sell/' || m.slug || '/' || p.slug, m.lastmod from models m cross join places p where m.seo_top and m.n + 3 >= app.setting_num('seo_min_facts', 8) and app.setting_bool('seo_index_sell', true)
    union all select '/sell-' || t.id || '/' || p.slug, (select max(lastmod) from models) from app.device_type t cross join places p
      where t.active and app.setting_bool('seo_index_type', true) and (select count(distinct m.slug) from models m join app.device_model dm on dm.slug = m.slug where dm.type_id = t.id) >= 3
    union all select '/business/sell-' || t.id || '/' || i.slug, (select max(lastmod) from models) from app.industry i join app.device_type t on t.id = i.device_types[1]
      where i.active and t.active and app.setting_bool('seo_index_industry', true) and (select count(distinct m.slug) from models m join app.device_model dm on dm.slug = m.slug where dm.type_id = t.id) >= 3$n$);

-- ------------------------------------------------------------------ outside reviews
alter table app.review alter column sale_id drop not null, add column source text not null default 'site' check (source in ('site', 'profile', 'outside')),
  add column external_id text, add column review_url text check (review_url is null or review_url ~ '^https://'), add column written_on date, add column match_note text;
alter table app.review drop constraint review_body_check;
alter table app.review add constraint review_body_check check (length(body) between 1 and 4000);
alter table app.review add constraint review_site_has_sale check (source <> 'site' or sale_id is not null);
create unique index review_external on app.review (source, external_id) where external_id is not null;
insert into app.notification_type (code, audience, category, label) values ('staff_outside_review', 'staff', 'staff', 'New outside review');

-- A paid seller whose first name and last initial match the reviewer, paid within 30 days before the review.
create function app.review_match(p_name text, p_on date) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('sale_id', s.id, 'seller_id', s.seller_id, 'model_id', (select sd.model_id from app.sale_device sd where sd.sale_id = s.id and sd.model_id is not null limit 1))
  from app.sale s join app.seller x on x.id = s.seller_id
  where s.status = 'paid_out' and s.paid_at::date between p_on - 30 and p_on and lower(app.first_name(x.name)) = lower(split_part(trim(p_name), ' ', 1))
    and (split_part(trim(p_name), ' ', 2) = '' or upper(left(split_part(trim(x.name), ' ', 2), 1)) = upper(left(split_part(trim(p_name), ' ', 2), 1)))
    and not exists (select 1 from app.review r where r.sale_id = s.id)
  order by s.paid_at desc limit 1 $$;

-- The daily sync: every review on the profile, as written (stars, words, first name and initial), published at once,
-- because it is already public; a later edit replaces the words. Staff are told about each new one.
create function app.outside_reviews_sync(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare r jsonb; v_new integer := 0; v_m jsonb; v_name text; v_id uuid;
begin
  if not app.setting_bool('outside_reviews_sync', true) then return jsonb_build_object('new', 0); end if;
  for r in select * from jsonb_array_elements(coalesce(p, '[]')) loop
    if coalesce(r ->> 'id', '') !~ '^[A-Za-z0-9_./=-]{6,250}$' or (r ->> 'rating') !~ '^[1-5]$' then continue; end if;
    v_name := initcap(split_part(trim(coalesce(r ->> 'name', 'A seller')), ' ', 1)) || coalesce(' ' || upper(left(nullif(split_part(trim(r ->> 'name'), ' ', 2), ''), 1)) || '.', '');
    update app.review set rating = (r ->> 'rating')::integer, body = left(coalesce(nullif(trim(r ->> 'text'), ''), 'Rated without words.'), 4000) where source = 'profile' and external_id = r ->> 'id';
    if found then continue; end if;
    v_m := app.review_match(r ->> 'name', coalesce((r ->> 'date')::date, current_date));
    insert into app.review (source, external_id, rating, body, display_name, status, published_at, written_on, sale_id, seller_id, model_id, match_note)
    values ('profile', r ->> 'id', (r ->> 'rating')::integer, left(coalesce(nullif(trim(r ->> 'text'), ''), 'Rated without words.'), 4000), v_name, 'published', now(), coalesce((r ->> 'date')::date, current_date),
      (v_m ->> 'sale_id')::uuid, (v_m ->> 'seller_id')::uuid, (v_m ->> 'model_id')::uuid, case when v_m is null then 'no paid seller matched' else 'matched by name and date' end) returning id into v_id;
    v_new := v_new + 1;
    perform app.notify_staff('staff_outside_review', array['sales'], jsonb_build_object('rating', r ->> 'rating', 'review_text', left(coalesce(r ->> 'text', ''), 300), 'display_name', v_name),
      'New ' || (r ->> 'rating') || ' star review on the business profile', '/staff/reviews', case when (r ->> 'rating')::integer <= 2 then 'urgent' else 'normal' end, 'outside-review:' || (r ->> 'id'));
  end loop;
  if v_new > 0 then perform app.live_bump(array['reviews']); end if;
  return jsonb_build_object('new', v_new);
end $$;

-- An Admin adds a review left somewhere else, with the link to it; it is published as written.
create function app.outside_review_add(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_m jsonb; v_on date := coalesce(nullif(p ->> 'written_on', '')::date, current_date);
begin
  if (p ->> 'rating') !~ '^[1-5]$' then raise exception 'Choose the stars, 1 to 5.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'review_url', '') !~ '^https://' then raise exception 'Paste the link to the review, so anyone can check it.' using errcode = 'P0001'; end if;
  if length(trim(coalesce(p ->> 'name', ''))) < 2 or length(trim(coalesce(p ->> 'body', ''))) < 2 then raise exception 'Copy the reviewer''s name and words exactly.' using errcode = 'P0001'; end if;
  if v_on > current_date then raise exception 'The date cannot be in the future.' using errcode = 'P0001'; end if;
  v_m := app.review_match(p ->> 'name', v_on);
  insert into app.review (source, external_id, review_url, rating, body, display_name, status, published_at, written_on, decided_by, sale_id, seller_id, model_id, match_note)
  values ('outside', p ->> 'review_url', p ->> 'review_url', (p ->> 'rating')::integer, left(trim(p ->> 'body'), 4000),
    initcap(split_part(trim(p ->> 'name'), ' ', 1)) || coalesce(' ' || upper(left(nullif(split_part(trim(p ->> 'name'), ' ', 2), ''), 1)) || '.', ''), 'published', now(), v_on, app.staff_now(),
    (v_m ->> 'sale_id')::uuid, (v_m ->> 'seller_id')::uuid, (v_m ->> 'model_id')::uuid, case when v_m is null then 'no paid seller matched' else 'matched by name and date' end)
  on conflict (source, external_id) where external_id is not null do nothing;
  if not found then raise exception 'That review is already here.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['reviews']);
  return jsonb_build_object('ok', true, 'matched', v_m is not null);
end $$;
select pg_temp.patch_fn('app.reviews_list(jsonb)'::regprocedure, $o$'rating', $o$, $o$'source', r.source, 'review_url', r.review_url, 'match_note', r.match_note, 'rating', $o$);

-- ------------------------------------------------------------------ social posts
create table app.social_post (
  id           uuid primary key default gen_random_uuid(),
  body         text not null check (length(body) between 10 and 2000),
  link         text check (link is null or link ~ '^https://buybackprogram\.ca(/[a-z0-9/_-]*)?$'),
  image_url    text check (image_url is null or image_url ~ '^https://'),
  channels     text[] not null check (channels <@ array['facebook', 'instagram'] and cardinality(channels) >= 1),
  publish_at   timestamptz not null,
  status       text not null default 'scheduled' check (status in ('draft', 'scheduled', 'posted', 'failed', 'cancelled')),
  result       jsonb not null default '{}',
  error        text,
  created_by   uuid references app.staff (id) on delete set null,
  created_at   timestamptz not null default now(),
  posted_at    timestamptz
);
create index social_post_due on app.social_post (publish_at) where status = 'scheduled';
create index social_post_by on app.social_post (created_by);
alter table app.social_post enable row level security;
revoke all on app.social_post from public, anon, authenticated;
create function app.social_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_at timestamptz; v_ch text[] := array(select jsonb_array_elements_text(coalesce(p -> 'channels', '["facebook"]')));
begin
  if coalesce(length(trim(p ->> 'body')), 0) < 10 then raise exception 'Write the post (at least a sentence).' using errcode = 'P0001'; end if;
  if trim(p ->> 'body') ~ ('[' || chr(8212) || chr(8211) || ']') then raise exception 'Use a comma or a full stop instead of a long dash.' using errcode = 'P0001'; end if;
  if 'instagram' = any (v_ch) and coalesce(p ->> 'image_url', '') = '' then raise exception 'Instagram needs a picture: add its link, or post to Facebook only.' using errcode = 'P0001'; end if;
  begin v_at := ((p ->> 'publish_at') || ':00')::timestamp at time zone 'America/Toronto'; exception when others then v_at := null; end;
  if v_at is null or v_at < now() - interval '5 minutes' then raise exception 'Choose when to post, now or later.' using errcode = 'P0001'; end if;
  insert into app.social_post (body, link, image_url, channels, publish_at, created_by) values (trim(p ->> 'body'), nullif(trim(p ->> 'link'), ''), nullif(trim(p ->> 'image_url'), ''), v_ch, v_at, app.staff_now());
  return jsonb_build_object('ok', true);
end $$;
create function app.social_cancel(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
begin
  update app.social_post set status = 'cancelled' where id = (p ->> 'id')::uuid and status = 'scheduled';
  if not found then raise exception 'Only a scheduled post can be cancelled.' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true);
end $$;
create function app.social_list(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('rows', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'body', body, 'link', link, 'channels', to_jsonb(channels), 'publish_at', publish_at, 'status', status, 'error', error, 'posted_at', posted_at) order by publish_at desc)
    from (select * from app.social_post order by publish_at desc limit 60) x), '[]'), 'per_day', app.setting_num('social_posts_per_day', 3), 'on', app.setting_bool('social_on', true)) $$;
create function app.social_due() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'body', body, 'link', link, 'image_url', image_url, 'channels', to_jsonb(channels))), '[]') from (
    select * from app.social_post where status = 'scheduled' and publish_at <= now() and app.setting_bool('social_on', true)
      and (select count(*) from app.social_post where status = 'posted' and posted_at >= date_trunc('day', now() at time zone 'America/Toronto') at time zone 'America/Toronto') < app.setting_num('social_posts_per_day', 3)
    order by publish_at limit 1) x $$;
create function app.social_result(p jsonb) returns void language sql security definer set search_path = app as $$
  update app.social_post set status = case when (p ->> 'ok')::boolean then 'posted' else 'failed' end, posted_at = case when (p ->> 'ok')::boolean then now() end,
    result = coalesce(p -> 'result', '{}'), error = left(p ->> 'error', 300) where id = (p ->> 'id')::uuid and status = 'scheduled' $$;

-- ------------------------------------------------------------------ the writing queue
alter table app.device_model add column intro text check (intro is null or length(intro) between 40 and 700);
select pg_temp.patch_fn('app.seo_page(text, text, text, text, text)'::regprocedure, $o$'brand', m.brand,$o$, $o$'brand', m.brand, 'intro', m.intro,$o$);
create table app.seo_draft (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('model_intro', 'industry_intro')),
  target      text not null,
  facts       jsonb not null,
  body        text check (body is null or length(body) <= 700),
  status      text not null default 'queued' check (status in ('queued', 'written', 'approved', 'rejected')),
  source      text check (source in ('ai', 'facts')),
  decided_by  uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now(),
  decided_at  timestamptz
);
create unique index seo_draft_open on app.seo_draft (kind, target) where status in ('queued', 'written');
create index seo_draft_by on app.seo_draft (decided_by);
alter table app.seo_draft enable row level security;
revoke all on app.seo_draft from public, anon, authenticated;
-- Admin asks for openings for every priced model page that has none (or one industry); the job writes them.
create function app.seo_draft_queue(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare n integer;
begin
  with x as (insert into app.seo_draft (kind, target, facts)
    select 'model_intro', m.slug, jsonb_build_object('name', m.name, 'type', t.name, 'top', app.money(max(pc.price_cents)), 'low', app.money(min(pc.price_cents)), 'storages', count(distinct dp.storage),
      'payout', app.setting_text('payout_time_text', ''), 'methods', app.setting_text('payout_methods_text', ''), 'valid_days', app.setting_num('quote_valid_days', 7))
    from app.device_model m join app.device_type t on t.id = m.type_id join app.device_price dp on dp.model_id = m.id, app.price_current(m.id, dp.storage, dp.condition) pc
    where m.active and m.intro is null and pc.price_cents is not null and (p ->> 'model' is null or m.slug = p ->> 'model')
    group by m.slug, m.name, t.name order by m.slug limit 50
    on conflict do nothing returning 1) select count(*) into n from x;
  return jsonb_build_object('queued', n);
end $$;
create function app.seo_draft_take(p_limit integer) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'target', target, 'facts', facts)), '[]') from (select * from app.seo_draft where status = 'queued' and app.setting_bool('seo_drafts_on', true) order by created_at limit least(p_limit, 10)) x $$;
create function app.seo_draft_written(p jsonb) returns void language sql security definer set search_path = app as $$
  update app.seo_draft set body = left(trim(p ->> 'body'), 700), status = 'written', source = case when p ->> 'source' = 'ai' then 'ai' else 'facts' end
  where id = (p ->> 'id')::uuid and status = 'queued' and length(trim(p ->> 'body')) between 40 and 700 and trim(p ->> 'body') !~ ('[' || chr(8212) || chr(8211) || ']') $$;
create function app.seo_draft_decide(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare d app.seo_draft; v_body text := nullif(trim(p ->> 'body'), '');
begin
  select * into d from app.seo_draft where id = (p ->> 'id')::uuid and status = 'written' for update;
  if d.id is null then raise exception 'That draft is no longer waiting.' using errcode = 'P0001'; end if;
  if (p ->> 'approve')::boolean then
    v_body := coalesce(v_body, d.body);
    if length(v_body) not between 40 and 700 or v_body ~ ('[' || chr(8212) || chr(8211) || ']') then raise exception 'Keep the opening between 40 and 700 characters, with no long dashes.' using errcode = 'P0001'; end if;
    if d.kind = 'model_intro' then update app.device_model set intro = v_body where slug = d.target; else update app.industry set intro = v_body where slug = d.target; end if;
    update app.seo_draft set status = 'approved', body = v_body, decided_by = app.staff_now(), decided_at = now() where id = d.id;
    insert into app.indexnow_queue (path) select case when d.kind = 'model_intro' then '/worth/' || d.target else '/business' end on conflict do nothing;
  else update app.seo_draft set status = 'rejected', decided_by = app.staff_now(), decided_at = now() where id = d.id;
  end if;
  return jsonb_build_object('ok', true);
end $$;
create function app.seo_drafts_list(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('waiting', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'target', target, 'body', body, 'source', source, 'facts', facts) order by created_at desc)
      from app.seo_draft where status = 'written'), '[]'), 'queued', (select count(*) from app.seo_draft where status = 'queued'),
    'models_without', (select count(*) from app.device_model where active and intro is null)) $$;

insert into app.door_route (route, fn, roles, refusal) values
  ('admin_do:outside_review_add', 'app.outside_review_add', null, null),
  ('admin_read:social_list', 'app.social_list', null, null),
  ('admin_do:social_save', 'app.social_save', null, null),
  ('admin_do:social_cancel', 'app.social_cancel', null, null),
  ('admin_read:seo_drafts_list', 'app.seo_drafts_list', null, null),
  ('admin_do:seo_draft_queue', 'app.seo_draft_queue', null, null),
  ('admin_do:seo_draft_decide', 'app.seo_draft_decide', null, null);

revoke all on function app.seo_type_page(text, text), app.seo_industry_page(text, text, text), app.industries_public(), app.review_match(text, date), app.outside_reviews_sync(jsonb), app.outside_review_add(jsonb),
  app.social_save(jsonb), app.social_cancel(jsonb), app.social_list(jsonb), app.social_due(), app.social_result(jsonb), app.seo_draft_queue(jsonb), app.seo_draft_take(integer), app.seo_draft_written(jsonb),
  app.seo_draft_decide(jsonb), app.seo_drafts_list(jsonb) from public, anon, authenticated;
grant execute on function app.seo_type_page(text, text), app.seo_industry_page(text, text, text), app.industries_public(), app.outside_reviews_sync(jsonb), app.social_due(), app.social_result(jsonb),
  app.seo_draft_take(integer), app.seo_draft_written(jsonb) to service_role;
update app.schema_marker set version = 43, applied_at = now();
