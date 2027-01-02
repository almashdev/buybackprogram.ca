-- 0186 The partner program terms (almash REQ-150, line supplier-agreements-terms): a partner signs on their own private page, signs a changed
-- version again before a day an Admin sets, and nothing new is paid without it. Either side ends the partnership with notice. Plus the word
-- "available" for a time nobody has taken. Copied from the owner agreement of a sister site and the bill of sale here.
-- docs/changes/2027-01-02-0186_partner_terms.md. Test: db/tests/99_zzzzzzzz_partner_terms.sql.
-- locks-ok: one new row and one column on a table of a few rows.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, grp, is_public) values
  ('partner_terms_sign_days', '14', 'Days partners have to sign a changed version of the terms, when no other day is chosen', 'partners', false),
  ('partner_terms_remind_days', '3', 'Days before a partner who did not sign is reminded', 'partners', false),
  ('partner_terms_remind_again_days', '7', 'Days before a partner who did not sign is reminded again', 'partners', false),
  ('partner_terms_todo_days', '10', 'Days before a partner who did not sign becomes a To do', 'partners', false),
  ('partner_end_days', '14', 'Days of notice when a partnership ends, for both sides', 'partners', false);
insert into app.notification_type (code, audience, category, label) values
  ('partner_terms_to_sign', 'seller', 'transactional', 'Partner: terms to sign'),
  ('partner_terms_reminder', 'seller', 'transactional', 'Partner: the terms wait for a signature'),
  ('partner_terms_signed', 'seller', 'transactional', 'Partner: the signed terms'),
  ('partner_ending', 'seller', 'transactional', 'Partner: the partnership ends or goes on'),
  ('staff_partner_ending', 'staff', 'staff', 'Staff: a partner ends the partnership');
update app.notification_type set choice = 'legal' where code in ('partner_terms_to_sign', 'partner_terms_reminder', 'partner_terms_signed', 'partner_ending');
update app.notification_type set choice = 'staff_money' where code = 'staff_partner_ending';
insert into app.todo_rule (src, role, admin_only) values ('partner_terms', 'admin', 'Only an Admin works with partners.');

-- ================================================================ 1. the text
alter table app.legal_text drop constraint legal_text_code_check;
alter table app.legal_text add constraint legal_text_code_check check (code in ('privacy', 'terms', 'bill_of_sale', 'bulk_agreement', 'partner_terms'));
-- the last day to sign this version; only the partner terms have one
alter table app.legal_text add column sign_by date, add constraint legal_text_sign_by check (code <> 'partner_terms' or status <> 'approved' or sign_by is not null);

-- A draft: what the program does today and nothing more. An Admin edits and approves it once the lawyer has read it.
insert into app.legal_text (code, version, title, body_md) values ('partner_terms', 1, 'Partner program terms', btrim($md$
PARTNER PROGRAM TERMS

Between BuyBack Program and {{partner_name}}, the partner.

1. What the partner does. The partner shares their own link with people who have a phone, tablet or laptop to sell. The link is on the partner's private page.

2. What we pay for. A request belongs to the partner when it is sent within 30 days of opening the partner's link, on the same device. If the person opened links of more than one partner, the newest one counts. We pay a commission for each device of such a request that we buy and pay the seller for. We pay nothing for a visit, for a request alone, or for a device that we do not buy.

3. How much. The commission is an amount for each device. It is on the partner's page, and it is {{commission}} when these terms are opened to sign. A higher amount starts at once. For a lower amount we email the partner {{change_days}} days before it starts. An amount that is already earned does not change.

4. When. A commission is earned on the day we pay the seller. It then shows on the partner's page as owed. We record each payment to the partner with a reference, and the page shows it as paid. These terms set no fixed day for payments.

5. What the partner sees. The page shows the number of requests, the amounts earned and the model of each device. It never shows who the seller is.

6. Ending. The partner or BuyBack Program can end the partnership at any time with {{end_days}} days of notice: the partner on their page, BuyBack Program by email. A sale counts when we pay the seller on or before the last day. After the last day nothing more is earned. What was earned until then is still paid.

7. Changes to these terms. We email a changed version with the day to sign it by. The partner's link keeps working. What is earned after that day is held until the partner signs, and is paid then. A partner who does not agree can end the partnership, and is paid what was earned under the version they signed.

8. Signing. These terms are signed electronically. The name that is typed, the role, the date and time and a fingerprint of this text are recorded. The partner can download the signed copy from their page at any time.
$md$, E'\n'));

