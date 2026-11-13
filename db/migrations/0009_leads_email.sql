-- BuyBack 0009: lead capture, the Sales lead list, claims with timers, and the email catalogue on the outbox.
-- Ported from CarmaCars 0090_contact_capture, 0016_request_to_book (request part), 0950_r35y_sales_leads,
-- 1153_r35g_unassigned_lead_alerts, 1506_r35c_lead_intent (rules), 2320_r37_cs_lead_hold, 2321_r37_calls_first,
-- 0601_outbox_stale and the notification catalogue. Changed: a request is a sell request (device, storage, condition,
-- route) or a bulk enquiry; value is what we would pay; no address is asked; consent is recorded for BuyBack only.

-- ---------------------------------------------------------------- email catalogue and outbox
create table app.notification_type (
  code     text primary key check (code ~ '^[a-z][a-z0-9_]{2,59}$'),
  audience text not null check (audience in ('seller', 'staff')),
  category text not null check (category in ('transactional', 'marketing', 'staff')),
  label    text not null,
  enabled  boolean not null default true
);
insert into app.notification_type (code, audience, category, label) values
  ('sell_request_received', 'seller', 'transactional', 'Sell request received (with the quote)'),
  ('sell_continue_request', 'seller', 'transactional', 'Saved quote: finish your sell request'),
  ('account_sign_in_link', 'seller', 'transactional', 'Link to the request page'),
  ('bulk_enquiry_received', 'seller', 'transactional', 'Bulk enquiry received'),
  ('contact_received', 'seller', 'transactional', 'Contact message received'),
  ('staff_sell_request_new', 'staff', 'staff', 'Staff: new sell request'),
  ('staff_bulk_enquiry_new', 'staff', 'staff', 'Staff: new bulk enquiry'),
  ('staff_contact_new', 'staff', 'staff', 'Staff: new contact message'),
  ('staff_sell_request_waiting', 'staff', 'staff', 'Staff: a lead is still unclaimed'),
  ('staff_site_alert', 'staff', 'staff', 'Staff: a site check is failing'),
  ('staff_site_recovered', 'staff', 'staff', 'Staff: a site check recovered'),
  ('staff_job_failed', 'staff', 'staff', 'Staff: a scheduled job failed');

-- The outbox row now names its template and values; the server renders it in the brand theme, then sends it.
alter table app.notification_outbox
  add column code text references app.notification_type (code),
  add column vars jsonb not null default '{}'::jsonb,
  add column rendered_at timestamptz,
  add column dedupe_key text unique,
  add column from_address text,
  add column reply_to text;
create index notification_outbox_code on app.notification_outbox (code);
create index notification_outbox_unrendered on app.notification_outbox (created_at) where rendered_at is null and status = 'queued';

-- Queue one email. A switched-off type, a suppressed address or a repeated dedupe key sends nothing.
create function app.notify(p_code text, p_to text, p_vars jsonb, p_dedupe text default null) returns uuid
language plpgsql security definer set search_path = app as $$
declare v_type app.notification_type; v_id uuid; v_to text := lower(trim(p_to));
begin
  select * into v_type from app.notification_type where code = p_code;
  if v_type.code is null then raise exception 'Unknown email %', p_code; end if;
  if not v_type.enabled or v_to is null or v_to = '' then return null; end if;
  insert into app.notification_outbox (to_address, subject, html, body_text, category, code, vars, dedupe_key, status)
  values (v_to, '', '', '', v_type.category, p_code, coalesce(p_vars, '{}'::jsonb), p_dedupe,
    case when exists (select 1 from app.email_suppression where address = v_to) then 'suppressed' else 'queued' end)
  on conflict (dedupe_key) do nothing returning id into v_id;
  return v_id;
end $$;

-- Tell staff: an in-app alert and an email for every active member whose role is listed (admins always).
create function app.notify_staff(p_code text, p_roles text[], p_vars jsonb, p_title text, p_url text, p_tier text default 'normal', p_dedupe text default null) returns void
language plpgsql security definer set search_path = app as $$
declare s record;
begin
  for s in select id, email from app.staff where active and (role = any (p_roles) or role = 'admin' or owner) loop
    insert into app.alert (staff_id, code, tier, title, url, grp) values (s.id, p_code, p_tier, left(p_title, 200), p_url, split_part(p_code, '_', 2));
    perform app.notify(p_code, s.email, p_vars, case when p_dedupe is null then null else p_dedupe || ':' || s.id end);
  end loop;
  perform app.live_bump(array['alerts']);
