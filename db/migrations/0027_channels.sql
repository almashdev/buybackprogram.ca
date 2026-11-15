-- Release 2.4: how a seller hears from us. Every seller notice goes by email (the default, always) and also lands in the
-- seller's account as an in-app notice. A notice marked urgent (money waiting on an answer, an offer about to lapse, an ID
-- or payout problem, a security change) is also sent as a text, when the setting allows it, the seller has a mobile
-- number on file and has not replied STOP. Texts leave through the hub's shared line like every other text, so like
-- every other text they never name the business and are signed with a person's first name: the sale's owner when
-- there is one, else the signer set in Settings.

alter table app.notification_type
  add column urgent       boolean not null default false,
  add column notice_title text check (notice_title is null or length(notice_title) between 3 and 80),
  add column notice_body  text check (notice_body is null or length(notice_body) between 3 and 300),
  add column notice_link  text check (notice_link is null or notice_link ~ '^/[a-z0-9/{}_-]*$'),
  add column text_body    text check (text_body is null or length(text_body) between 10 and 300);
alter table app.notification_type add constraint notification_type_text_urgent check (text_body is null or urgent);
alter table app.notification_type add constraint notification_type_text_unbranded check (text_body is null or text_body !~* 'buyback');

insert into app.setting (key, value, label, grp, is_public) values
  ('notify_text_urgent', 'true', 'Text the seller as well as emailing, for urgent notices only (offer about to lapse, final offer, ID or payout problem, security)', 'sales', false),
  ('notify_texts_per_day', '3', 'Most automatic texts one seller gets in a day', 'sales', false),
  ('notify_text_signer', '"Sales team"', 'How an automatic text is signed when the sale has no owner (never the business name)', 'sales', false);

-- In-app notices: what the seller sees under "Updates" in their account, newest first, with an unread count.
create table app.seller_notice (
  id         uuid primary key default gen_random_uuid(),
  seller_id  uuid not null references app.seller (id) on delete cascade,
  code       text not null references app.notification_type (code),
  title      text not null,
  body       text not null,
  link       text,
  urgent     boolean not null default false,
  dedupe_key text unique,
  created_at timestamptz not null default now(),
  read_at    timestamptz
);
create index seller_notice_seller on app.seller_notice (seller_id, created_at desc);
create index seller_notice_code on app.seller_notice (code);
alter table app.seller_notice enable row level security;
revoke all on app.seller_notice from public, anon, authenticated;

-- The outbox records which notice an automatic text came from.
alter table app.text_outbox add column code text references app.notification_type (code);
create index text_outbox_code on app.text_outbox (code);

-- {name} placeholders filled from the email's own values; a value that is missing leaves nothing behind.
create function app.fill(p_tpl text, p_vars jsonb) returns text
language plpgsql immutable set search_path = app, pg_temp as $$
declare v text := p_tpl; k text; x text;
begin
  if v is null then return null; end if;
  for k, x in select key, value from jsonb_each_text(coalesce(p_vars, '{}'::jsonb)) loop
    v := replace(v, '{' || k || '}', coalesce(x, ''));
  end loop;
  return regexp_replace(regexp_replace(v, '\{[a-z_]+\}', '', 'g'), '\s{2,}', ' ', 'g');
end $$;

-- A seller may get a text unless their latest word on texts, for any business on the shared line, was STOP.
create function app.text_allowed(p_phone text) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select p_phone ~ '^\+[0-9]{8,15}$' and coalesce((select status <> 'withdrawn' from app.contact_consent where phone = p_phone and channel = 'text' order by at desc, id desc limit 1), true) $$;