create function app.partner_terms_now() returns app.legal_text language sql stable security definer set search_path = app, pg_temp as $$
  select t from app.legal_text t where t.code = 'partner_terms' and t.status = 'approved' order by t.version desc limit 1 $$;
/* a place in the text that we cannot fill would be signed as it stands */
create function app.partner_terms_check(p_body text) returns void language plpgsql immutable set search_path = app, pg_temp as $$
declare v text;
begin
  select m[1] into v from regexp_matches(p_body, '\{\{(.*?)\}\}', 'g') m where m[1] not in ('partner_name', 'commission', 'change_days', 'end_days') limit 1;
  if v is not null then raise exception 'We cannot fill in {{%}}. These work: {{partner_name}}, {{commission}}, {{change_days}} and {{end_days}}.', v using errcode = 'P0001'; end if;
end $$;
select pg_temp.patch_fn('app.legal_save(jsonb)'::regprocedure, $o$  select coalesce(max(version), 0) + 1 into v$o$, $n$  if p ->> 'code' = 'partner_terms' then perform app.partner_terms_check(p ->> 'body_md'); end if;
  select coalesce(max(version), 0) + 1 into v$n$);
-- approving the partner terms asks every partner to sign: the newest version only, by a day to come
select pg_temp.patch_fn('app.legal_approve(jsonb)'::regprocedure, $o$begin
$o$, $n$declare v_by date;
begin
  if p ->> 'code' = 'partner_terms' then
    perform pg_advisory_xact_lock(hashtext('partner_terms'));
    if (app.partner_terms_now()).version > (p ->> 'version')::integer then raise exception 'A newer version is already approved. Save the text again as a new draft.' using errcode = 'P0001'; end if;
    if coalesce(p ->> 'sign_by', '') !~ '^(\d{4}-\d{2}-\d{2})?$' then raise exception 'Choose the last day to sign as a date.' using errcode = 'P0001'; end if;
    v_by := coalesce(nullif(p ->> 'sign_by', '')::date, app.today_toronto() + greatest(app.setting_num('partner_terms_sign_days', 14)::integer, 1));
    if v_by not between app.today_toronto() + 1 and app.today_toronto() + 365 then raise exception 'The last day to sign is a day after today, within a year.' using errcode = 'P0001'; end if;
    update app.legal_text set sign_by = v_by where code = 'partner_terms' and version = (p ->> 'version')::integer and status = 'draft';
  end if;
$n$);
select pg_temp.patch_fn('app.legal_approve(jsonb)'::regprocedure, $o$  return jsonb_build_object('ok', true);$o$, $n$  if p ->> 'code' = 'partner_terms' then perform app.partner_terms_ask(); end if;
  return jsonb_build_object('ok', true);$n$);
select pg_temp.patch_fn('app.legal_list(jsonb)'::regprocedure, $o$'body_md', body_md)$o$, $n$'body_md', body_md, 'sign_by', sign_by)$n$);

-- ================================================================ 2. the signature
create table app.partner_signature (
  id            uuid primary key default gen_random_uuid(),
  partner_id    uuid not null references app.partner (id),
  version       integer not null,
  title         text not null,
  body          text not null,
  sha256        text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  signer_name   text not null check (length(signer_name) between 3 and 120),
  signer_title  text not null check (length(signer_title) between 2 and 80),
  signer_email  text,
  consent_text  text not null check (length(consent_text) >= 10),
  signer_ip_key text,
  signer_ua     text,
  signed_at     timestamptz not null default now(),
  unique (partner_id, version)
);
comment on table app.partner_signature is 'The partner program terms as each partner signed them. Nothing here is changed or deleted';
alter table app.partner_signature enable row level security;
create trigger partner_signature_kept before update or delete on app.partner_signature for each row execute function app.agreement_no_change();

-- terms_asked: the version this partner was asked to sign; terms_step: 0 asked, 1 and 2 reminded, 3 a To do. ends_on: the last day that counts.
alter table app.partner add column terms_asked integer, add column terms_asked_on date, add column terms_step smallint not null default 0 check (terms_step between 0 and 3),
  add column ends_on date, add column ended_by text check (ended_by in ('partner', 'staff')), add constraint partner_ends check ((ends_on is null) = (ended_by is null));

