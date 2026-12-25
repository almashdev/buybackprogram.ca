-- BuyBack 0128 (almash REQ-112, reference platform REQ-1285, 1291, 1367, 1381, 1390): the ID check says the one thing to fix and goes on by itself
-- once the new picture is in, Good to go or Not yet before a device is received, inspected and paid, and inspection records
-- that are missing are chased.

create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ---------------------------------------------------------------- 1. the ID check
-- What can be wrong with an ID picture: the staff member picks one, the seller reads its sentence. `side`: the picture to send again.
create table app.id_fix (
  code  text primary key check (code ~ '^[a-z][a-z_]{2,29}$'),
  label text not null,
  fix   text not null check (length(fix) between 20 and 220),
  side  text not null check (side in ('front', 'back')),
  sort  integer not null
);
alter table app.id_fix enable row level security;
revoke all on app.id_fix from public, anon, authenticated;
insert into app.id_fix (code, label, fix, side, sort) values
  ('blurry', 'Blurry or dark', 'The picture is blurry or dark. Lay the ID flat in good light, hold the phone still and take it again.', 'front', 1),
  ('glare', 'Glare over the words', 'Light reflects over the words. Turn off the flash, tilt the ID away from the lamp and take it again.', 'front', 2),
  ('cut_off', 'A corner is cut off', 'Part of the ID is outside the picture. Take it again with all four corners showing.', 'front', 3),
  ('back_missing', 'The back is needed', 'The front is fine. We also need the back of the ID: turn it over and take one more picture.', 'back', 4),
  ('expired', 'The ID has expired', 'This ID has expired. Send a government photo ID that is still valid today.', 'front', 5),
  ('name_differs', 'The name is different', 'The name on the ID is not the name you signed with. Send the ID of the person who signed, or write to us if your name changed.', 'front', 6),
  ('not_photo_id', 'Not a government photo ID', 'We need a government photo ID: a driver''s licence, a passport or a provincial photo card.', 'front', 7);

alter table app.identity_check
  add column fix text references app.id_fix (code),
  add column reminded integer not null default 0,
  add column reminded_at timestamptz;
create index identity_check_fix on app.identity_check (fix);

-- a new picture joins the queue by itself: the front starts a check, the back answers "The back is needed"
create or replace function app.identity_submit(s app.sale, p_doc uuid) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_kind text; v_last app.identity_check; v_doc uuid := p_doc; v_id uuid;
begin
  if exists (select 1 from app.seller where id = s.seller_id and id_verified_until > now()) then return; end if;
  select kind into v_kind from app.document where id = p_doc;
  select * into v_last from app.identity_check where seller_id = s.seller_id order by created_at desc limit 1;
  if v_kind = 'id_back' then
    if v_last.status is distinct from 'rejected' then return; end if;   -- a back beside a front that waits: the review shows both
    -- the front of that check is still good and still here: the new check shows both sides, and it is kept until the review
    v_doc := coalesce((select d.id from app.document d where d.id = v_last.doc_id and d.purged_at is null), p_doc);
    update app.document set purge_after = null where id = v_last.doc_id and purged_at is null;
  end if;
  insert into app.identity_check (seller_id, sale_id, doc_id) values (s.seller_id, s.id, v_doc)
  on conflict (seller_id) where status = 'pending' do update set doc_id = excluded.doc_id, sale_id = excluded.sale_id, created_at = now() returning id into v_id;
  perform app.notify_staff('staff_identity_review', array['finance'], app.sale_vars(s), case when v_last.status = 'rejected' then 'A seller sent the picture you asked for' else 'An ID is waiting for review' end,
    '/staff/identity', 'normal', 'id-review:' || case when v_last.status = 'rejected' then v_id::text else s.seller_id || ':' || now()::date end);
  perform app.live_bump(array['identity', 'sales']);
