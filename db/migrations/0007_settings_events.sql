-- BuyBack 0007: settings, site facts, the events core, legal texts and consent.
-- Ported from CarmaCars 0017_events_core, 0013_audit (the audit table itself is the kit's app.audit_log), and the
-- site_settings and legal text tables. Changed: one key and value table instead of one wide row; no car fields.

-- Gaps in the kit templates applied in 0001 to 0006, closed here: an index for every foreign key, and the audit trigger
-- function taken away from browser roles (it is only ever run by the trigger).
create index phone_thread_tagged_brand on app.phone_thread (tagged_brand);
create index phone_call_thread on app.phone_call (thread_id);
create index phone_call_answered_by on app.phone_call (answered_by);
create index phone_call_matched_brand on app.phone_call (matched_brand);
create index phone_message_sent_by on app.phone_message (sent_by);
create index phone_note_thread on app.phone_note (thread_id);
create index phone_note_brand on app.phone_note (brand_id);
create index phone_note_author on app.phone_note (author);
create index phone_note_from_call on app.phone_note (from_call);
create index contact_consent_brand on app.contact_consent (brand_id);
create index contact_consent_email on app.contact_consent (email, brand_id, channel, at desc);
create index visitor_signal_brand on app.visitor_signal (brand_id);
revoke all on function app.audit_log_no_change() from public, anon, authenticated;

-- Settings: every price rule, limit and piece of wording an Admin may change. Never constants in code.
create table app.setting (
  key        text primary key check (key ~ '^[a-z][a-z0-9_]{1,59}$'),
  value      jsonb not null,
  label      text not null,
  grp        text not null,
  is_public  boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references app.staff (id) on delete set null
);
create index setting_updated_by on app.setting (updated_by);

create function app.setting_num(p_key text, p_default numeric) returns numeric
language sql stable security definer set search_path = app as $$
  select coalesce((select case when jsonb_typeof(value) = 'number' then (value #>> '{}')::numeric end from app.setting where key = p_key), p_default) $$;
create function app.setting_text(p_key text, p_default text) returns text
language sql stable security definer set search_path = app as $$
  select coalesce((select case when jsonb_typeof(value) = 'string' then value #>> '{}' end from app.setting where key = p_key), p_default) $$;
create function app.setting_bool(p_key text, p_default boolean) returns boolean
language sql stable security definer set search_path = app as $$
  select coalesce((select case when jsonb_typeof(value) = 'boolean' then (value #>> '{}')::boolean end from app.setting where key = p_key), p_default) $$;

-- Events core: one append-only log of what happened to what. Rules and jobs read it; nothing personal is stored in it.
create table app.event (
  id           bigint generated always as identity primary key,
  at           timestamptz not null default now(),
  kind         text not null check (kind ~ '^[a-z][a-z0-9_.]{1,59}$'),
  subject_kind text,
  subject_id   text,
  actor        text not null default 'system',
  detail       jsonb not null default '{}'::jsonb
);
create index event_at on app.event (at desc);
create index event_subject on app.event (subject_kind, subject_id, at desc);
create function app.event_no_change() returns trigger language plpgsql as $$ begin raise exception 'Events cannot be changed.'; end $$;
create trigger event_no_update before update or delete on app.event for each row execute function app.event_no_change();

-- Record an event; with a summary it also shows in the activity feed. Summaries never carry an email address or a number.
create function app.emit(p_kind text, p_subject_kind text, p_subject_id text, p_detail jsonb default '{}'::jsonb, p_summary text default null, p_url text default null) returns void
language plpgsql security definer set search_path = app as $$
declare v_actor text := coalesce(nullif(current_setting('app.staff_id', true), ''), 'system');
begin
  insert into app.event (kind, subject_kind, subject_id, actor, detail) values (p_kind, p_subject_kind, p_subject_id, v_actor, coalesce(p_detail, '{}'::jsonb));
  if p_summary is not null then
    insert into app.activity (kind, summary, url, actor) values (p_kind, left(p_summary, 300), p_url, v_actor);
    perform app.live_bump(array['activity']);
  end if;
end $$;

-- The acting staff member inside a door call (set by app.door), or null.
create function app.staff_now() returns uuid language sql stable set search_path = app as $$
  select nullif(current_setting('app.staff_id', true), '')::uuid $$;
create function app.role_now() returns text language sql stable set search_path = app as $$
  select nullif(current_setting('app.staff_role', true), '') $$;

-- Read and change settings (through the door; a change is in the audit log with the old and new value).
create function app.settings_list(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('key', key, 'value', value, 'label', label, 'grp', grp, 'is_public', is_public, 'updated_at', updated_at) order by grp, key), '[]'::jsonb)
  from app.setting where (p ->> 'grp') is null or grp = p ->> 'grp' $$;
create function app.setting_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_old jsonb; v_new jsonb := p -> 'value';
begin
  select value into v_old from app.setting where key = p ->> 'key';
  if v_old is null then raise exception 'That setting does not exist.' using errcode = 'P0001'; end if;
  if v_new is null or jsonb_typeof(v_new) <> jsonb_typeof(v_old) then raise exception 'That value is the wrong kind for this setting.' using errcode = 'P0001'; end if;
  if jsonb_typeof(v_new) = 'number' and (v_new #>> '{}')::numeric < 0 then raise exception 'The value cannot be below zero.' using errcode = 'P0001'; end if;
  update app.setting set value = v_new, updated_at = now(), updated_by = app.staff_now() where key = p ->> 'key';
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.staff_now()::text, 'system'), 'setting_set', p ->> 'key', jsonb_build_object('old', v_old, 'new', v_new));
  perform app.emit('setting.changed', 'setting', p ->> 'key', '{}'::jsonb, 'Setting changed: ' || (select label from app.setting where key = p ->> 'key'), '/admin/settings');
  perform app.live_bump(array['settings']);
  return jsonb_build_object('ok', true);
end $$;

-- Site facts the public pages show: the public settings as one object.
create function app.public_site() returns jsonb
language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from app.setting where is_public $$;

insert into app.setting (key, value, label, grp, is_public) values
  ('site_name', '"BuyBack Program"', 'Business name', 'site', true),
  ('site_email', '"sales@buybackprogram.ca"', 'Public email address', 'site', true),
  ('site_phone', '"+16475753377"', 'Public phone number (the shared line), E.164', 'site', true),
  ('site_whatsapp', '"16475753377"', 'WhatsApp number, digits only (empty hides the button)', 'site', true),
  ('site_area', '"Toronto and the GTA"', 'Service area line', 'site', true),
  ('company_address', '""', 'Mailing address (shown in email footers once set)', 'site', true),
  ('reply_time_text', '"within 2 hours"', 'Reply-time promise shown in copy and emails', 'site', true),
  ('payout_time_text', '"within one business day of you accepting the final offer"', 'Payout-time promise shown in copy', 'site', true),
  ('payout_methods_text', '"Interac e-Transfer"', 'Payout methods named in copy', 'site', true),
  ('stats_devices_bought', '0', 'Home stat: devices bought (hidden while 0)', 'site', true),
  ('stats_sellers_paid', '0', 'Home stat: sellers paid (hidden while 0)', 'site', true),
  ('dropoff_enabled', 'true', 'Offer drop-off as a route', 'site', true),
  ('dropoff_area_text', '"Ontario (the address is sent with your offer)"', 'Where drop-off happens', 'site', true),
  ('first_reply_minutes', '120', 'First reply target for a new lead, minutes', 'leads', false),
  ('lead_unassigned_minutes', '10', 'Minutes before an unclaimed lead raises an alert', 'leads', false),
  ('lead_claim_minutes', '30', 'Minutes a claim holds without a first reply before the lead returns to the pool', 'leads', false),
  ('lead_hold_minutes', '10', 'Minutes a lead is held for the person on a call with it', 'leads', false),
  ('email_daily_cap', '500', 'Emails a day through the main provider', 'email', false),
  ('email_ses_enabled', 'true', 'Send through Amazon SES', 'email', false),
  ('quiet_from_hour', '21', 'Marketing quiet hours start (Toronto hour)', 'email', false),
  ('quiet_until_hour', '8', 'Marketing quiet hours end (Toronto hour)', 'email', false),
  ('careers_feed_url', '"https://almash.ca/api/careers/roles?business=buyback"', 'Central careers feed for this business', 'careers', false),
  ('careers_apply_url', '"https://almash.ca/careers/apply"', 'Central application page', 'careers', true),
  ('blog_feed_url', '"https://almash.ca/api/blogs?source=buybackprogram"', 'Blog feed', 'site', false);

-- Legal texts, versioned. The site shows the newest approved version, or the newest draft marked as a draft.
create table app.legal_text (
  code        text not null check (code in ('privacy', 'terms')),
  version     integer not null check (version > 0),
  title       text not null,
  body_md     text not null,
  status      text not null default 'draft' check (status in ('draft', 'approved')),
  created_at  timestamptz not null default now(),
  approved_at timestamptz,
  approved_by uuid references app.staff (id) on delete set null,
  primary key (code, version)
);
create index legal_text_approved_by on app.legal_text (approved_by);
create function app.public_legal(p_code text) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object('code', code, 'version', version, 'title', title, 'body_md', body_md, 'status', status, 'updated_at', coalesce(approved_at, created_at))
  from app.legal_text where code = p_code order by (status = 'approved') desc, version desc limit 1 $$;
create function app.legal_list(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('code', code, 'version', version, 'title', title, 'status', status, 'created_at', created_at, 'approved_at', approved_at, 'body_md', body_md) order by code, version desc), '[]'::jsonb) from app.legal_text $$;
create function app.legal_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v integer;
begin
  if coalesce(length(p ->> 'body_md'), 0) < 200 then raise exception 'The text is too short to publish.' using errcode = 'P0001'; end if;
  select coalesce(max(version), 0) + 1 into v from app.legal_text where code = p ->> 'code';
  insert into app.legal_text (code, version, title, body_md) values (p ->> 'code', v, coalesce(nullif(p ->> 'title', ''), initcap(p ->> 'code')), p ->> 'body_md');
  return jsonb_build_object('ok', true, 'version', v);
end $$;
create function app.legal_approve(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  update app.legal_text set status = 'approved', approved_at = now(), approved_by = app.staff_now() where code = p ->> 'code' and version = (p ->> 'version')::integer and status = 'draft';
  if not found then raise exception 'That version is not a draft.' using errcode = 'P0001'; end if;
  perform app.emit('legal.approved', 'legal', p ->> 'code', jsonb_build_object('version', p -> 'version'), 'Legal text approved: ' || (p ->> 'code'), '/admin/settings');
  return jsonb_build_object('ok', true);
end $$;

insert into app.legal_text (code, version, title, body_md) values
('privacy', 1, 'Privacy policy', $md$
## What this covers

This policy explains what BuyBack Program collects when you use buybackprogram.ca, why, and what you can ask us to do with it. BuyBack Program buys used phones, tablets and laptops in Canada.

## What we collect

- **What you send us.** Your name, email address, phone number, the device you want to sell, its condition, and any message or photos you add to a form.
- **How the site is used.** Pages viewed, the buttons used on the estimator, the site that sent you here and the type of device you browse with. We keep this ourselves. We do not load advertising trackers and we do not sell or share it.
- **Messages.** Emails, texts and calls between you and us about your request.

## Why we collect it

- To give you a quote and an offer, and to buy your device.
- To answer your questions and keep a record of what was agreed.
- To keep the site working and safe (spam and abuse checks).
- To send you offers by email, only when the law allows it. Every such email has an unsubscribe link that works in one click.

## Who sees it

Our staff who handle your request. Service providers that run our email, hosting and phone line, under contract and only for that work. We share information when the law requires it.

## How long we keep it

Requests that do not become a sale are kept for 24 months, then deleted. Records of a sale are kept as long as tax and consumer law require.

## Your choices

You can ask for a copy of your information, ask us to correct it, or ask us to delete it. You can withdraw consent to marketing at any time. Write to privacy@buybackprogram.ca.

## Cookies

We use one first-party cookie to remember your quote and your privacy choice, and a second one for visit statistics that you can switch off in the cookie notice.

## Changes

We post changes on this page with the date.
$md$),
('terms', 1, 'Terms of use', $md$
## About these terms

These terms apply when you use buybackprogram.ca and when you ask BuyBack Program for a quote. A sale of a device is covered by the offer and the bill of sale you accept at that time.

## Quotes and offers

- The estimator shows a quote based on your answers and our current price table. A quote is held for the number of days shown with it.
- A quote is not a final offer. We confirm the offer after we inspect the device.
- If the inspected condition differs from your answers, we send a revised offer. You can accept it, or have the device returned to you at no cost.

## What you confirm when you sell

- You own the device or have the right to sell it.
- The device is not reported lost or stolen and is not under a payment plan that blocks its sale.
- You have signed out of your accounts and switched off any activation lock, or you will do so when we ask.

## Devices we buy

Phones, tablets and laptops listed in the estimator. We may decline any device.

## Your information

Our privacy policy explains what we collect and why.

## Liability

We take care with every device we receive. To the extent the law allows, our liability for a device in our care is limited to the offer amount for that device.

## Law

These terms follow the laws of Ontario and of Canada.

## Contact

Write to sales@buybackprogram.ca.
$md$);

do $$
declare t text;
begin
  foreach t in array array['setting', 'event', 'legal_text'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;
revoke all on function app.setting_num(text, numeric), app.setting_text(text, text), app.setting_bool(text, boolean), app.emit(text, text, text, jsonb, text, text),
  app.staff_now(), app.role_now(), app.settings_list(jsonb), app.setting_set(jsonb), app.public_site(), app.public_legal(text), app.legal_list(jsonb), app.legal_save(jsonb), app.legal_approve(jsonb), app.event_no_change()
  from public, anon, authenticated;
grant execute on function app.public_site(), app.public_legal(text), app.setting_num(text, numeric), app.setting_text(text, text), app.setting_bool(text, boolean) to service_role;
update app.schema_marker set version = 7, applied_at = now();