end $$;

-- The sender's side (the minute tick, service role).
create function app.outbox_unrendered(p_limit integer) returns jsonb
language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'code', code, 'vars', vars, 'to', to_address, 'category', category)), '[]'::jsonb)
  from (select * from app.notification_outbox where rendered_at is null and status = 'queued' and code is not null order by created_at limit least(p_limit, 200)) o $$;
create function app.outbox_rendered(p jsonb) returns void
language sql security definer set search_path = app as $$
  update app.notification_outbox set subject = p ->> 'subject', html = p ->> 'html', body_text = p ->> 'text', from_address = p ->> 'from', reply_to = p ->> 'reply_to',
    unsubscribe_url = p ->> 'unsubscribe_url', rendered_at = now() where id = (p ->> 'id')::uuid and rendered_at is null $$;
create function app.outbox_due(p_limit integer) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'to', to_address, 'subject', subject, 'html', html, 'text', body_text, 'category', category, 'attempts', attempts,
        'unsubscribeUrl', unsubscribe_url, 'replyTo', reply_to, 'from', from_address)), '[]'::jsonb)
      from (select * from app.notification_outbox where status = 'queued' and rendered_at is not null and send_after <= now() order by send_after limit least(p_limit, 100)) o),
    'suppressed', (select coalesce(jsonb_agg(address), '[]'::jsonb) from app.email_suppression where address in (select to_address from app.notification_outbox where status = 'queued')),
    'sent_today', (select jsonb_build_object('ses', count(*) filter (where provider in ('ses', 'cloudflare')), 'resend', count(*) filter (where provider = 'resend'))
      from app.notification_outbox where sent_at >= date_trunc('day', now() at time zone 'America/Toronto') at time zone 'America/Toronto'),
    'daily_cap', app.setting_num('email_daily_cap', 500), 'ses_enabled', app.setting_bool('email_ses_enabled', true),
    'quiet_from', app.setting_num('quiet_from_hour', 21), 'quiet_until', app.setting_num('quiet_until_hour', 8)) $$;
-- Outcomes: [{ id, status: sent|failed|retry|suppressed, provider, message_id, error, retry_in_ms }]
create function app.outbox_result(p jsonb) returns void
language plpgsql security definer set search_path = app as $$
declare r jsonb;
begin
  for r in select * from jsonb_array_elements(p) loop
    update app.notification_outbox set
      status = case r ->> 'status' when 'sent' then 'sent' when 'failed' then 'failed' when 'suppressed' then 'suppressed' else 'queued' end,
      attempts = attempts + case when r ->> 'status' in ('sent', 'failed', 'retry') then 1 else 0 end,
      provider = coalesce(r ->> 'provider', provider), message_id = coalesce(r ->> 'message_id', message_id), last_error = left(r ->> 'error', 300),
      sent_at = case when r ->> 'status' = 'sent' then now() else sent_at end,
      send_after = case when r ->> 'status' = 'retry' then now() + make_interval(secs => coalesce((r ->> 'retry_in_ms')::numeric, 60000) / 1000.0) else send_after end
    where id = (r ->> 'id')::uuid;
  end loop;
end $$;
-- A hard bounce or a complaint (the SES webhook): the address gets no more email of any kind.
create function app.email_suppress(p_address text, p_reason text) returns void
language plpgsql security definer set search_path = app as $$
begin
  insert into app.email_suppression (address, reason) values (lower(trim(p_address)), p_reason) on conflict (address) do nothing;
  update app.notification_outbox set status = 'suppressed' where to_address = lower(trim(p_address)) and status = 'queued';
  perform app.emit('email.suppressed', 'email', null, jsonb_build_object('reason', p_reason), 'An email address was suppressed after a ' || p_reason, '/admin/health');
end $$;
-- One-click unsubscribe: BuyBack marketing email only. Transactional email about a request still goes.
create function app.unsubscribe_email(p_address text) returns void
language sql security definer set search_path = app as $$
  insert into app.contact_consent (email, brand_id, channel, status, basis) values (lower(trim(p_address)), 'buyback', 'email', 'withdrawn', 'express') $$;
