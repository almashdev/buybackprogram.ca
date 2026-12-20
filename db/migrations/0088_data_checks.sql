-- 0088: Data checks (REQ-029, REQ-035; kit 0.42.0 sql/data-checks.sql.tmpl filled with app.staff). Each check is a row in
-- app.data_check with its app.dc_<key>(uuid). Seller: full name, phone, postal code in the province, payout details before a
-- payout (blocking), the bank account in another name. Sale: the bill of sale not signed after the offer was accepted
-- (blocking), the bill signed in a name that is not the seller's. Staff see the kit pop-up on the sale page, put a warning off
-- or mark it correct with a reason, and from /staff/data-checks email the seller what to fix (once in 20 hours, the new
-- seller_data_check email). The seller sees the same list in their account (seller_home). New tables: row-level security
-- on, no policy, no grant.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;

-- ------------------------------------------------------------------ the kit template (data-checks.sql.tmpl, kit 0.42.0)
create table app.data_check (
  key      text primary key check (key ~ '^[a-z][a-z0-9_]{2,40}$'),
  subject  text not null check (subject ~ '^[a-z][a-z_]{1,30}$'),
  severity text not null check (severity in ('blocking', 'warning')),
  label    text not null check (char_length(label) between 3 and 120),
  sort     integer not null default 0,
  active   boolean not null default true
);
create table app.data_check_answer (
  key         text not null references app.data_check (key) on delete cascade,
  subject_id  uuid not null,
  answer      text not null check (answer in ('later', 'correct')),
  reason      text check (char_length(reason) <= 300),
  fingerprint text not null,
  until       timestamptz,
  by_staff    uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now(),
  primary key (key, subject_id)
);
create index data_check_answer_by on app.data_check_answer (by_staff);
create table app.data_check_reminder (
  subject     text not null,
  subject_id  uuid not null,
  sent_at     timestamptz not null default now(),
  by_staff    uuid references app.staff (id) on delete set null,
  primary key (subject, subject_id)
);
create index data_check_reminder_by on app.data_check_reminder (by_staff);
alter table app.data_check enable row level security;
alter table app.data_check_answer enable row level security;
alter table app.data_check_reminder enable row level security;
revoke all on app.data_check, app.data_check_answer, app.data_check_reminder from public, anon, authenticated, service_role;

create function app.dc_issue(p_message text, p_fix text, p_value text) returns jsonb language sql immutable set search_path = app, pg_temp as $$
  select jsonb_build_object('message', p_message, 'fix', p_fix, 'fingerprint', md5(coalesce(p_value, '')))
$$;
create function app.dc_postal_province(p_postal text) returns text language sql immutable set search_path = app, pg_temp as $$
  select case when upper(regexp_replace(coalesce(p_postal, ''), '\s', '', 'g')) ~ '^[ABCEGHJ-NPRSTVXY][0-9][A-Z][0-9][A-Z][0-9]$' then
    case left(upper(btrim(p_postal)), 1)
      when 'A' then 'NL' when 'B' then 'NS' when 'C' then 'PE' when 'E' then 'NB' when 'G' then 'QC' when 'H' then 'QC' when 'J' then 'QC'
      when 'K' then 'ON' when 'L' then 'ON' when 'M' then 'ON' when 'N' then 'ON' when 'P' then 'ON' when 'R' then 'MB' when 'S' then 'SK'
      when 'T' then 'AB' when 'V' then 'BC' when 'X' then 'NT' when 'Y' then 'YT' end end
$$;
create function app.dc_phone_ok(p_phone text) returns boolean language sql immutable set search_path = app, pg_temp as $$
  select coalesce(regexp_replace(regexp_replace(p_phone, '[^0-9]', '', 'g'), '^1(?=[0-9]{10}$)', '') ~ '^[2-9][0-9]{2}[2-9][0-9]{6}$', false)
$$;
create function app.dc_same_name(p_a text, p_b text) returns boolean language sql immutable set search_path = app, pg_temp as $$
  select exists (
    select 1 from regexp_split_to_table(lower(regexp_replace(coalesce(p_a, ''), '[^[:alpha:] ]', ' ', 'g')), '\s+') a
     where char_length(a) >= 2
       and a in (select b from regexp_split_to_table(lower(regexp_replace(coalesce(p_b, ''), '[^[:alpha:] ]', ' ', 'g')), '\s+') b))
$$;