end $$;
select pg_temp.patch_fn('app.document_add(jsonb)'::regprocedure,
  $$if v_kind = 'id_front' then perform app.identity_submit(s, v_id); end if;$$, $$if v_kind in ('id_front', 'id_back') then perform app.identity_submit(s, v_id); end if;$$);

-- p: id, approve, fix (one of app.id_fix) and/or reason (their own words). The seller reads the fix, then the words.
select pg_temp.patch_fn('app.identity_review(jsonb)'::regprocedure, $$v_days integer := greatest(app.setting_num('id_image_retention_days', 30)::integer, 0);
begin$$, $$v_days integer := greatest(app.setting_num('id_image_retention_days', 30)::integer, 0); v_fix app.id_fix; v_why text := nullif(trim(p ->> 'reason'), ''); y record;
begin
  if not v_ok and nullif(p ->> 'fix', '') is not null then
    select * into v_fix from app.id_fix where code = p ->> 'fix';
    if v_fix.code is null then raise exception 'Choose what the seller must fix from the list.' using errcode = 'P0001'; end if;
    v_why := left(concat_ws(' ', v_fix.fix, v_why), 300);
  end if;$$);
select pg_temp.patch_fn('app.identity_review(jsonb)'::regprocedure, $$if not v_ok and nullif(trim(p ->> 'reason'), '') is null then raise exception 'Reason is required to reject an ID.'$$,
  $$if not v_ok and v_why is null then raise exception 'Choose what the seller must fix, or write it.'$$);
select pg_temp.patch_fn('app.identity_review(jsonb)'::regprocedure, $$reason = left(nullif(trim(p ->> 'reason'), ''), 300), reviewed_by$$, $$reason = left(v_why, 300), fix = v_fix.code, reviewed_by$$);
select pg_temp.patch_fn('app.identity_review(jsonb)'::regprocedure, $$'reason', coalesce(nullif(trim(p ->> 'reason'), ''), ''),$$, $$'reason', coalesce(v_why, ''), 'sale_id', c.sale_id,$$);
-- approved: a payout that waited only for the ID goes on, Finance hears it is ready to send
select pg_temp.patch_fn('app.identity_review(jsonb)'::regprocedure, $$  perform app.live_bump(array['identity', 'sales', 'payouts']);$$, $$  if v_ok then
    for y in select o.id, o.amount_cents, x.id as sale from app.payout o join app.sale x on x.id = o.sale_id where x.seller_id = c.seller_id and o.kind = 'payout' and o.status = 'due' and cardinality(app.payout_blockers(x.id)) = 0 loop
      select * into v_sale from app.sale where id = y.sale;
      perform app.notify_staff('staff_payout_due', array['finance'], app.sale_vars(v_sale), 'The ID is approved, ready to pay: ' || v_sale.code || ', ' || app.money(y.amount_cents), '/staff/payouts', 'normal', 'payout-ready:' || y.id);
    end loop;
  end if;
  perform app.live_bump(array['identity', 'sales', 'payouts']);$$);
select pg_temp.patch_fn('app.identity_queue(jsonb)'::regprocedure, $$'address', s.address,$$, $$'address', s.address,
    'asked', case when c.status = 'pending' then (select case when o.status = 'rejected' then o.reason end from app.identity_check o where o.seller_id = c.seller_id and o.created_at < c.created_at order by o.created_at desc limit 1) end,
    'fixes', case when c.status = 'pending' then (select jsonb_agg(jsonb_build_object('code', f.code, 'label', f.label, 'fix', f.fix) order by f.sort) from app.id_fix f) end,$$);
-- the newest picture of each side: the one that was not good enough does not stand beside the new one
select pg_temp.patch_fn('app.identity_queue(jsonb)'::regprocedure, $$from app.document x where x.seller_id = c.seller_id and x.kind in ('id_front', 'id_back') and x.purged_at is null)$$,
  $$from (select distinct on (o.kind) o.id, o.kind from app.document o where o.seller_id = c.seller_id and o.kind in ('id_front', 'id_back') and o.purged_at is null order by o.kind, o.created_at desc) x)$$);