create function app.may_market_email(p_address text) returns boolean
language sql stable security definer set search_path = app as $$
  select coalesce((select status = 'granted' and (basis = 'express' or at > now() - interval '6 months')
    from app.contact_consent where email = lower(trim(p_address)) and brand_id = 'buyback' and channel = 'email' order by at desc, id desc limit 1), false)
    and not exists (select 1 from app.email_suppression where address = lower(trim(p_address))) $$;

-- ---------------------------------------------------------------- leads
alter table app.lead drop constraint lead_status_check;
alter table app.lead add constraint lead_status_check check (status in ('new', 'contacted', 'qualified', 'quoted', 'won', 'lost', 'spam'));
alter table app.lead
  add column kind text not null default 'contact' check (kind in ('sell', 'bulk', 'contact', 'ask_us', 'call')),
  add column form text not null default 'contact',
  add column token text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') unique,
  add column quote_id uuid references app.quote (id) on delete set null,
  add column device jsonb not null default '{}'::jsonb,
  add column company text,
  add column heard_from text,
  add column consent_marketing boolean not null default false,
  add column utm jsonb not null default '{}'::jsonb,
  add column referrer text,
  add column value_cents integer,
  add column intent_score integer not null default 0,
  add column intent_level text not null default 'cold' check (intent_level in ('cold', 'warm', 'hot')),
  add column claimed_at timestamptz,
  add column first_reply_due_at timestamptz,
  add column first_reply_at timestamptz,
  add column last_contact_at timestamptz,
  add column next_step text,
  add column outcome_reason text,
  add column closed_at timestamptz,
  add column hold_until timestamptz,
  add column hold_by uuid references app.staff (id) on delete set null,
  add column unassigned_alerted_at timestamptz,
  add column unanswered_todo_at timestamptz,
  add column dedupe_key text unique,
  add column updated_at timestamptz not null default now();
create index lead_quote on app.lead (quote_id);
create index lead_owner on app.lead (owner_id, status);
create index lead_hold_by on app.lead (hold_by);
create index lead_phone on app.lead (phone) where phone is not null;
create index lead_email on app.lead (email) where email is not null;
alter table app.quote add column contact_email text, add column continue_sent_at timestamptz;

create table app.lead_note (
  id      uuid primary key default gen_random_uuid(),
  lead_id uuid not null references app.lead (id) on delete cascade,
  body    text not null check (length(body) between 1 and 2000),
  kind    text not null default 'note' check (kind in ('note', 'call', 'email', 'text', 'status')),
  author  uuid references app.staff (id) on delete set null,
  at      timestamptz not null default now()
);
create index lead_note_lead on app.lead_note (lead_id, at desc);
create index lead_note_author on app.lead_note (author);

create function app.mask_phone(p text) returns text language sql immutable set search_path = app as $$
  select case when p is null then null else left(p, 2) || ' ••• ••• ' || right(p, 4) end $$;
create function app.money(p_cents integer) returns text language sql immutable set search_path = app as $$
  select case when p_cents is null then null else '$' || to_char(p_cents / 100, 'FM999,999,990') end $$;

-- Intent, rules only: device value, condition, whether the quote was reached, return visits, a phone number given.
create function app.lead_intent_rules(p_kind text, p_value integer, p_condition text, p_has_quote boolean, p_visits integer, p_has_phone boolean) returns integer
language sql immutable set search_path = app as $$
  select least(100,
    case p_kind when 'bulk' then 45 when 'sell' then 30 when 'ask_us' then 20 else 5 end
    + case when p_has_quote then 20 else 0 end
    + case when coalesce(p_value, 0) >= 50000 then 15 when coalesce(p_value, 0) >= 20000 then 8 else 0 end
    + case when p_condition in ('like-new', 'good') then 5 else 0 end
    + case when coalesce(p_visits, 0) >= 2 then 10 else 0 end
    + case when p_has_phone then 10 else 0 end) $$;