create function app.partner_signed_version(p_id uuid) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(max(version), 0) from app.partner_signature where partner_id = p_id $$;
/* A partner who leaves after signing a version stays under that version: they are not asked for a newer one. */
create function app.partner_terms_wait(pt app.partner) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((app.partner_terms_now()).version > s.v and not (pt.ends_on is not null and s.v > 0), false) from (select app.partner_signed_version(pt.id) v) s $$;
/* What is earned from this moment on is held until the partner signs; null: nothing is held. It counts from the day after the last day to sign the
   first version they did not sign, or from the start for a partner who joined when the terms were already there. A version that was
   replaced before its last day never counted. Without approved terms nobody can sign, so nothing is held. */
create function app.partner_held_from(pt app.partner) returns timestamptz language sql stable security definer set search_path = app, pg_temp as $$
  select min(case when t.approved_at <= pt.created_at then '-infinity'::timestamptz else t.due end)
  from (select version, approved_at, (sign_by + 1)::timestamp at time zone 'America/Toronto' due from app.legal_text where code = 'partner_terms' and status = 'approved') t
  where app.partner_terms_wait(pt) and t.version > app.partner_signed_version(pt.id)
    and (t.approved_at <= pt.created_at or not exists (select 1 from app.legal_text n where n.code = 'partner_terms' and n.status = 'approved' and n.version > t.version and n.approved_at < t.due)) $$;
create function app.partner_held_cents(pt app.partner) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(sum(e.cents), 0)::integer from app.partner_earning e where e.partner_id = pt.id and e.paid_at is null and e.earned_at >= app.partner_held_from(pt) $$;
create function app.partner_held_why(pt app.partner) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select case when app.partner_held_cents(pt) > 0 then 'The partner has not signed the partner program terms, version ' || (app.partner_terms_now()).version || '.' end $$;
create function app.partner_terms_text(pt app.partner, p_body text) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select replace(replace(replace(replace(btrim(p_body, E' \n\r\t'), '{{commission}}', app.money_exact(pt.commission_cents)), '{{change_days}}', greatest(app.setting_num('partner_notice_days', 7)::integer, 0)::text),
    '{{end_days}}', greatest(app.setting_num('partner_end_days', 14)::integer, 0)::text), '{{partner_name}}', pt.name) $$;

-- ================================================================ 3. asking, reminding, a To do
create function app.partner_terms_mail(p_code text, pt app.partner) returns void language sql security definer set search_path = app, pg_temp as $$
  select app.notify(p_code, pt.contact_email, jsonb_build_object('partner_name', pt.name, 'partner_token', pt.token, 'terms_version', t.version::text, 'again', app.partner_signed_version(pt.id) > 0,
      'sign_by', case when t.approved_at > pt.created_at and t.sign_by >= app.today_toronto() then to_char(t.sign_by, 'FMMonth FMDD, YYYY') else '' end),
    p_code || ':' || pt.id || ':' || t.version || ':' || pt.terms_step || ':' || md5(pt.contact_email))
  from app.partner_terms_now() t where t.version is not null $$;
create function app.partner_terms_ask() returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare pt app.partner; v integer := (app.partner_terms_now()).version; n integer := 0;
begin
  if v is null then return 0; end if;
  for pt in select * from app.partner r where r.active and r.terms_asked is distinct from v and app.partner_terms_wait(r) for update loop
    update app.partner set terms_asked = v, terms_asked_on = app.today_toronto(), terms_step = 0 where id = pt.id returning * into pt;
    update app.todo set done_at = now() where source = 'partner_terms:' || pt.id and done_at is null;
    perform app.partner_terms_mail('partner_terms_to_sign', pt);
    n := n + 1;
  end loop;
  return n;
end $$;
-- a new partner is asked at once; a new email address is asked again
create function app.partner_terms_start() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if tg_when = 'BEFORE' then new.terms_asked := null; return new; end if;
  perform app.partner_terms_ask();
  return null;
end $$;
create trigger partner_terms_new_address before update of contact_email on app.partner for each row when (new.contact_email is distinct from old.contact_email) execute function app.partner_terms_start();
create trigger partner_terms_start after insert or update of contact_email, active on app.partner for each row execute function app.partner_terms_start();

create function app.partner_ends_start() returns void language sql security definer set search_path = app, pg_temp as $$
  update app.partner set active = false where active and ends_on < app.today_toronto() $$;
create function app.partner_terms_tick() returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare pt app.partner; v_days integer; v_first integer := greatest(app.setting_num('partner_terms_remind_days', 3)::integer, 1); v_second integer := greatest(app.setting_num('partner_terms_remind_again_days', 7)::integer, v_first + 1);
  v_todo integer := greatest(app.setting_num('partner_terms_todo_days', 10)::integer, v_second);