-- An ID that was approved and has since run out is asked for again (the page said "approved" and the payout waited).
select pg_temp.patch_fn('app.sale_view(app.sale)'::regprocedure, $$coalesce((select c.status from app.identity_check c where c.seller_id = s.seller_id order by c.created_at desc limit 1), 'none') end,$$,
  $$coalesce((select nullif(c.status, 'approved') from app.identity_check c where c.seller_id = s.seller_id order by c.created_at desc limit 1), 'none') end,
    'identity_side', (select f.side from app.identity_check c join app.id_fix f on f.code = c.fix where c.seller_id = s.seller_id and c.status = 'rejected' and not exists (select 1 from app.identity_check n where n.seller_id = c.seller_id and n.created_at > c.created_at)),$$);
select pg_temp.patch_fn('app.sale_get(jsonb)'::regprocedure, $$coalesce((select c.status from app.identity_check c where c.seller_id = s.seller_id order by c.created_at desc limit 1), 'none') end,$$,
  $$coalesce((select nullif(c.status, 'approved') from app.identity_check c where c.seller_id = s.seller_id order by c.created_at desc limit 1), 'none') end,$$);

select pg_temp.patch_fn('app.seller_home(uuid)'::regprocedure, $$coalesce((select c.status from app.identity_check c where c.seller_id = x.id order by c.created_at desc limit 1), 'none') end,$$,
  $$coalesce((select nullif(c.status, 'approved') from app.identity_check c where c.seller_id = x.id order by c.created_at desc limit 1), 'none') end,$$);

update app.notification_type set label = 'One thing to fix on the ID', notice_title = 'One thing to fix on your ID', notice_body = '{reason}', notice_link = '/account/sales/{sale_id}',
  text_body = 'Your ID needs one fix before we can pay you. {reason}' where code = 'seller_identity_rejected';