create function app.data_issues_of(p_subject text, p_id uuid) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare k app.data_check; v jsonb; out jsonb := '[]'::jsonb; a app.data_check_answer;
begin
  if p_id is null then return out; end if;
  for k in select * from app.data_check where subject = p_subject and active order by sort, key loop
    continue when to_regprocedure(format('app.%I(uuid)', 'dc_' || k.key)) is null;
    execute format('select app.%I($1)', 'dc_' || k.key) into v using p_id;
    continue when v is null;
    a := null;
    select * into a from app.data_check_answer where key = k.key and subject_id = p_id;
    continue when a.key is not null and k.severity = 'warning' and a.fingerprint = v ->> 'fingerprint' and (a.answer = 'correct' or a.until > now());
    out := out || jsonb_build_object('key', k.key, 'severity', k.severity, 'label', k.label, 'message', v ->> 'message', 'fix', v ->> 'fix', 'fingerprint', v ->> 'fingerprint');
  end loop;
  return out;
end $$;

create function app.data_check_unwired() returns setof text language sql stable security definer set search_path = app, pg_temp as $$
  select k.key from app.data_check k where to_regprocedure(format('app.%I(uuid)', 'dc_' || k.key)) is null order by k.key
$$;

create function app.data_check_answer_do(p_key text, p_subject uuid, p_answer text, p_reason text, p_staff uuid, p_later_hours integer default 24)
returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.data_check; v jsonb;
begin
  select * into k from app.data_check where key = p_key and active;
  if k.key is null then raise exception 'That check was not found.' using errcode = 'P0001'; end if;
  if k.severity = 'blocking' then raise exception 'This one cannot be put off: it has to be fixed.' using errcode = 'P0001'; end if;
  if p_answer is null or p_answer not in ('later', 'correct') then raise exception 'Choose Remind me later or It is correct.' using errcode = 'P0001'; end if;
  if p_answer = 'correct' and p_staff is null then raise exception 'Only staff can confirm a detail is correct.' using errcode = 'P0001'; end if;
  if p_answer = 'correct' and char_length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'Say why it is correct, in a few words.' using errcode = 'P0001'; end if;
  if to_regprocedure(format('app.%I(uuid)', 'dc_' || k.key)) is null then return; end if;
  execute format('select app.%I($1)', 'dc_' || k.key) into v using p_subject;
  if v is null then return; end if;
  insert into app.data_check_answer (key, subject_id, answer, reason, fingerprint, until, by_staff)
  values (k.key, p_subject, p_answer, nullif(left(btrim(coalesce(p_reason, '')), 300), ''), v ->> 'fingerprint',
          case when p_answer = 'later' then now() + make_interval(hours => greatest(coalesce(p_later_hours, 24), 1)) end, p_staff)
  on conflict (key, subject_id) do update set answer = excluded.answer, reason = excluded.reason, fingerprint = excluded.fingerprint,
    until = excluded.until, by_staff = excluded.by_staff, created_at = now();
end $$;