create or replace function app.notify(p_code text, p_to text, p_vars jsonb, p_dedupe text default null) returns uuid
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_type app.notification_type; v_id uuid; v_to text := lower(trim(p_to)); v_seller app.seller; v_vars jsonb := coalesce(p_vars, '{}'::jsonb); v_phone text; v_sale app.sale; v_sign text;
begin
  select * into v_type from app.notification_type where code = p_code;
  if v_type.code is null then raise exception 'Unknown email %', p_code; end if;
  if not v_type.enabled or v_to is null or v_to = '' then return null; end if;
  -- 1. email, always (the outbox guard still decides suppression by category)
  insert into app.notification_outbox (to_address, subject, html, body_text, category, code, vars, dedupe_key, unsubscribe_url)
  values (v_to, '', '', '', v_type.category, p_code, v_vars, p_dedupe, case when v_type.category = 'marketing' then 'https://buybackprogram.ca/unsubscribe/pending' end)
  on conflict (dedupe_key) do nothing returning id into v_id;
  if v_type.audience <> 'seller' or v_type.category <> 'transactional' then return v_id; end if;
  -- a repeat of the same notice (same dedupe key) adds nothing anywhere
  if v_id is null and p_dedupe is not null then return null; end if;
  select * into v_seller from app.seller where email = v_to and deleted_at is null;
  -- 2. in-app, when the person has an account to show it in
  if v_seller.id is not null and v_type.notice_title is not null then
    insert into app.seller_notice (seller_id, code, title, body, link, urgent, dedupe_key)
    values (v_seller.id, p_code, left(app.fill(v_type.notice_title, v_vars), 80), left(app.fill(v_type.notice_body, v_vars), 300),
      case when v_type.notice_link like '%{sale_id}%' and v_vars ->> 'sale_id' is null then '/account' else app.fill(v_type.notice_link, v_vars) end, v_type.urgent, p_dedupe)
    on conflict (dedupe_key) do nothing;
  end if;
  -- 3. text, urgent notices only
  if v_type.urgent and v_type.text_body is not null and app.setting_bool('notify_text_urgent', true) then
    v_phone := coalesce(v_seller.phone, nullif(v_vars ->> 'phone', ''));
    if app.text_allowed(v_phone)
       and (select count(*) from app.text_outbox where to_phone = v_phone and code is not null and created_at > now() - interval '1 day') < app.setting_num('notify_texts_per_day', 3) then
      select * into v_sale from app.sale where id = nullif(v_vars ->> 'sale_id', '')::uuid;
      v_sign := coalesce((select app.first_name(name) from app.staff where id = v_sale.owner_id and active and nullif(trim(name), '') is not null), nullif(app.setting_text('notify_text_signer', ''), ''), 'Sales team');
      insert into app.text_outbox (to_phone, body, staff_id, staff_name, sale_id, code)
      values (v_phone, left(app.fill(v_type.text_body, v_vars), 300) || ' - ' || v_sign, v_sale.owner_id, v_sign, v_sale.id, p_code);
    end if;
  end if;
  return v_id;
end $$;
revoke all on function app.notify(text, text, jsonb, text), app.fill(text, jsonb), app.text_allowed(text) from public, anon, authenticated, service_role;