-- ---------------------------------------------------------------- 2. Good to go or Not yet
-- What is left before the next step at the bench, for one sale. One list for the page, the phone app and the Intake board.
-- Each line: key, label, done, hint, href (a place on the sale's page), act, who, optional. Nothing private in it.
create function app.sale_ready(s app.sale) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
declare
  v_what text; v_lines jsonb; v_signed boolean := exists (select 1 from app.agreement where sale_id = s.id);
  v_id text := case when not app.setting_bool('id_check_required', true) or exists (select 1 from app.seller x where x.id = s.seller_id and x.id_verified_until > now()) then 'approved'
    else coalesce((select nullif(c.status, 'approved') from app.identity_check c where c.seller_id = s.seller_id order by c.created_at desc limit 1), 'none') end;
  v_pay boolean := (select x.payout_method is not null from app.seller x where x.id = s.seller_id);
  v_url text := '/staff/sales/' || s.id; n integer; n_test integer; n_price integer; n_imei integer; n_wipe integer; n_photo integer; v_first uuid; v_ev jsonb; v_short boolean;
  l_sign jsonb := jsonb_build_object('key', 'signed', 'label', 'Bill of sale signed', 'done', v_signed, 'who', 'the seller', 'hint', 'The seller signs from the link in their email.');
begin
  if s.status in ('accepted', 'label_sent', 'dropoff_booked') then
    v_what := 'receiving it';
    v_lines := jsonb_build_array(l_sign,
      jsonb_build_object('key', 'way', 'label', case s.route when 'dropoff' then 'Drop-off time booked' when 'pickup' then 'Courier pickup booked' else 'Prepaid label sent' end, 'done', s.status <> 'accepted', 'hint', 'Send the label details or book the drop-off.', 'href', '#way', 'act', 'Set it up'),
      jsonb_build_object('key', 'id', 'label', 'Photo of the ID in', 'done', v_id in ('approved', 'pending'), 'who', 'the seller', 'hint', case v_id when 'rejected' then 'We asked for a new picture.' else 'Nothing is paid before it.' end, 'optional', true),
      jsonb_build_object('key', 'accounts', 'label', 'Signed out and erased', 'done', s.ready_steps @> array['sign_out', 'erase'], 'who', 'the seller', 'hint', 'A device with its lock on cannot be bought.', 'optional', true));
  elsif s.status = 'received' then
    v_what := 'finishing the inspection';
    -- a phone or tablet needs its test, anything else its grade
    select count(*), count(*) filter (where todo), (array_agg(x.id order by x.pos) filter (where x.todo and x.needs))[1] into n, n_test, v_first
      from (select d.id, d.n as pos, app.device_test_needed(d, s) as needs, case when app.device_test_needed(d, s) then (app.device_test_run(d.id, 'staff', array['done'])).id is null else false end or d.graded_at is null as todo
        from app.sale_device d where d.sale_id = s.id) x;
    select count(*) filter (where graded_at is not null and final_unit_cents is null), count(*) filter (where graded_at is not null and not missing and final_unit_cents is distinct from 0 and imei_check = 'pending'),
        count(*) filter (where graded_at is not null and not missing and final_unit_cents is distinct from 0 and wipe_method is null) into n_price, n_imei, n_wipe from app.sale_device where sale_id = s.id;
    select count(*) into n_photo from app.document where sale_id = s.id and kind = 'intake_photo' and purged_at is null;
    v_ev := app.deduction_evidence(s.id); v_short := coalesce((v_ev ->> 'missing_count')::integer, 0) > 0;
    v_lines := jsonb_build_array(
      jsonb_build_object('key', 'test', 'label', case when n > 1 then 'Every device tested and graded' else 'Device tested and graded' end, 'done', n > 0 and n_test = 0, 'hint', case when n > 1 then n_test || ' of ' || n || ' still to do.' when v_first is null then 'Grade it against the checklist.' else 'Open the test and answer each check.' end,
        'href', case when v_first is not null then v_url || '/test/' || v_first else '#devices' end, 'act', case when v_first is not null then 'Test it' else 'Grade it' end),
      jsonb_build_object('key', 'photo', 'label', 'Inspection photos', 'done', n_photo > 0, 'hint', 'Add at least one photo of the device as it came in.', 'href', '#photos', 'act', 'Add photos'));
    if v_short then v_lines := v_lines || jsonb_build_object('key', 'evidence', 'label', 'Evidence for the lower price', 'done', false, 'href', '#evidence', 'act', 'See what is missing',
      'hint', left((select string_agg('Device ' || (e ->> 'n') || ': ' || (select string_agg(x, ', ') from jsonb_array_elements_text(e -> 'missing') x), '. ') || '.' from jsonb_array_elements(v_ev -> 'devices') e where jsonb_array_length(e -> 'missing') > 0), 300)); end if;
    if n_price > 0 then v_lines := v_lines || jsonb_build_object('key', 'price', 'label', 'Final price', 'done', false, 'href', '#finish', 'act', 'Enter it', 'hint', 'There is no table price for the grade found. Enter the final offer when you finish.', 'optional', true); end if;
    if n_test = 0 then v_lines := v_lines || jsonb_build_array(
      jsonb_build_object('key', 'imei', 'label', 'IMEI check recorded', 'done', n_imei = 0, 'href', '#devices', 'act', 'Record it', 'hint', 'The payout waits for it.', 'optional', true),
      jsonb_build_object('key', 'wipe', 'label', 'Erased, and how is recorded', 'done', n_wipe = 0, 'href', '#devices', 'act', 'Record it', 'hint', 'It goes on the seller''s data-wipe certificate.', 'optional', true)); end if;
  elsif s.status in ('inspected', 'final_offer_accepted') then
    v_what := 'the payout';
    v_lines := jsonb_build_array(l_sign,
      jsonb_build_object('key', 'id', 'label', 'ID approved', 'done', v_id = 'approved', 'who', case when v_id = 'pending' then 'Finance' else 'the seller' end, 'hint', case v_id when 'pending' then 'The picture is in and waits for a look.' when 'rejected' then 'We asked for a new picture.' else 'The seller has not sent it yet.' end),
      jsonb_build_object('key', 'imei', 'label', 'IMEI check clear', 'done', not exists (select 1 from app.sale_device d where d.sale_id = s.id and d.final_unit_cents is distinct from 0 and d.imei_check <> 'clear'), 'href', '#devices', 'act', 'Record it',
        'hint', case when exists (select 1 from app.sale_device d where d.sale_id = s.id and d.imei_check = 'flagged') then 'A device is flagged. An Admin decides.' else 'Check the number and record where you checked it.' end),
      jsonb_build_object('key', 'method', 'label', 'How to pay is chosen', 'done', coalesce(v_pay, false), 'who', 'the seller', 'hint', 'The seller chooses it in their account.'));
    if s.status = 'final_offer_accepted' then v_lines := v_lines || jsonb_build_object('key', 'change', 'label', 'Price changes signed', 'who', 'the seller', 'hint', 'The seller signs for the lower price on their sale page.',
      'done', exists (select 1 from app.deduction_acceptance a where a.sale_id = s.id and a.final_cents = s.final_cents)); end if;
  else return null;
  end if;
  return jsonb_build_object('what', v_what, 'good', not exists (select 1 from jsonb_array_elements(v_lines) l where not (l ->> 'done')::boolean and not coalesce((l ->> 'optional')::boolean, false)), 'lines', v_lines);
end $$;
-- the same in a few words for a list: "" means good to go
create function app.sale_ready_short(s app.sale) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('good', (r ->> 'good')::boolean, 'missing', (select coalesce(jsonb_agg(l ->> 'label'), '[]') from jsonb_array_elements(r -> 'lines') l where not (l ->> 'done')::boolean and not coalesce((l ->> 'optional')::boolean, false)))
  from app.sale_ready(s) r where r is not null $$;

select pg_temp.patch_fn('app.sale_get(jsonb)'::regprocedure, $$jsonb_build_object('ready_steps', to_jsonb(s.ready_steps),$$, $$jsonb_build_object('ready', app.sale_ready(s), 'ready_steps', to_jsonb(s.ready_steps),$$);
do $$
declare d text := pg_get_functiondef('app.intake_queue(jsonb)'::regprocedure);
begin
  if (length(d) - length(replace(d, 'jsonb_agg(app.sale_row(s) order', ''))) / length('jsonb_agg(app.sale_row(s) order') <> 4 then raise exception 'the four lists of intake_queue were not found'; end if;
  execute replace(d, 'jsonb_agg(app.sale_row(s) order', 'jsonb_agg(app.sale_row(s) || jsonb_build_object(''ready'', app.sale_ready_short(s)) order');
end $$;

-- ---------------------------------------------------------------- 3. inspection records that are missing are chased
insert into app.setting (key, value, label, grp, is_public) values
  ('intake_records_hours', '4', 'Hours after a device is received before its missing test or photos are chased', 'sales', false);
insert into app.notification_type (code, audience, category, label) values ('staff_intake_records', 'staff', 'staff', 'Inspection records missing');

create table app.record_chase (
  sale_id    uuid primary key references app.sale (id) on delete cascade,
  staff_id   uuid references app.staff (id) on delete set null,
  sent       integer not null default 0,
  last_on    date,
  created_at timestamptz not null default now()
);
create index record_chase_staff on app.record_chase (staff_id);
alter table app.record_chase enable row level security;
revoke all on app.record_chase from public, anon, authenticated;

-- what a received sale still misses, in words; null when nothing does. Sold on or sent back: nothing is asked any more. Nor is
-- it for a sale that came in before this rule. Photos are asked for only while they can be added.
create function app.records_missing(s app.sale, p_now timestamptz default now()) returns text
language sql stable security definer set search_path = app, pg_temp as $$
  select nullif(concat_ws(', ',
    case when s.status = 'received' and exists (select 1 from app.sale_device d where d.sale_id = s.id and not d.missing
      and case when app.device_test_needed(d, s) then (app.device_test_run(d.id, 'staff', array['done'])).id is null else d.graded_at is null end) then 'the device test' end,
    case when s.status = 'received' and not exists (select 1 from app.document o where o.sale_id = s.id and o.kind = 'intake_photo') then 'the inspection photos' end,
    case when s.status <> 'received' and exists (select 1 from app.sale_device d where d.sale_id = s.id and not d.missing and d.final_unit_cents is distinct from 0 and d.imei_check = 'pending') then 'the IMEI check' end,
    case when s.status in ('inspected', 'final_offer_accepted', 'paid_out') and exists (select 1 from app.sale_device d where d.sale_id = s.id and not d.missing and d.final_unit_cents is distinct from 0 and d.wipe_method is null) then 'how it was erased' end), '')
  where s.status in ('received', 'inspected', 'final_offer_sent', 'final_offer_accepted', 'paid_out')
    and s.received_at < p_now - make_interval(hours => greatest(app.setting_num('intake_records_hours', 4)::integer, 1)) and s.received_at > p_now - interval '60 days' and s.received_at >= '2026-12-25 05:00Z' $$;

-- Every half hour. Between 9 am and 8 pm the person who did the work hears once a day for two days, then the Admins once a day
-- for a week, then once a week. One To do a sale, which closes by itself. The seller whose ID needs a new picture is
-- reminded after one day and after three.
create function app.intake_followups(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  s app.sale; w app.record_chase; c record; v text; v_who app.staff; v_day date := (p_now at time zone 'America/Toronto')::date; v_awake boolean := extract(hour from p_now at time zone 'America/Toronto') between 9 and 19;
  v_vars jsonb; v_title text; v_lead boolean; n_sent integer := 0; n_ids integer := 0; n_closed integer := 0; k integer;
begin
  perform pg_advisory_xact_lock(hashtext('intake_followups'));
  for w in select r.* from app.record_chase r join app.sale x on x.id = r.sale_id where app.records_missing(x, p_now) is null loop
    delete from app.record_chase where sale_id = w.sale_id;
    update app.todo set done_at = p_now where source = 'sale_records:' || w.sale_id and done_at is null;
    get diagnostics k = row_count; n_closed := n_closed + k;
  end loop;
  for s in select x.* from app.sale x where x.status in ('received', 'inspected', 'final_offer_sent', 'final_offer_accepted', 'paid_out') and x.received_at > p_now - interval '60 days' order by x.received_at loop
    v := app.records_missing(s, p_now);
    continue when v is null;
    -- who did it: the last person on its test, who graded it, who received it
    select t.* into v_who from app.staff t join (
        select r.by_staff as id, 1 as o, r.started_at as at from app.checklist_run r join app.sale_device d on d.id = r.subject_id where r.subject_kind = 'sale_device' and d.sale_id = s.id and r.stage = 'staff'
        union all select d.graded_by, 2, d.graded_at from app.sale_device d where d.sale_id = s.id
        union all select s.received_by, 3, s.received_at) x on x.id = t.id
      where t.active and t.suspended_at is null and t.email not like '%@agents.invalid' order by x.o, x.at desc nulls last limit 1;
    insert into app.record_chase (sale_id, staff_id, created_at) values (s.id, v_who.id, p_now) on conflict (sale_id) do update set staff_id = excluded.staff_id returning * into w;
    -- the bench already has "Inspect BB-..." while the device waits; the To do here is for what was left out afterwards
    if s.status <> 'received' and not exists (select 1 from app.todo where source = 'sale_records:' || s.id and done_at is null) then
      insert into app.todo (title, due, priority, source, kind, role, url, assignee, detail) values ('Complete the records of ' || s.code, v_day, 2, 'sale_records:' || s.id, 'sale', 'intake', '/staff/sales/' || s.id, v_who.id, 'Missing: ' || v || '.');
      perform app.live_bump(array['todos']);
    end if;
    update app.todo set detail = 'Missing: ' || v || '.' where source = 'sale_records:' || s.id and done_at is null and detail is distinct from 'Missing: ' || v || '.';
    v_lead := w.sent >= 2 or v_who.id is null;
    continue when not v_awake or w.last_on = v_day or (w.sent >= 9 and w.last_on > v_day - 7);
    v_title := 'Records missing on ' || s.code || ': ' || v;
    v_vars := app.sale_vars(s) || jsonb_build_object('missing', v, 'person', coalesce(nullif(app.first_name(v_who.name), ''), 'nobody on staff now'));
    if v_lead then perform app.notify_staff('staff_intake_records', array[]::text[], v_vars, v_title, '/staff/sales/' || s.id, 'normal', 'records:' || s.id || ':' || v_day);
    else
      insert into app.alert (staff_id, code, tier, title, url, grp) values (v_who.id, 'staff_intake_records', 'normal', left(v_title, 200), '/staff/sales/' || s.id, 'intake');
      perform app.notify('staff_intake_records', v_who.email, v_vars, 'records:' || s.id || ':' || v_day || ':' || v_who.id);
      perform app.live_bump(array['alerts']);
    end if;
    update app.record_chase set sent = sent + 1, last_on = v_day where sale_id = s.id;
    n_sent := n_sent + 1;
  end loop;
  if v_awake then
    for c in select i.id, i.reason, i.reminded, i.sale_id, i.seller_id, x.email, x.name from app.identity_check i join app.seller x on x.id = i.seller_id
        where i.status = 'rejected' and i.reminded < 2 and i.reviewed_at < p_now - case i.reminded when 0 then interval '1 day' else interval '3 days' end and i.reviewed_at > p_now - interval '30 days'
          and i.reviewed_at >= '2026-12-25 05:00Z' and (i.reminded_at is null or i.reminded_at < p_now - interval '47 hours')
          and x.deleted_at is null and (x.id_verified_until is null or x.id_verified_until <= p_now)
          and not exists (select 1 from app.identity_check n where n.seller_id = i.seller_id and n.created_at > i.created_at)
          and exists (select 1 from app.sale o where o.seller_id = i.seller_id and o.status in ('accepted', 'label_sent', 'dropoff_booked', 'received', 'inspected', 'final_offer_sent', 'final_offer_accepted'))
        for update of i skip locked loop
      -- the sale that still waits for the ID, not one that ended since
      select * into s from app.sale o where o.seller_id = c.seller_id and o.status in ('accepted', 'label_sent', 'dropoff_booked', 'received', 'inspected', 'final_offer_sent', 'final_offer_accepted') order by (o.id = c.sale_id) desc, o.created_at desc limit 1;
      update app.identity_check set reminded = reminded + 1, reminded_at = p_now where id = c.id;
      perform app.notify('seller_identity_rejected', c.email, jsonb_build_object('first_name', app.first_name(c.name), 'reason', coalesce(c.reason, ''), 'sale_id', s.id, 'sale_token', coalesce(s.token, ''), 'sale_code', coalesce(s.code, '')), 'id-again:' || c.id || ':' || c.reminded);
      n_ids := n_ids + 1;
    end loop;
  end if;
  return jsonb_build_object('chased', n_sent, 'closed', n_closed, 'ids', n_ids);
end $$;

revoke all on function app.sale_ready(app.sale), app.sale_ready_short(app.sale), app.records_missing(app.sale, timestamptz), app.intake_followups(timestamptz) from public, anon, authenticated;
grant execute on function app.sale_ready(app.sale), app.sale_ready_short(app.sale), app.records_missing(app.sale, timestamptz), app.intake_followups(timestamptz) to service_role;

update app.schema_marker set version = 128, applied_at = now();