create function app.data_check_reminder_ok(p_subject text, p_id uuid, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb; last timestamptz;
begin
  select sent_at into last from app.data_check_reminder where subject = p_subject and subject_id = p_id;
  if last > now() - interval '20 hours' then raise exception 'A reminder went out in the last day. Try again tomorrow.' using errcode = 'P0001'; end if;
  delete from app.data_check_answer a using app.data_check k where a.key = k.key and k.subject = p_subject and a.subject_id = p_id and a.answer = 'later';
  v := app.data_issues_of(p_subject, p_id);
  if jsonb_array_length(v) = 0 then raise exception 'Nothing is open on this record.' using errcode = 'P0001'; end if;
  insert into app.data_check_reminder (subject, subject_id, sent_at, by_staff) values (p_subject, p_id, now(), p_staff)
  on conflict (subject, subject_id) do update set sent_at = excluded.sent_at, by_staff = excluded.by_staff;
  return v;
end $$;

insert into app.setting (key, value, label, grp, is_public) values
  ('data_check_later_hours', '24', 'Data checks: hours that Remind me later closes a warning', 'sales', false);

-- Sales that are under way: the bill of sale and the payout details matter from acceptance to payout.
create function app.dc_open_sale(p_status text) returns boolean language sql immutable set search_path = app, pg_temp as $$
  select p_status in ('accepted', 'label_sent', 'dropoff_booked', 'received', 'inspected', 'final_offer_sent', 'final_offer_accepted') $$;

create function app.dc_seller_name(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.dc_issue('The full name is missing.', 'Add the first and last name as they appear on the ID, in Payout details and password.', x.name)
    from app.seller x where x.id = p and x.deleted_at is null
     and array_length(regexp_split_to_array(btrim(coalesce(x.name, '')), '\s+'), 1) < 2 $$;
create function app.dc_seller_phone(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.dc_issue('The phone number does not look like a Canadian number.', 'Check the 10 digits, with the area code, in Payout details and password.', x.phone)
    from app.seller x where x.id = p and x.deleted_at is null and nullif(btrim(x.phone), '') is not null and not app.dc_phone_ok(x.phone) $$;
create function app.dc_seller_postal(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.dc_issue('The postal code is not in the province on the address.', 'Check the postal code and the province of the address.', concat_ws('|', x.address ->> 'postal', x.address ->> 'province'))
    from app.seller x where x.id = p and x.deleted_at is null and nullif(x.address ->> 'postal', '') is not null and nullif(x.address ->> 'province', '') is not null
     and app.dc_postal_province(x.address ->> 'postal') is distinct from upper(x.address ->> 'province') $$;
-- Blocking only while a sale is under way: nothing can be paid without a way to pay.
create function app.dc_seller_payout(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.dc_issue(case when x.payout_method is null then 'No payout method is chosen.'
                           when x.payout_method = 'bank' then 'The bank account for the payout is missing.'
                           else 'The payout details are missing.' end,
      'Choose how to be paid and add the details in Payout details and password.', coalesce(x.payout_method, ''))
    from app.seller x where x.id = p and x.deleted_at is null
     and exists (select 1 from app.sale s where s.seller_id = x.id and app.dc_open_sale(s.status))
     and (x.payout_method is null
       or (x.payout_method in ('etransfer', 'crypto') and nullif(btrim(x.payout_detail), '') is null)
       or (x.payout_method = 'bank' and not exists (select 1 from app.payout_bank b where b.party_id = x.id and b.is_current))) $$;
create function app.dc_seller_payout_name(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.dc_issue('The bank account is in another name.', 'Payouts go only to the seller. Use an account in the seller''s own name.', b.account_holder)
    from app.seller x join app.payout_bank b on b.party_id = x.id and b.is_current
   where x.id = p and x.deleted_at is null and x.payout_method = 'bank' and nullif(btrim(x.name), '') is not null and not app.dc_same_name(b.account_holder, x.name) $$;
create function app.dc_sale_agreement(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.dc_issue('The bill of sale is not signed.', 'The seller signs it from the sale page in their account. Nothing is paid before that.', s.status)
    from app.sale s where s.id = p and app.dc_open_sale(s.status) and not exists (select 1 from app.agreement a where a.sale_id = s.id) $$;
create function app.dc_sale_name_mismatch(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.dc_issue('The bill of sale is signed in a name that is not the seller''s.', 'Check the ID against the name signed. The seller signs again if it is wrong.', a.signer_name)
    from app.sale s join app.seller x on x.id = s.seller_id join app.agreement a on a.sale_id = s.id
   where s.id = p and nullif(btrim(x.name), '') is not null and not app.dc_same_name(a.signer_name, x.name) limit 1 $$;

insert into app.data_check (key, subject, severity, label, sort) values
  ('seller_payout', 'seller', 'blocking', 'Payout details', 10),
  ('seller_name', 'seller', 'warning', 'Full name', 20),
  ('seller_phone', 'seller', 'warning', 'Phone number', 30),
  ('seller_postal', 'seller', 'warning', 'Postal code', 40),
  ('seller_payout_name', 'seller', 'warning', 'Name on the bank account', 50),
  ('sale_agreement', 'sale', 'blocking', 'Bill of sale', 10),
  ('sale_name_mismatch', 'sale', 'warning', 'Name on the bill of sale', 20);

-- The seller's own issues and those of their sales under way (their account page reads it through seller_home).
create function app.seller_data_issues(p_seller uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.data_issues_of('seller', p_seller) || coalesce((select jsonb_agg(i order by s.created_at desc) from app.sale s
      cross join lateral jsonb_array_elements(app.data_issues_of('sale', s.id)) i where s.seller_id = p_seller and app.dc_open_sale(s.status)), '[]'::jsonb) $$;

select pg_temp.patch_fn('app.seller_home(uuid)'::regprocedure, $o$'paid_cents', (select$o$, $n$'data_checks', app.seller_data_issues(x.id), 'paid_cents', (select$n$);
select pg_temp.patch_fn('app.sale_get(jsonb)'::regprocedure, $o$'blockers', to_jsonb(app.payout_blockers(s.id)),$o$,
  $n$'blockers', to_jsonb(app.payout_blockers(s.id)), 'data_checks', app.data_issues_of('sale', s.id) || case when s.seller_id is null then '[]'::jsonb else app.data_issues_of('seller', s.seller_id) end,$n$);

-- Staff: every seller and sale with something open. Sellers with a sale under way or in the last 90 days.
create function app.data_checks_view(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object(
    'sellers', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', coalesce(nullif(btrim(x.name), ''), 'Seller'), 'sale_id', y.sale_id, 'issues', i.v,
        'reminded_at', (select r.sent_at from app.data_check_reminder r where r.subject = 'seller' and r.subject_id = x.id)) order by y.at desc), '[]'::jsonb)
      from app.seller x
      cross join lateral (select s.id sale_id, s.created_at at from app.sale s where s.seller_id = x.id and (app.dc_open_sale(s.status) or s.created_at > now() - interval '90 days') order by s.created_at desc limit 1) y
      cross join lateral (select app.data_issues_of('seller', x.id) v) i
     where x.deleted_at is null and jsonb_array_length(i.v) > 0),
    'sales', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'code', s.code, 'title', s.title, 'issues', i.v,
        'reminded_at', (select r.sent_at from app.data_check_reminder r where r.subject = 'sale' and r.subject_id = s.id)) order by s.created_at desc), '[]'::jsonb)
      from app.sale s cross join lateral (select app.data_issues_of('sale', s.id) v) i where app.dc_open_sale(s.status) and jsonb_array_length(i.v) > 0)) $$;

create function app.data_check_answer_staff(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.data_check; v_id uuid; v_found boolean;
begin
  select * into k from app.data_check where key = p ->> 'key';
  if k.key is null then raise exception 'That check was not found.' using errcode = 'P0001'; end if;
  begin v_id := (p ->> 'subject_id')::uuid; exception when invalid_text_representation then v_id := null; end;
  v_found := case k.subject when 'seller' then exists (select 1 from app.seller where id = v_id and deleted_at is null) else exists (select 1 from app.sale where id = v_id) end;
  if v_id is null or not v_found then raise exception 'That record was not found.' using errcode = 'P0001'; end if;
  perform app.data_check_answer_do(k.key, v_id, p ->> 'answer', p ->> 'reason', app.staff_now(), app.setting_num('data_check_later_hours', 24)::integer);
  return jsonb_build_object('ok', true);
end $$;

-- Email the seller what to fix (a seller, or the seller of a sale). Once in 20 hours a record.
create function app.data_check_remind(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare x app.seller; v jsonb; v_subject text := coalesce(nullif(p ->> 'subject', ''), 'seller'); v_id uuid;
begin
  begin v_id := (p ->> 'id')::uuid; exception when invalid_text_representation then v_id := null; end;
  if v_subject not in ('seller', 'sale') then raise exception 'Choose a seller or a sale.' using errcode = 'P0001'; end if;
  if v_subject = 'seller' then select * into x from app.seller where id = v_id and deleted_at is null;
  else select y.* into x from app.sale s join app.seller y on y.id = s.seller_id where s.id = v_id and y.deleted_at is null; end if;
  if x.id is null then raise exception 'That seller was not found.' using errcode = 'P0001'; end if;
  v := app.data_check_reminder_ok(v_subject, v_id, app.staff_now());
  perform app.notify('seller_data_check', x.email, jsonb_build_object('first_name', app.first_name(x.name),
    'check_items', (select string_agg(e ->> 'message', ' ') from jsonb_array_elements(v) e)), 'datacheck:' || v_id || ':' || current_date);
  return jsonb_build_object('ok', true, 'sent', jsonb_array_length(v));
end $$;

insert into app.notification_type (code, audience, category, label, notice_title, notice_body, notice_link) values ('seller_data_check', 'seller', 'transactional', 'Details to check on the account or the sale',
  'A detail to check', '{check_items} Open Payout details and password to fix it.', '/account');

insert into app.door_route (route, fn, roles, refusal) values
  ('staff_read:data_checks', 'app.data_checks_view', null, null),
  ('staff_do:data_check_answer', 'app.data_check_answer_staff', null, null),
  ('staff_do:data_check_remind', 'app.data_check_remind', null, null);

do $$ declare f text; begin
  foreach f in array array['app.dc_issue(text, text, text)', 'app.dc_postal_province(text)', 'app.dc_phone_ok(text)', 'app.dc_same_name(text, text)', 'app.dc_open_sale(text)',
    'app.data_issues_of(text, uuid)', 'app.data_check_unwired()', 'app.data_check_answer_do(text, uuid, text, text, uuid, integer)', 'app.data_check_reminder_ok(text, uuid, uuid)',
    'app.dc_seller_name(uuid)', 'app.dc_seller_phone(uuid)', 'app.dc_seller_postal(uuid)', 'app.dc_seller_payout(uuid)', 'app.dc_seller_payout_name(uuid)', 'app.dc_sale_agreement(uuid)', 'app.dc_sale_name_mismatch(uuid)',
    'app.seller_data_issues(uuid)', 'app.data_checks_view(jsonb)', 'app.data_check_answer_staff(jsonb)', 'app.data_check_remind(jsonb)'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 88, applied_at = now();