begin
  perform app.partner_ends_start();
  perform app.partner_terms_ask();
  for pt in select * from app.partner r where r.active and r.terms_step < 3 and r.terms_asked is not null and app.partner_terms_wait(r) for update loop
    v_days := app.today_toronto() - pt.terms_asked_on;
    if pt.contact_email is not null and pt.terms_step < 2 then
      continue when v_days < case pt.terms_step when 0 then v_first else v_second end;
      update app.partner set terms_step = terms_step + 1 where id = pt.id returning * into pt;
      perform app.partner_terms_mail('partner_terms_reminder', pt);
    elsif pt.contact_email is null or v_days >= v_todo then
      update app.partner set terms_step = 3 where id = pt.id;
      insert into app.todo (title, due, priority, source, url) values (left(case when pt.contact_email is null then 'Send ' || pt.name || ' the link to their page: they have terms to sign and no email address'
        else pt.name || ' has not signed the partner terms after two reminders. Call them' end, 160), app.today_toronto(), 2, 'partner_terms:' || pt.id, '/admin/growth?on=' || pt.id);
      perform app.live_bump(array['todos']);
    end if;
  end loop;
end $$;
select pg_temp.patch_fn('app.growth_tick()'::regprocedure, $o$  perform app.partner_commission_start();
$o$, $n$  perform app.partner_commission_start();
  perform app.partner_terms_tick();
$n$);

-- ================================================================ 4. the partner's page: sign, end
create function app.partner_ending_tell(pt app.partner) returns void language sql security definer set search_path = app, pg_temp as $$
  select app.notify('partner_ending', pt.contact_email, jsonb_build_object('partner_name', pt.name, 'partner_token', pt.token, 'stays', pt.ends_on is null, 'last_day', coalesce(to_char(pt.ends_on, 'FMMonth FMDD, YYYY'), '')),
    'partner-ending:' || pt.id || ':' || extract(epoch from now())::bigint || ':' || coalesce(pt.ends_on::text, 'stays')) $$;
create function app.partner_end_do(p_id uuid, p_by text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare pt app.partner; v_last text;
begin
  select * into pt from app.partner where id = p_id for update;
  if pt.id is null then raise exception 'That partner was not found.' using errcode = 'P0001'; end if;
  if not pt.active then raise exception 'This partnership has already ended.' using errcode = 'P0001'; end if;
  if pt.ends_on is not null then raise exception 'This partnership already ends on %.', to_char(pt.ends_on, 'FMMonth FMDD, YYYY') using errcode = 'P0001'; end if;
  update app.partner set ends_on = app.today_toronto() + greatest(app.setting_num('partner_end_days', 14)::integer, 0), ended_by = p_by where id = pt.id returning * into pt;
  v_last := to_char(pt.ends_on, 'FMMonth FMDD, YYYY');
  if not app.partner_terms_wait(pt) then update app.todo set done_at = now() where source = 'partner_terms:' || pt.id and done_at is null; end if;
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.staff_now()::text, 'partner'), 'partner_end', pt.id::text, jsonb_build_object('by', p_by, 'last_day', pt.ends_on));
  perform app.partner_ending_tell(pt);
  if p_by = 'partner' then
    perform app.notify_staff('staff_partner_ending', array['admin'], jsonb_build_object('partner_name', pt.name, 'partner_id', pt.id, 'last_day', v_last), pt.name || ' ends the partnership. Last day: ' || v_last, '/admin/growth?on=' || pt.id, 'normal', 'partner-ending:' || pt.id || ':' || pt.ends_on);
  end if;
  perform app.emit('partner.ending', 'partner', pt.id::text, '{}'::jsonb, 'Partnership with ' || pt.name || ' ends. Last day: ' || v_last, '/admin/growth?on=' || pt.id);
  return jsonb_build_object('ok', true, 'last_day', v_last);