-- Every public form lands here (the server has already cleaned the input, checked the bot check and the rate limit).
create function app.lead_capture(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare
  v_kind text := coalesce(p ->> 'kind', 'contact');
  v_email text := nullif(lower(trim(p ->> 'email')), ''); v_phone text := nullif(trim(p ->> 'phone'), '');
  v_name text := nullif(trim(p ->> 'name'), ''); v_first text;
  v_quote jsonb; v_value integer; v_dev jsonb := coalesce(p -> 'device', '{}'::jsonb);
  v_id uuid; v_token text; v_score integer; v_visits integer := 0; v_mins integer := app.setting_num('first_reply_minutes', 120)::integer;
  v_device_name text; v_vars jsonb; v_summary text; v_dedupe text := nullif(p ->> 'dedupe_key', '');
begin
  if v_kind not in ('sell', 'bulk', 'contact', 'ask_us') then raise exception 'That form is not known.' using errcode = 'P0001'; end if;
  if v_email is null and v_phone is null then raise exception 'Add an email address or a phone number so we can reply.' using errcode = 'P0001'; end if;
  if v_kind = 'bulk' and nullif(trim(p ->> 'company'), '') is null then raise exception 'Company name is required.' using errcode = 'P0001'; end if;
  if v_kind = 'sell' and nullif(v_dev ->> 'model_name', '') is null and (p ->> 'quote_id') is null then raise exception 'Device model is required.' using errcode = 'P0001'; end if;
  if v_dedupe is not null then
    select id, token into v_id, v_token from app.lead where dedupe_key = v_dedupe;
    if v_id is not null then return jsonb_build_object('id', v_id, 'token', v_token, 'duplicate', true); end if;
  end if;
  if (p ->> 'quote_id') is not null then
    v_quote := app.quote_get((p ->> 'quote_id')::uuid);
    if v_quote is not null then
      v_value := (v_quote ->> 'unit_price_cents')::integer * (v_quote ->> 'quantity')::integer;
      v_dev := v_dev || jsonb_build_object('model', v_quote -> 'model', 'model_name', v_quote -> 'model_name', 'storage', v_quote -> 'storage', 'condition', v_quote -> 'condition',
        'condition_label', v_quote -> 'condition_label', 'carrier_locked', v_quote -> 'carrier_locked', 'quantity', v_quote -> 'quantity');
    end if;
  end if;
  if (p ->> 'visitor') is not null then select count(distinct at::date) into v_visits from app.visitor_signal where visitor = p ->> 'visitor'; end if;
  v_score := app.lead_intent_rules(v_kind, v_value, v_dev ->> 'condition', v_quote is not null, v_visits, v_phone is not null);
  insert into app.lead (name, email, phone, message, source, path, visitor, brand_id, kind, form, quote_id, device, company, heard_from, consent_marketing, utm, referrer,
    value_cents, intent_score, intent_level, first_reply_due_at, next_step, dedupe_key)
  values (left(v_name, 120), v_email, v_phone, left(p ->> 'message', 4000), coalesce(nullif(p ->> 'source', ''), 'website'), left(p ->> 'path', 300), left(p ->> 'visitor', 64), 'buyback',
    v_kind, coalesce(nullif(p ->> 'form', ''), v_kind), case when v_quote is null then null else (p ->> 'quote_id')::uuid end,
    v_dev || jsonb_strip_nulls(jsonb_build_object('device_count', p -> 'device_count', 'device_types', p -> 'device_types')),
    left(nullif(trim(p ->> 'company'), ''), 160), left(nullif(p ->> 'heard_from', ''), 80), coalesce((p ->> 'consent_marketing')::boolean, false),
    coalesce(p -> 'utm', '{}'::jsonb), left(p ->> 'referrer', 300), v_value, v_score, case when v_score >= 60 then 'hot' when v_score >= 30 then 'warm' else 'cold' end,
    now() + make_interval(mins => v_mins), case when v_phone is not null then 'Call first, then email the offer' else 'Email the offer' end, v_dedupe)
  returning id, token into v_id, v_token;

  -- consent for BuyBack only: express when the box was ticked, otherwise implied by the enquiry (six months)
  if v_email is not null then
    insert into app.contact_consent (email, phone, brand_id, channel, status, basis) values (v_email, v_phone, 'buyback', 'email', 'granted', case when coalesce((p ->> 'consent_marketing')::boolean, false) then 'express' else 'implied' end);
  end if;

  v_first := coalesce(split_part(v_name, ' ', 1), 'there');
  v_device_name := coalesce(v_dev ->> 'model_name', 'device');
  v_vars := jsonb_build_object('first_name', v_first, 'device_name', v_device_name, 'storage', coalesce(v_dev ->> 'storage', ''), 'condition_label', coalesce(v_dev ->> 'condition_label', ''),
    'route_label', case v_dev ->> 'route' when 'dropoff' then 'Drop it off' when 'mail' then 'Mail it in (prepaid label)' else '' end,
    'has_quote', v_quote is not null, 'quote_price', coalesce(app.money((v_quote ->> 'unit_price_cents')::integer), ''),
    'quote_valid_until', coalesce(to_char((v_quote ->> 'valid_until')::timestamptz at time zone 'America/Toronto', 'FMMonth FMDD'), ''),
    'request_token', v_token, 'lead_id', v_id, 'company_name', coalesce(p ->> 'company', ''), 'device_count', coalesce(p ->> 'device_count', ''), 'device_types', coalesce(p ->> 'device_types', ''),
    'lead_summary', case v_kind when 'sell' then 'Sell request' when 'bulk' then 'Bulk enquiry' when 'ask_us' then 'Asked for a price we do not list' else 'Contact message' end
      || case when v_phone is not null and v_email is not null then ', phone and email given' when v_phone is not null then ', phone given' else ', email given' end,
    'intent_level', case when v_score >= 60 then 'hot' when v_score >= 30 then 'warm' else 'cold' end,
    'source', coalesce(nullif(p #>> '{utm,source}', '') || ' / ' || coalesce(p #>> '{utm,medium}', ''), nullif(p ->> 'referrer', ''), 'direct'), 'first_reply_minutes', v_mins::text);
  perform app.notify(case v_kind when 'bulk' then 'bulk_enquiry_received' when 'contact' then 'contact_received' else 'sell_request_received' end, v_email, v_vars, 'lead-received:' || v_id);
  v_summary := case v_kind when 'sell' then 'New sell request: ' || v_device_name when 'bulk' then 'New bulk enquiry' when 'ask_us' then 'New price question: ' || v_device_name else 'New contact message' end;
  perform app.notify_staff(case v_kind when 'bulk' then 'staff_bulk_enquiry_new' when 'contact' then 'staff_contact_new' else 'staff_sell_request_new' end,
    array['sales'], v_vars, v_summary, '/staff/leads/' || v_id, case when v_score >= 60 then 'urgent' else 'normal' end, 'lead-new:' || v_id);
  perform app.emit('lead.created', 'lead', v_id::text, jsonb_build_object('kind', v_kind, 'score', v_score), v_summary, '/staff/leads/' || v_id);
  perform app.live_bump(array['leads']);
  return jsonb_build_object('id', v_id, 'token', v_token, 'duplicate', false);
end $$;

-- "Email me this quote": keeps the address with the quote; an hour later, with no request sent, one reminder goes.
create function app.quote_keep(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  update app.quote set contact_email = lower(trim(p ->> 'email')) where id = (p ->> 'quote_id')::uuid and contact_email is null and (p ->> 'email') ~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$';
  return jsonb_build_object('ok', found);
end $$;

-- The seller's own page (/my-request/<token>): what they sent, the quote, where it stands. No staff data.
create function app.my_request(p_token text) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object('kind', l.kind, 'created_at', l.created_at, 'device', l.device, 'company', l.company, 'first_name', split_part(coalesce(l.name, ''), ' ', 1),
    'status', case when l.status in ('won') then 'accepted' when l.status in ('lost', 'spam') then 'closed' when l.first_reply_at is not null then 'replied' else 'received' end,
    'quote', case when l.quote_id is null then null else app.quote_get(l.quote_id) end)
  from app.lead l where l.token = p_token and length(p_token) >= 32 $$;

-- ---------------------------------------------------------------- the Sales lead list (through the door)
create function app.lead_row(l app.lead) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object('id', l.id, 'created_at', l.created_at, 'kind', l.kind, 'status', l.status, 'name', l.name, 'has_email', l.email is not null, 'has_phone', l.phone is not null,
    -- number masking: Sales see the full number only on a lead they hold
    'phone', case when app.role_now() = 'admin' or l.owner_id = app.staff_now() then l.phone else app.mask_phone(l.phone) end,
    'email', case when app.role_now() = 'admin' or l.owner_id = app.staff_now() then l.email else regexp_replace(l.email, '^(.).*(@.*)$', '\1•••\2') end,
    'device', l.device, 'company', l.company, 'value_cents', l.value_cents, 'intent_score', l.intent_score, 'intent_level', l.intent_level, 'source', l.source, 'utm', l.utm, 'referrer', l.referrer,
    'heard_from', l.heard_from, 'owner_id', l.owner_id, 'owner_name', (select name from app.staff s where s.id = l.owner_id), 'mine', l.owner_id = app.staff_now(),
    'claimed_at', l.claimed_at, 'first_reply_due_at', l.first_reply_due_at, 'first_reply_at', l.first_reply_at, 'last_contact_at', l.last_contact_at, 'next_step', l.next_step,
    'hold_until', case when l.hold_until > now() then l.hold_until end, 'held_by_other', l.hold_until > now() and l.hold_by is distinct from app.staff_now(),
    'outcome_reason', l.outcome_reason, 'visitor', l.visitor, 'path', l.path) $$;

create function app.leads_list(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'rows', (select coalesce(jsonb_agg(app.lead_row(l) order by l.created_at desc), '[]'::jsonb) from (
      select * from app.lead l where
        case coalesce(p ->> 'scope', 'open') when 'mine' then l.owner_id = app.staff_now() and l.status in ('new', 'contacted', 'qualified', 'quoted')
          when 'pool' then l.owner_id is null and l.status in ('new', 'contacted', 'qualified', 'quoted')
          when 'closed' then l.status in ('won', 'lost', 'spam') else l.status in ('new', 'contacted', 'qualified', 'quoted') end
      order by l.created_at desc limit 200) l),
    'counts', (select jsonb_build_object('pool', count(*) filter (where owner_id is null and status in ('new', 'contacted', 'qualified', 'quoted')),
      'mine', count(*) filter (where owner_id = app.staff_now() and status in ('new', 'contacted', 'qualified', 'quoted')),
      'open', count(*) filter (where status in ('new', 'contacted', 'qualified', 'quoted')), 'unanswered', count(*) filter (where first_reply_at is null and status = 'new' and first_reply_due_at < now())) from app.lead)) $$;

create function app.lead_get(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select app.lead_row(l) || jsonb_build_object('message', l.message, 'quote', case when l.quote_id is null then null else app.quote_get(l.quote_id) end,
    'notes', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'body', n.body, 'kind', n.kind, 'at', n.at, 'author', (select name from app.staff s where s.id = n.author)) order by n.at desc), '[]'::jsonb) from app.lead_note n where n.lead_id = l.id))
  from app.lead l where l.id = (p ->> 'id')::uuid $$;

-- Claim: the lead is yours until you reply or the claim timer runs out. A lead held for someone on a call cannot be claimed.
create function app.lead_claim(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare l app.lead;
begin
  select * into l from app.lead where id = (p ->> 'id')::uuid for update;
  if l.id is null then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  if l.status in ('won', 'lost', 'spam') then raise exception 'This lead is closed.' using errcode = 'P0001'; end if;
  if l.owner_id is not null and l.owner_id <> app.staff_now() then raise exception 'This lead is already claimed.' using errcode = 'P0001'; end if;
  if l.hold_until > now() and l.hold_by is distinct from app.staff_now() then raise exception 'This lead is held for a colleague who is on a call with the seller.' using errcode = 'P0001'; end if;
  update app.lead set owner_id = app.staff_now(), claimed_at = now(), updated_at = now() where id = l.id;
  perform app.emit('lead.claimed', 'lead', l.id::text, '{}'::jsonb, 'Lead claimed', '/staff/leads/' || l.id);
  perform app.live_bump(array['leads']);
  return jsonb_build_object('ok', true);
end $$;
create function app.lead_release(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  update app.lead set owner_id = null, claimed_at = null, updated_at = now() where id = (p ->> 'id')::uuid and (owner_id = app.staff_now() or app.role_now() = 'admin');
  if not found then raise exception 'Only the person who holds this lead can release it.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['leads']);
  return jsonb_build_object('ok', true);
end $$;
-- Admin gives a lead to someone (also the hub action lead.assign).
create function app.lead_assign(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  if (p ->> 'staff_id') is not null and not exists (select 1 from app.staff where id = (p ->> 'staff_id')::uuid and active) then raise exception 'That person is not active staff.' using errcode = 'P0001'; end if;
  update app.lead set owner_id = (p ->> 'staff_id')::uuid, claimed_at = case when (p ->> 'staff_id') is null then null else now() end, updated_at = now() where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['leads']);
  return jsonb_build_object('ok', true);
end $$;
-- Log a contact (call, email, text) or a note. The first contact is the first reply and stops the timers.
create function app.lead_note_add(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_kind text := coalesce(p ->> 'kind', 'note'); l app.lead;
begin
  select * into l from app.lead where id = (p ->> 'id')::uuid;
  if l.id is null then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  if coalesce(length(trim(p ->> 'body')), 0) = 0 then raise exception 'Note is required.' using errcode = 'P0001'; end if;
  -- calls first: with a phone number on file, the first contact logged must be a call
  if v_kind in ('email', 'text') and l.phone is not null and l.first_reply_at is null and app.role_now() <> 'admin' then
    raise exception 'Call this seller first: they left a phone number. Log the call, then send the email.' using errcode = 'P0001';
  end if;
  insert into app.lead_note (lead_id, body, kind, author) values (l.id, left(trim(p ->> 'body'), 2000), v_kind, app.staff_now());
  if v_kind in ('call', 'email', 'text') then
    update app.lead set first_reply_at = coalesce(first_reply_at, now()), last_contact_at = now(), status = case when status = 'new' then 'contacted' else status end,
      owner_id = coalesce(owner_id, app.staff_now()), claimed_at = coalesce(claimed_at, now()), next_step = 'Send the offer', updated_at = now() where id = l.id;
    update app.todo set done_at = now() where source = 'lead_unanswered:' || l.id and done_at is null;
  end if;
  perform app.live_bump(array['leads', 'todos']);
  return jsonb_build_object('ok', true);
end $$;
-- Status and outcome. Closing needs a reason, so attribution reports mean something.
create function app.lead_set_status(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v text := p ->> 'status';
begin
  if v not in ('new', 'contacted', 'qualified', 'quoted', 'won', 'lost', 'spam') then raise exception 'That status is not known.' using errcode = 'P0001'; end if;
  if v = 'lost' and nullif(trim(p ->> 'reason'), '') is null then raise exception 'Reason is required to close a lead as lost.' using errcode = 'P0001'; end if;
  update app.lead set status = v, outcome_reason = case when v in ('won', 'lost', 'spam') then left(nullif(trim(p ->> 'reason'), ''), 300) else null end,
    closed_at = case when v in ('won', 'lost', 'spam') then now() else null end, updated_at = now() where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  insert into app.lead_note (lead_id, body, kind, author) values ((p ->> 'id')::uuid, 'Status: ' || v || coalesce('. ' || nullif(trim(p ->> 'reason'), ''), ''), 'status', app.staff_now());
  perform app.emit('lead.status', 'lead', p ->> 'id', jsonb_build_object('status', v), 'Lead marked ' || v, '/staff/leads/' || (p ->> 'id'));
  perform app.live_bump(array['leads']);
  return jsonb_build_object('ok', true);
end $$;
-- Hold while on a call: nobody else can claim the lead for a few minutes.
create function app.lead_hold(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  update app.lead set hold_until = now() + make_interval(mins => app.setting_num('lead_hold_minutes', 10)::integer), hold_by = app.staff_now() where id = (p ->> 'id')::uuid and (hold_until is null or hold_until < now() or hold_by = app.staff_now());
  if not found then raise exception 'This lead is held for a colleague who is on a call with the seller.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['leads']);
  return jsonb_build_object('ok', true);
end $$;

-- The lead timers (minute tick): unclaimed alerts, lapsed claims back to the pool, unanswered to-dos, saved-quote reminders.
create function app.leads_tick() returns jsonb
language plpgsql security definer set search_path = app as $$
declare l record; n_alert integer := 0; n_lapse integer := 0; n_todo integer := 0; n_cont integer := 0; q record;
begin
  for l in select * from app.lead where owner_id is null and status = 'new' and unassigned_alerted_at is null and (hold_until is null or hold_until < now())
      and created_at < now() - make_interval(mins => app.setting_num('lead_unassigned_minutes', 10)::integer) loop
    update app.lead set unassigned_alerted_at = now() where id = l.id;
    perform app.notify_staff('staff_sell_request_waiting', array['sales'], jsonb_build_object('lead_id', l.id, 'lead_summary', initcap(l.kind) || ' lead', 'device_name', coalesce(l.device ->> 'model_name', ''),
      'quote_price', coalesce(app.money(l.value_cents), ''), 'company_name', coalesce(l.company, ''), 'device_count', coalesce(l.device ->> 'device_count', ''), 'intent_level', l.intent_level, 'source', l.source,
      'first_reply_minutes', app.setting_num('first_reply_minutes', 120)::text, 'waiting_minutes', (extract(epoch from now() - l.created_at) / 60)::integer::text),
      'A lead is still unclaimed', '/staff/leads/' || l.id, 'urgent', 'lead-waiting:' || l.id);
    n_alert := n_alert + 1;
  end loop;
  update app.lead set owner_id = null, claimed_at = null, updated_at = now()
  where owner_id is not null and first_reply_at is null and status = 'new' and claimed_at < now() - make_interval(mins => app.setting_num('lead_claim_minutes', 30)::integer);
  get diagnostics n_lapse = row_count;
  for l in select * from app.lead where first_reply_at is null and status = 'new' and first_reply_due_at < now() and unanswered_todo_at is null loop
    update app.lead set unanswered_todo_at = now() where id = l.id;
    insert into app.todo (title, due, priority, source) values ('Reply to a lead that has passed the first reply target', (now() at time zone 'America/Toronto')::date, 1, 'lead_unanswered:' || l.id);
    n_todo := n_todo + 1;
  end loop;
  for q in select qt.*, m.name model_name, g.label condition_label from app.quote qt join app.device_model m on m.id = qt.model_id join app.condition_grade g on g.id = qt.condition
      where qt.contact_email is not null and qt.continue_sent_at is null and qt.created_at < now() - interval '1 hour' and qt.valid_until > now()
        and not exists (select 1 from app.lead ld where ld.quote_id = qt.id) loop
    update app.quote set continue_sent_at = now() where id = q.id;
    perform app.notify('sell_continue_request', q.contact_email, jsonb_build_object('device_name', q.model_name, 'storage', q.storage, 'condition_label', q.condition_label, 'has_quote', true,
      'quote_price', app.money(q.unit_price_cents), 'quote_valid_until', to_char(q.valid_until at time zone 'America/Toronto', 'FMMonth FMDD'), 'request_token', 'quote-' || q.id), 'quote-continue:' || q.id);
    n_cont := n_cont + 1;
  end loop;
  if n_alert + n_lapse + n_todo > 0 then perform app.live_bump(array['leads', 'todos']); end if;
  return jsonb_build_object('alerted', n_alert, 'lapsed', n_lapse, 'todos', n_todo, 'continue', n_cont);
end $$;

do $$
declare t text;
begin
  foreach t in array array['notification_type', 'lead_note'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;
revoke all on function app.notify(text, text, jsonb, text), app.notify_staff(text, text[], jsonb, text, text, text, text), app.outbox_unrendered(integer), app.outbox_rendered(jsonb), app.outbox_due(integer),
  app.outbox_result(jsonb), app.email_suppress(text, text), app.unsubscribe_email(text), app.may_market_email(text), app.mask_phone(text), app.money(integer),
  app.lead_intent_rules(text, integer, text, boolean, integer, boolean), app.lead_capture(jsonb), app.quote_keep(jsonb), app.my_request(text), app.lead_row(app.lead), app.leads_list(jsonb), app.lead_get(jsonb),
  app.lead_claim(jsonb), app.lead_release(jsonb), app.lead_assign(jsonb), app.lead_note_add(jsonb), app.lead_set_status(jsonb), app.lead_hold(jsonb), app.leads_tick() from public, anon, authenticated;
grant execute on function app.outbox_unrendered(integer), app.outbox_rendered(jsonb), app.outbox_due(integer), app.outbox_result(jsonb), app.email_suppress(text, text), app.unsubscribe_email(text),
  app.lead_capture(jsonb), app.quote_keep(jsonb), app.my_request(text), app.leads_tick() to service_role;
update app.schema_marker set version = 9, applied_at = now();