-- What each seller notice says in the account, and the text for the urgent ones. Plain words, the seller's first name
-- left to the email; a text carries the one fact and points to the email, with no business name or web address.
update app.notification_type t set notice_title = v.title, notice_body = v.body, notice_link = v.link, urgent = v.urgent, text_body = v.txt
from (values
  ('sell_request_received', 'We got your sell request', 'Your quote for {device_name} is saved. We will send a firm offer shortly.', '/account', false, null),
  ('bulk_enquiry_received', 'We got your business enquiry', 'A member of our team will reply with pricing for your devices.', '/account', false, null),
  ('contact_received', 'We got your message', 'Thanks for writing. We reply within one business day.', '/account', false, null),
  ('offer_ready', 'Your offer is ready', '{offer_price} for your {device_name}. The offer is good until {offer_valid_until}.', '/account/sales/{sale_id}', false, null),
  ('offer_reminder', 'Your offer ends soon', '{offer_price} for your {device_name} is held until {offer_valid_until}. Accept it to lock in the price.', '/account/sales/{sale_id}', true,
     'Your {offer_price} offer for your {device_name} ends {offer_valid_until}. You can accept it from the link in our email.'),
  ('offer_expired', 'Your offer has ended', 'The offer for your {device_name} has ended. Ask us for a fresh one any time.', '/account/sales/{sale_id}', false, null),
  ('offer_withdrawn', 'Your offer was withdrawn', 'The offer for your {device_name} was withdrawn. {reason}', '/account/sales/{sale_id}', false, null),
  ('bill_of_sale_ready', 'Sign your bill of sale', 'One page to sign for your {device_name}, then we send the next step.', '/account/sales/{sale_id}', false, null),
  ('bill_of_sale_signed', 'Bill of sale signed', 'Your signed bill of sale for {device_name} is saved in your account.', '/account/sales/{sale_id}', false, null),
  ('device_label_ready', 'Your prepaid label is ready', 'Print the label for your {device_name} and drop the box at any {carrier} location.', '/account/sales/{sale_id}', false, null),
  ('device_dropoff_booked', 'Drop-off booked', 'We expect your {device_name} on {dropoff_time}.', '/account/sales/{sale_id}', false, null),
  ('device_received', 'We have your device', 'Your {device_name} arrived. We check it next and tell you the result.', '/account/sales/{sale_id}', false, null),
  ('device_inspected_ok', 'Inspection passed', 'Your {device_name} matches the quote. Your payout of {final_price} is on its way.', '/account/sales/{sale_id}', false, null),
  ('final_offer_ready', 'Your final offer needs an answer', 'After inspection we can pay {final_price} for your {device_name}. Accept it or ask for the device back by {answer_by}.', '/account/sales/{sale_id}', true,
     'After checking your {device_name} we can pay {final_price}. Please accept it or ask for it back by {answer_by}. The details are in our email.'),
  ('final_offer_reminder', 'Your final offer is still waiting', 'Answer by {answer_by}: accept {final_price} or ask for your {device_name} back.', '/account/sales/{sale_id}', true,
     'Reminder: your final offer of {final_price} for your {device_name} needs an answer by {answer_by}. The link is in our email.'),
  ('device_return_started', 'Your device is coming back', 'We are sending your {device_name} back to you at no cost.', '/account/sales/{sale_id}', false, null),
  ('device_returned', 'Your device is on its way back', 'Your {device_name} is on its way. Tracking: {return_tracking}.', '/account/sales/{sale_id}', false, null),
  ('payout_sent', 'You have been paid', '{amount} was sent for your {device_name}.', '/account/sales/{sale_id}', false, null),
  ('payout_failed', 'Your payout could not be sent', 'We could not send {amount} for your {device_name}. Check your payout details so we can try again.', '/account/profile', true,
     'We could not send your {amount} payout. Please check the payout details in your account so we can try again.'),
  ('seller_identity_needed', 'Add a photo of your ID', 'We check ID once before the first payout. Add a photo from your sale page.', '/account/sales/{sale_id}', true,
     'To pay you for your {device_name} we need one photo of your ID. Our email has the link to add it.'),
  ('seller_identity_approved', 'Your ID is approved', 'Thanks. Nothing more is needed for your payouts.', '/account', false, null),
  ('seller_identity_rejected', 'Your ID photo was not accepted', 'Please add a new photo of your ID so we can pay you.', '/account', true,
     'Your ID photo could not be accepted. Please add a new one from the link in our email so we can pay you.'),
  ('seller_staff_message', 'New message about your sale', '{staff_first_name} wrote about your {device_name}.', '/account/sales/{sale_id}', false, null),
  ('seller_account_created', 'Welcome to your account', 'Your sales, signed papers and payouts are all here.', '/account', false, null),
  ('account_security_notice', 'Security change on your account', '{what}. If this was not you, reset your password now.', '/account/profile', true,
     'Security notice: {what}. If this was not you, reply to this text and we will help right away.')
) as v(code, title, body, link, urgent, txt)
where t.code = v.code;

-- The seller's updates, newest first, with the unread count; opening the list marks them read.
create function app.seller_notices(p_seller uuid, p_limit integer default 30) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('unread', (select count(*) from app.seller_notice where seller_id = p_seller and read_at is null),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'title', n.title, 'body', n.body, 'link', n.link, 'urgent', n.urgent, 'at', n.created_at, 'read', n.read_at is not null) order by n.created_at desc), '[]'::jsonb)
      from (select * from app.seller_notice where seller_id = p_seller order by created_at desc limit least(greatest(p_limit, 1), 100)) n)) $$;
create function app.seller_notices_read(p_seller uuid) returns integer
language sql security definer set search_path = app, pg_temp as $$
  with u as (update app.seller_notice set read_at = now() where seller_id = p_seller and read_at is null returning 1) select count(*)::integer from u $$;
revoke all on function app.seller_notices(uuid, integer), app.seller_notices_read(uuid) from public, anon, authenticated;
grant execute on function app.seller_notices(uuid, integer), app.seller_notices_read(uuid) to service_role;

-- Notices are kept for the same time as the rest of a closed sale's messages, then purged nightly.
insert into app.setting (key, value, label, grp, is_public) values ('notice_keep_days', '365', 'Days a seller''s in-app updates are kept', 'sales', false);
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('app.purge_small()'::regprocedure,
  $o$  delete from app.text_outbox where created_at < now() - interval '13 months';$o$,
  $n$  delete from app.text_outbox where created_at < now() - interval '13 months';
  delete from app.seller_notice where created_at < now() - make_interval(days => app.setting_num('notice_keep_days', 365)::integer);$n$);

update app.schema_marker set version = 27, applied_at = now();