end $$;
create function app.partner_end(p jsonb) returns jsonb language sql security definer set search_path = app, pg_temp as $$ select app.partner_end_do((p ->> 'id')::uuid, 'staff') $$;
/* the partnership goes on, or starts again */
create function app.partner_keep(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare pt app.partner;
begin
  select * into pt from app.partner where id = (p ->> 'id')::uuid for update;
  if pt.id is null then raise exception 'That partner was not found.' using errcode = 'P0001'; end if;
  if pt.active and pt.ends_on is null then raise exception 'This partnership is not ending.' using errcode = 'P0001'; end if;
  update app.partner set ends_on = null, ended_by = null, active = true where id = pt.id returning * into pt;
  perform app.partner_ending_tell(pt);
  perform app.emit('partner.kept', 'partner', pt.id::text, '{}'::jsonb, 'Partnership with ' || pt.name || ' goes on', '/admin/growth?on=' || pt.id);
  return jsonb_build_object('ok', true);
end $$;

create function app.partner_sign(pt app.partner, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare t app.legal_text := app.partner_terms_now(); v_body text; v_sha text; v_name text := regexp_replace(btrim(coalesce(p ->> 'name', '')), '\s+', ' ', 'g'); v_title text := regexp_replace(btrim(coalesce(p ->> 'title', '')), '\s+', ' ', 'g');
begin
  if t.version is null then raise exception 'There is nothing to sign right now.' using errcode = 'P0001'; end if;
  if app.partner_signed_version(pt.id) >= t.version then raise exception 'You have already signed these terms.' using errcode = 'P0001'; end if;
  if length(v_name) < 3 or position(' ' in v_name) = 0 then raise exception 'Type your full legal name to sign.' using errcode = 'P0001'; end if;
  if length(v_title) < 2 then raise exception 'Your role at the business is required.' using errcode = 'P0001'; end if;
  if coalesce((p ->> 'agree')::boolean, false) is not true then raise exception 'Tick the box to agree to the terms and to sign electronically.' using errcode = 'P0001'; end if;
  v_body := app.partner_terms_text(pt, t.body_md); v_sha := encode(sha256(convert_to(v_body, 'UTF8')), 'hex');
  if p ->> 'sha256' is distinct from v_sha then raise exception 'The terms changed while this page was open. Open the page again and read them once more.' using errcode = 'P0001'; end if;
  insert into app.partner_signature (partner_id, version, title, body, sha256, signer_name, signer_title, signer_email, consent_text, signer_ip_key, signer_ua)
  values (pt.id, t.version, t.title, v_body, v_sha, left(v_name, 120), left(v_title, 80), pt.contact_email, p ->> 'consent', left(p ->> 'ip_key', 64), left(p ->> 'ua', 200));
  update app.todo set done_at = now() where source = 'partner_terms:' || pt.id and done_at is null;
  insert into app.audit_log (actor, action, subject, detail) values ('partner', 'partner_terms_signed', pt.id::text, jsonb_build_object('version', t.version, 'sha256', v_sha));
  perform app.partner_terms_mail('partner_terms_signed', pt);
  perform app.emit('partner.signed', 'partner', pt.id::text, jsonb_build_object('version', t.version), pt.name || ' signed the partner terms, version ' || t.version, '/admin/growth?on=' || pt.id);
  perform app.live_bump(array['todos']);
  return jsonb_build_object('ok', true);
end $$;
/* what a partner does on their private page */
create function app.partner_act(p_token text, p_action text, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare pt app.partner;
begin
  select * into pt from app.partner where token = p_token and length(p_token) >= 32 for update;
  if pt.id is null then raise exception 'That page was not found.' using errcode = 'P0001'; end if;
  case p_action when 'sign' then return app.partner_sign(pt, p); when 'end' then return app.partner_end_do(pt.id, 'partner'); else raise exception 'That action is not available.' using errcode = 'P0001'; end case;
end $$;
/* a signed copy, for the partner and for us: the newest, or the one of a version */
create function app.partner_terms_copy(p_token text, p_version integer default null) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('partner', pt.name, 'version', g.version, 'title', g.title, 'body', g.body, 'sha256', g.sha256, 'name', g.signer_name, 'role', g.signer_title, 'email', g.signer_email, 'consent', g.consent_text, 'signed_at', g.signed_at)
  from app.partner pt join app.partner_signature g on g.partner_id = pt.id where pt.token = p_token and length(p_token) >= 32 and (p_version is null or g.version = p_version) order by g.version desc limit 1 $$;
/* the terms of one partner, for their page and for the list of partners */
create function app.partner_terms_state(pt app.partner) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select case when t.version is null and s.v = 0 then null else jsonb_build_object('version', t.version, 'wait', app.partner_terms_wait(pt), 'again', s.v > 0, 'asked_on', to_char(pt.terms_asked_on, 'FMMonth FMDD'),
    'sign_by', case when t.approved_at > pt.created_at then to_char(t.sign_by, 'FMMonth FMDD, YYYY') end, 'late', t.approved_at <= pt.created_at or t.sign_by < app.today_toronto(),
    'copies', (select coalesce(jsonb_agg(jsonb_build_object('version', g.version, 'name', g.signer_name, 'at', g.signed_at) order by g.version desc), '[]'::jsonb) from app.partner_signature g where g.partner_id = pt.id)) end
  from app.partner_terms_now() t, (select app.partner_signed_version(pt.id) v) s $$;
select pg_temp.patch_fn('app.partner_portal(text)'::regprocedure, $o$'active', pt.active,$o$, $n$'active', pt.active and coalesce(pt.ends_on >= app.today_toronto(), true), 'ends_on', to_char(pt.ends_on, 'FMMonth FMDD, YYYY'),
    'end_days', greatest(app.setting_num('partner_end_days', 14)::integer, 0), 'held_cents', app.partner_held_cents(pt),
    'terms', app.partner_terms_state(pt) || case when app.partner_terms_wait(pt) then (select jsonb_build_object('title', t.title, 'body', x.b, 'sha256', encode(sha256(convert_to(x.b, 'UTF8')), 'hex')) from app.partner_terms_now() t, lateral (select app.partner_terms_text(pt, t.body_md) b) x) else '{}'::jsonb end,$n$);
select pg_temp.patch_fn('app.partners_list(jsonb)'::regprocedure, $o$'active', pt.active,$o$, $n$'active', pt.active, 'ends_on', to_char(pt.ends_on, 'FMMonth FMDD, YYYY'), 'held_cents', app.partner_held_cents(pt), 'held_why', app.partner_held_why(pt), 'terms', app.partner_terms_state(pt),$n$);

-- ================================================================ 5. the money
-- the sale that is paid on the last day still earns, the one after it does not
select pg_temp.patch_fn('app.partner_earn()'::regprocedure, $o$    perform app.partner_commission_start();$o$, $n$    perform app.partner_commission_start();
    perform app.partner_ends_start();$n$);
-- what is earned without current signed terms waits on the statement (0184) like a sale that is not settled: never checked, approved or paid before they sign
select pg_temp.patch_fn('app.partner_earning_wait(uuid)'::regprocedure, $o$  select case$o$, $n$  select case
    when exists (select 1 from app.partner_earning e join app.partner pt on pt.id = e.partner_id where e.sale_id = p_sale and e.paid_at is null and e.earned_at >= app.partner_held_from(pt)) then 'The partner program terms are not signed yet'$n$);
select pg_temp.patch_fn('app.partner_pay(jsonb)'::regprocedure, $o$  if n = 0 then raise$o$, $n$  if n = 0 and (select app.partner_held_cents(pt) > 0 from app.partner pt where pt.id = (p ->> 'id')::uuid) then
    raise exception '% It is paid once they sign.', (select app.partner_held_why(pt) from app.partner pt where pt.id = (p ->> 'id')::uuid) using errcode = 'P0001';
  end if;
  if n = 0 then raise$n$);
-- saving a partner (a new address, a new amount) never starts a partnership again that ended
select pg_temp.patch_fn('app.partner_save(jsonb)'::regprocedure, $o$  if o.id is not null then$o$, $n$  if o.id is not null then
    p := jsonb_build_object('active', o.active) || p;$n$);
/* Finance: what is owed to partners, and why some of it waits */
create function app.payout_partners(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'owed_cents', x.owed, 'held_cents', x.held, 'pay_cents', app.partner_to_pay(x.id), 'why', x.why) order by x.last desc), '[]'::jsonb)
  from (select pt.id, pt.name, app.partner_owed(pt.id) owed, app.partner_held_cents(pt) held, app.partner_held_why(pt) why, max(e.earned_at) last from app.partner pt join app.partner_earning e on e.partner_id = pt.id and e.paid_at is null group by pt.id) x $$;

insert into app.door_route (route, fn, roles, refusal) values
  ('admin_do:partner_end', 'app.partner_end', null, null), ('admin_do:partner_keep', 'app.partner_keep', null, null),
  ('staff_read:payout_partners', 'app.payout_partners', array['finance'], 'This is for Finance and administrators.');

-- ================================================================ 6. "available", never "free", for a time nobody has taken
select pg_temp.patch_fn('app.call_link_send(jsonb)'::regprocedure, 'There is no free ', 'There is no available ');

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and (p.proname ~ '^partner_(terms|signed|held|end|ends|ending|keep|sign|act)' or p.proname = 'payout_partners') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
grant execute on function app.partner_act(text, text, jsonb), app.partner_terms_copy(text, integer) to service_role;
revoke all on app.partner_signature from public, anon, authenticated;

update app.schema_marker set version = 186, applied_at = now();
