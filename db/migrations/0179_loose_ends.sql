-- 0179: loose ends (almash REQ-150). See docs/changes/2027-01-02-0179_loose_ends.md.
--   1. A seller corrects the name on their account. The old name is kept, an approved ID is looked at again, and a payout starts over.
--   2. Staff ask for a new signature on the bill of sale until the sale is paid. The old copy is kept and marked replaced. Nothing is
--      paid before the seller signs again, signed in to the account, with the name on the account.
--   3. A request gets a new offer when its sale ended without a purchase. The old sale stays on the request.
--   4. A failed job stays visible until its next good run, and a repair that switched itself off comes back (kit 0.123.0, 0.124.0; REQ-158).
-- Nothing goes to old rows: no email, notice or alert is made here.
-- locks-ok: two indexes on the small sale table, and new tables.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ---------------------------------------------------------------- 1. the name on the account
-- The same name written another way: capitals, spaces, points, hyphens and apostrophes do not count. Every letter does.
create function app.name_key(p text) returns text language sql immutable set search_path = app, pg_temp as $$
  select btrim(regexp_replace(lower(translate(coalesce(p, ''), '-.,''`' || chr(8217), ' ')), '\s+', ' ', 'g')) $$;

create table app.seller_rename (
  id         bigint generated always as identity primary key,
  seller_id  uuid not null references app.seller (id) on delete cascade,
  old_name   text not null,
  new_name   text not null,
  id_cleared boolean not null,
  at         timestamptz not null default now()
);
create index seller_rename_seller on app.seller_rename (seller_id, at desc);
alter table app.seller_rename enable row level security;

-- A payout that was prepared or approved for other facts goes back to Finance. One the bank already has is not touched.
create function app.payouts_start_over(p_seller uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.payout_awx_unqueue_seller(p_seller);
  update app.payout set status = 'due', prepared_by = null, prepared_at = null, approved_by = null, approved_at = null
   where seller_id = p_seller and kind = 'payout' and status in ('ready', 'approved', 'failed') and awx_queued_at is null;
end $$;

-- Every way a name changes comes through here: the profile, a signature on another sale, a merge.
create function app.seller_renamed() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.sale; c app.identity_check; v_clear boolean;
begin
  if new.deleted_at is not null or nullif(btrim(coalesce(old.name, '')), '') is null or nullif(btrim(coalesce(new.name, '')), '') is null or app.name_key(old.name) = app.name_key(new.name) then return new; end if;
  v_clear := coalesce(old.id_verified_until > now(), false);
  insert into app.seller_rename (seller_id, old_name, new_name, id_cleared) values (new.id, old.name, new.name, v_clear);
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.staff_now()::text, 'seller'), 'seller_renamed', new.id::text, jsonb_build_object('id_cleared', v_clear));
  perform app.payouts_start_over(new.id);
  select * into s from app.sale where seller_id = new.id and app.dc_open_sale(status) order by created_at desc limit 1;
  if v_clear then
    -- the ID was approved for the old name
    new.id_verified_at := null; new.id_verified_until := null;
    select * into c from app.identity_check where seller_id = new.id and status = 'approved' order by created_at desc limit 1;
    if exists (select 1 from app.document where id = c.doc_id and purged_at is null) then
      update app.document set purge_after = null where seller_id = new.id and kind in ('id_front', 'id_back') and purged_at is null;
      insert into app.identity_check (seller_id, sale_id, doc_id) values (new.id, coalesce(s.id, c.sale_id), c.doc_id) on conflict (seller_id) where status = 'pending' do nothing;
      perform app.notify_staff('staff_identity_review', array['finance'], jsonb_build_object('sale_code', coalesce(s.code, '')), 'A seller changed their name: look at the ID again', '/staff/identity', 'normal', 'id-renamed:' || new.id || ':' || extract(epoch from clock_timestamp())::bigint);
    elsif s.id is not null and app.setting_bool('id_check_required', true) then
      perform app.notify('seller_identity_needed', app.sale_email(s), app.sale_vars(s), 'id-renamed:' || s.id || ':' || extract(epoch from clock_timestamp())::bigint);
    end if;
  end if;
  if s.id is not null then
    perform app.notify_staff('staff_seller_renamed', array['sales', 'intake', 'finance'], app.sale_vars(s) || jsonb_build_object('old_name', left(old.name, 120), 'new_name', left(new.name, 120), 'id_again', v_clear),
      'A seller changed their name: ' || s.code, '/staff/sales/' || s.id, 'normal', 'renamed:' || s.id || ':' || extract(epoch from clock_timestamp())::bigint);
  end if;
  perform app.live_bump(array['sales', 'payouts', 'identity']);
  return new;
end $$;
create trigger seller_renamed before update of name on app.seller for each row when (old.name is distinct from new.name) execute function app.seller_renamed();

create function app.seller_name_save(p_seller uuid, p_name text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.seller; v text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  select * into s from app.seller where id = p_seller and deleted_at is null for update;
  if s.id is null then raise exception 'That account was not found.' using errcode = 'P0001'; end if;
  if length(v) < 3 or length(v) > 120 or position(' ' in v) = 0 or v ~ '[0-9@<>/\\{}|_=+*#:;!?%$]' then raise exception 'Type your first and last name as on your ID.' using errcode = 'P0001'; end if;
  if s.name is not distinct from v then return jsonb_build_object('ok', true, 'id_again', false); end if;
  update app.seller set name = v where id = p_seller;
  if app.name_key(s.name) <> app.name_key(v) then
    perform app.notify('account_security_notice', s.email, jsonb_build_object('first_name', app.first_name(v), 'what', 'The name on your account was changed'), null);
  end if;
  return jsonb_build_object('ok', true, 'id_again', coalesce(s.id_verified_until > now(), false) and app.name_key(s.name) <> app.name_key(v));
end $$;

-- names leave with the account
select pg_temp.patch_fn('app.seller_delete(uuid)'::regprocedure, $o$  delete from app.seller_device where seller_id = p_seller;$o$, $n$  delete from app.seller_device where seller_id = p_seller;
  delete from app.seller_rename where seller_id = p_seller;$n$);
select pg_temp.patch_fn('app.seller_merge(jsonb)'::regprocedure, $o$  delete from app.seller_device where seller_id = m.id;$o$, $n$  delete from app.seller_device where seller_id = m.id;
  update app.seller_rename set seller_id = k.id where seller_id = m.id;$n$);

-- ---------------------------------------------------------------- 2. the bill of sale, signed again
-- Each copy that was replaced, as it was signed. signed_again_at is empty while we wait for the seller.
create table app.agreement_replaced (
  id               uuid primary key,
  sale_id          uuid not null references app.sale (id) on delete cascade,
  kind             text not null,
  template_version integer not null,
  body             text not null,
  sha256           text not null,
  signer_name      text not null,
  signer_title     text,
  signer_email     text,
  declarations     jsonb not null,
  signer_ip_key    text,
  signer_ua        text,
  signed_at        timestamptz not null,
  reason           text not null check (length(reason) between 5 and 300),
  asked_by         uuid references app.staff (id),
  replaced_at      timestamptz not null default now(),
  signed_again_at  timestamptz
);
create index agreement_replaced_sale on app.agreement_replaced (sale_id, replaced_at desc);
create index agreement_replaced_asked_by on app.agreement_replaced (asked_by);
create unique index agreement_replaced_open on app.agreement_replaced (sale_id) where signed_again_at is null;
alter table app.agreement_replaced enable row level security;
create function app.agreement_replaced_kept() returns trigger language plpgsql set search_path = app, pg_temp as $$
begin
  if tg_op = 'DELETE' then
    if exists (select 1 from app.sale where id = old.sale_id) then raise exception 'A signed agreement is kept.' using errcode = 'P0001'; end if;
    return old;
  end if;
  if old.signed_again_at is not null or new.signed_again_at is null or to_jsonb(new) - 'signed_again_at' is distinct from to_jsonb(old) - 'signed_again_at' then
    raise exception 'A signed agreement cannot be changed.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger agreement_replaced_kept before update or delete on app.agreement_replaced for each row execute function app.agreement_replaced_kept();
-- A signed copy leaves app.agreement only when it is kept above, or with its whole sale.
create function app.agreement_kept() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if exists (select 1 from app.sale where id = old.sale_id) and not exists (select 1 from app.agreement_replaced where id = old.id and sha256 = old.sha256) then
    raise exception 'A signed agreement is kept.' using errcode = 'P0001';
  end if;
  return old;
end $$;
create trigger agreement_kept before delete on app.agreement for each row execute function app.agreement_kept();

create function app.sign_again_open(s app.sale) returns app.agreement_replaced language sql stable security definer set search_path = app, pg_temp as $$
  select r from app.agreement_replaced r where r.sale_id = s.id and r.signed_again_at is null and app.dc_open_sale(s.status) $$;
create function app.bill_again_text(s app.sale, p_name text, p_address text, p_method text) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select app.bill_of_sale_text(s, p_name, p_address, p_method) || E'\n\nThis copy replaces the one signed by ' || r.signer_name || ' on ' || to_char(r.signed_at at time zone 'America/Toronto', 'FMMonth FMDD, YYYY') || '.'
    from app.agreement_replaced r where r.sale_id = s.id and r.signed_again_at is null $$;

-- Staff ask. Asked again while we wait, it sends the link once more.
create function app.sale_sign_again_ask(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.sale; a app.agreement; r app.agreement_replaced; v_why text := regexp_replace(btrim(coalesce(p ->> 'reason', '')), '\s+', ' ', 'g');
begin
  -- a payout takes its own row first and then the sale: the same order here
  perform 1 from app.payout where sale_id = (p ->> 'id')::uuid order by id for update;
  select * into s from app.sale where id = (p ->> 'id')::uuid for update;
  if s.id is null then raise exception 'That sale was not found.' using errcode = 'P0001'; end if;
  if not app.dc_open_sale(s.status) then raise exception 'A new signature can be asked for from acceptance until the sale is paid out.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.payout where sale_id = s.id and (status = 'sent' or request_id is not null or transfer_id is not null)) then
    raise exception 'The payout is already with the bank. Take it off Airwallex first.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from app.seller where id = s.seller_id and deleted_at is null) then raise exception 'This sale has no seller account, so nobody can sign.' using errcode = 'P0001'; end if;
  if not app.email_may_send(app.sale_email(s), 'transactional') then raise exception 'Email to this address does not arrive. Call or text this seller.' using errcode = 'P0001'; end if;
  r := app.sign_again_open(s);
  if r.id is null then
    select * into a from app.agreement where sale_id = s.id for update;
    if a.id is null then raise exception 'The seller has not signed the bill of sale yet.' using errcode = 'P0001'; end if;
    if length(v_why) not between 5 and 300 then raise exception 'Say what is wrong with the signed copy. The seller reads it.' using errcode = 'P0001'; end if;
    perform app.contact_out_check(v_why, '');
    insert into app.agreement_replaced (id, sale_id, kind, template_version, body, sha256, signer_name, signer_title, signer_email, declarations, signer_ip_key, signer_ua, signed_at, reason, asked_by)
    values (a.id, a.sale_id, a.kind, a.template_version, a.body, a.sha256, a.signer_name, a.signer_title, a.signer_email, a.declarations, a.signer_ip_key, a.signer_ua, a.signed_at, v_why, app.staff_now()) returning * into r;
    delete from app.agreement where id = a.id;
    update app.payout set awx_queued_at = null, awx_queued_by = null, bank_id = null where sale_id = s.id and kind = 'payout' and status in ('ready', 'approved') and awx_queued_at is not null;
    update app.payout set status = 'due', prepared_by = null, prepared_at = null, approved_by = null, approved_at = null where sale_id = s.id and kind = 'payout' and status in ('ready', 'approved', 'failed');
    insert into app.sale_note (sale_id, author, body) values (s.id, app.staff_now(), 'Asked the seller to sign the bill of sale again: ' || v_why);
    insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.staff_now()::text, 'system'), 'bill_of_sale_replaced', s.code, jsonb_build_object('agreement', a.id, 'sha256', a.sha256));
    perform app.emit('sale.sign_again', 'sale', s.id::text, '{}'::jsonb, 'New signature asked for: ' || s.code, '/staff/sales/' || s.id);
  elsif exists (select 1 from app.notification_outbox where code = 'bill_of_sale_ready' and vars ->> 'sale_id' = s.id::text and created_at > now() - interval '10 minutes') then
    raise exception 'The link went out a few minutes ago. Give it ten minutes to arrive.' using errcode = 'P0001';
  end if;
  perform app.notify('bill_of_sale_ready', app.sale_email(s), app.sale_vars(s) || jsonb_build_object('reason', r.reason), 'sign-again:' || r.id || ':' || extract(epoch from clock_timestamp())::bigint);
  perform app.live_bump(array['sales', 'payouts', 'intake']);
  return jsonb_build_object('ok', true);
end $$;
insert into app.door_route (route, fn, roles, refusal) values ('staff_do:sale_sign_again', 'app.sale_sign_again_ask', array['sales', 'finance'], 'Asking for a new signature is for Sales, Finance and Admin.');

-- The address and the four declarations, one rule for the first signature and the next one.
create function app.sign_address(a jsonb) returns jsonb language plpgsql immutable set search_path = app, pg_temp as $$
begin
  if nullif(trim(a ->> 'line1'), '') is null or nullif(trim(a ->> 'city'), '') is null or nullif(trim(a ->> 'province'), '') is null or upper(replace(coalesce(a ->> 'postal', ''), ' ', '')) !~ '^[A-Z][0-9][A-Z][0-9][A-Z][0-9]$' then
    raise exception 'Your street address, city, province and postal code are required.' using errcode = 'P0001';
  end if;
  return jsonb_build_object('line1', trim(a ->> 'line1'), 'line2', nullif(trim(a ->> 'line2'), ''), 'city', trim(a ->> 'city'), 'province', upper(trim(a ->> 'province')), 'postal', upper(trim(a ->> 'postal')));
end $$;
create function app.sign_declared(p jsonb) returns void language plpgsql immutable set search_path = app, pg_temp as $$
begin
  if not (coalesce((p #>> '{declares,owner}')::boolean, false) and coalesce((p #>> '{declares,not_stolen}')::boolean, false) and coalesce((p #>> '{declares,signed_out}')::boolean, false) and coalesce((p #>> '{declares,truthful}')::boolean, false)) then
    raise exception 'Tick each of the four declarations to sign.' using errcode = 'P0001';
  end if;
end $$;
select pg_temp.patch_fn('app.sale_accept(uuid,jsonb,text)'::regprocedure, $o$  if nullif(trim(a ->> 'line1'), '') is null or nullif(trim(a ->> 'city'), '') is null or nullif(trim(a ->> 'province'), '') is null or upper(replace(coalesce(a ->> 'postal', ''), ' ', '')) !~ '^[A-Z][0-9][A-Z][0-9][A-Z][0-9]$' then
    raise exception 'Your street address, city, province and postal code are required.' using errcode = 'P0001';
  end if;$o$, $n$  a := app.sign_address(a);$n$);
select pg_temp.patch_fn('app.sale_accept(uuid,jsonb,text)'::regprocedure, $o$  if not (coalesce((p #>> '{declares,owner}')::boolean, false) and coalesce((p #>> '{declares,not_stolen}')::boolean, false) and coalesce((p #>> '{declares,signed_out}')::boolean, false) and coalesce((p #>> '{declares,truthful}')::boolean, false)) then
    raise exception 'Tick each of the four declarations to sign.' using errcode = 'P0001';
  end if;$o$, $n$  perform app.sign_declared(p);$n$);
select pg_temp.patch_fn('app.sale_accept(uuid,jsonb,text)'::regprocedure, $o$address = jsonb_build_object('line1', trim(a ->> 'line1'), 'line2', nullif(trim(a ->> 'line2'), ''), 'city', trim(a ->> 'city'), 'province', upper(trim(a ->> 'province')), 'postal', upper(trim(a ->> 'postal')))$o$, $n$address = a$n$);
-- the private link signs an offer; a sale that was signed before is signed again only in the account
select pg_temp.patch_fn('app.sale_accept(uuid,jsonb,text)'::regprocedure, $o$  if s.status = 'accepted' and not exists$o$, $n$  if exists (select 1 from app.agreement_replaced where sale_id = s.id) then raise exception 'Sign in to your account to sign the bill of sale again.' using errcode = 'P0001'; end if;
  if s.status = 'accepted' and not exists$n$);

-- The seller signs again: signed in, with the name on the account. Price and way to be paid stay as they are.
create function app.sale_sign_again(p_sale uuid, p_seller uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.sale; x app.seller; r app.agreement_replaced; a jsonb; v_addr text; v_body text; v_sha text; v_name text := regexp_replace(btrim(coalesce(p ->> 'name', '')), '\s+', ' ', 'g'); v_vars jsonb;
begin
  select * into s from app.sale where id = p_sale for update;
  if p_seller is null or s.seller_id is distinct from p_seller then raise exception 'Sign in to your account to sign the bill of sale again.' using errcode = 'P0001'; end if;
  r := app.sign_again_open(s);
  if r.id is null then raise exception 'Nothing waits for your signature on this sale.' using errcode = 'P0001'; end if;
  select * into x from app.seller where id = p_seller and deleted_at is null for update;
  if nullif(btrim(coalesce(x.name, '')), '') is null then raise exception 'Add your name under Payout details and password first, then sign.' using errcode = 'P0001'; end if;
  if v_name = '' then raise exception 'Type your full legal name to sign.' using errcode = 'P0001'; end if;
  if app.name_key(v_name) <> app.name_key(x.name) then raise exception 'Sign with the name on your account: %. Is that name wrong? Correct it under Payout details and password first.', x.name using errcode = 'P0001'; end if;
  a := app.sign_address(coalesce(p -> 'address', '{}'::jsonb));
  perform app.sign_declared(p);
  if s.kind = 'bulk' and length(coalesce(trim(p ->> 'signer_title'), '')) not between 2 and 80 then raise exception 'Your role at the company is required (for example Office manager or IT lead).' using errcode = 'P0001'; end if;
  v_addr := concat_ws(', ', a ->> 'line1', a ->> 'line2', a ->> 'city', a ->> 'province', a ->> 'postal');
  if x.payout_method = 'cheque' and x.payout_detail is distinct from v_addr then
    perform app.notify('account_security_notice', x.email, jsonb_build_object('first_name', app.first_name(x.name), 'what', 'The address your cheque goes to was changed'), null);
    perform app.payouts_start_over(x.id);
  end if;
  update app.seller set address = a, payout_detail = case when payout_method = 'cheque' then v_addr else payout_detail end where id = x.id;
  v_body := app.bill_again_text(s, v_name, v_addr, coalesce((select m ->> 'label' from jsonb_array_elements(app.payout_methods()) m where m ->> 'id' = x.payout_method), 'the way chosen in the account'));
  v_sha := encode(sha256(convert_to(v_body, 'UTF8')), 'hex');
  insert into app.agreement (sale_id, kind, template_version, body, sha256, signer_name, signer_title, signer_email, declarations, signer_ip_key, signer_ua)
  values (s.id, r.kind, (select version from app.legal_text where code = r.kind order by (status = 'approved') desc, version desc limit 1), v_body, v_sha,
    v_name, case when s.kind = 'bulk' then left(trim(p ->> 'signer_title'), 80) end, x.email, p -> 'declares', left(p ->> 'ip_key', 64), left(p ->> 'ua', 200));
  update app.agreement_replaced set signed_again_at = now() where id = r.id;
  insert into app.audit_log (actor, action, subject, detail) values ('seller', 'bill_of_sale_signed_again', s.code, jsonb_build_object('replaces', r.id, 'sha256', v_sha));
  v_vars := app.sale_vars(s) || jsonb_build_object('signer_name', v_name, 'signed_at', to_char(now() at time zone 'America/Toronto', 'FMMonth FMDD, YYYY at FMHH12:MI am'));
  perform app.notify('bill_of_sale_signed', x.email, v_vars, 'bos-signed-again:' || r.id);
  perform app.notify_staff('staff_bill_signed_again', array['sales', 'finance'], v_vars, 'Bill of sale signed again: ' || s.code, '/staff/sales/' || s.id, 'normal', 'bos-signed-again:' || r.id);
  perform app.emit('sale.signed_again', 'sale', s.id::text, '{}'::jsonb, 'Bill of sale signed again: ' || s.code, '/staff/sales/' || s.id);
  perform app.live_bump(array['sales', 'payouts', 'intake']);
  return jsonb_build_object('ok', true);
end $$;
select pg_temp.patch_fn('app.seller_act(text,uuid,uuid,text,jsonb)'::regprocedure, $o$    when 'decline' then$o$, $n$    when 'sign_again' then return app.sale_sign_again(v, case when p_token is null then p_seller end, p);
    when 'decline' then$n$);

insert into app.notification_type (code, audience, category, label) values
  ('staff_seller_renamed', 'staff', 'staff', 'A seller changed their name while a sale is open'),
  ('staff_bill_signed_again', 'staff', 'staff', 'A seller signed the bill of sale again');
update app.notification_type set label = 'Bill of sale to sign again', notice_title = 'Sign your bill of sale again', notice_body = 'We need a new signature for your {device_name}. Nothing is paid before you sign.' where code = 'bill_of_sale_ready';

-- what each page shows
create function app.bills_replaced(p_sale uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', signer_name, 'signed_at', signed_at, 'replaced_at', replaced_at, 'reason', reason) order by replaced_at desc), '[]'::jsonb) from app.agreement_replaced where sale_id = p_sale $$;
create function app.agreement_old_copy(p_sale uuid, p_id uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('body', body, 'sha256', sha256, 'signer_name', signer_name, 'signed_at', signed_at, 'replaced_at', replaced_at) from app.agreement_replaced where sale_id = p_sale and id = p_id $$;
select pg_temp.patch_fn('app.sale_view(app.sale)'::regprocedure, $o$  from (select 1) one left join app.seller x on x.id = s.seller_id $o$, $n$    || jsonb_build_object('sign_again', (select jsonb_build_object('reason', r.reason, 'asked_at', r.replaced_at, 'bill_text', app.bill_again_text(s, '[your name]', '[your address]', '[how you are paid]')) from app.sign_again_open(s) r where r.id is not null), 'replaced', app.bills_replaced(s.id))
  from (select 1) one left join app.seller x on x.id = s.seller_id $n$);
select pg_temp.patch_fn('app.sale_view(app.sale)'::regprocedure, $o$'bill_text', case when s.status in ('offered', 'requested', 'accepted') and not exists$o$, $n$'bill_text', case when s.status in ('offered', 'requested', 'accepted') and not exists (select 1 from app.agreement_replaced a where a.sale_id = s.id) and not exists$n$);
select pg_temp.patch_fn('app.sale_get(jsonb)'::regprocedure, $o$    'blockers', to_jsonb(app.payout_blockers(s.id)),$o$, $n$    'sign_again', (select jsonb_build_object('reason', r.reason, 'asked_at', r.replaced_at, 'by', (select name from app.staff where id = r.asked_by)) from app.sign_again_open(s) r where r.id is not null), 'replaced', app.bills_replaced(s.id),
    'renamed', (select jsonb_build_object('old', n.old_name, 'at', n.at) from app.seller_rename n where n.seller_id = s.seller_id and (app.dc_open_sale(s.status) or n.at > s.created_at) order by n.at desc limit 1),
    'same_request', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'code', o.code, 'status', o.status, 'newer', o.created_at > s.created_at) order by o.created_at desc), '[]'::jsonb) from app.sale o where o.lead_id = s.lead_id and o.id <> s.id),
    'blockers', to_jsonb(app.payout_blockers(s.id)),$n$);
select pg_temp.patch_fn('app.sale_next(app.sale)'::regprocedure, $o$  select case s.status$o$, $n$  select case case when (app.sign_again_open(s)).id is not null then 'sign_again' else s.status end when 'sign_again' then 'Waiting for the seller to sign the bill of sale again'$n$);
select pg_temp.patch_fn('app.dc_sale_name_mismatch(uuid)'::regprocedure, $o$The seller signs again if it is wrong.$o$, $n$Is the signed name wrong? Ask for a new signature on the sale.$n$);
select pg_temp.patch_fn('app.dc_sale_name_mismatch(uuid)'::regprocedure, $o$not app.dc_same_name(a.signer_name, x.name)$o$, $n$app.name_key(a.signer_name) <> app.name_key(x.name)$n$);
-- a file for a bank shows every copy
select pg_temp.patch_fn('app.dispute_pack(jsonb)'::regprocedure, $o$    'identity', (select jsonb_build_object('status', c.status$o$, $n$    'agreements_replaced', app.bills_replaced(s.id),
    'identity', (select jsonb_build_object('status', c.status$n$);

-- ---------------------------------------------------------------- 3. a new offer after a sale that ended
-- Ended without a purchase, and no device of the seller is with us.
create function app.sale_over(p_status text) returns boolean language sql immutable set search_path = app, pg_temp as $$ select p_status in ('cancelled', 'declined', 'expired', 'returned') $$;
alter table app.sale drop constraint sale_lead_id_key;
create index sale_lead on app.sale (lead_id, created_at desc);
create unique index sale_lead_one_open on app.sale (lead_id) where status not in ('cancelled', 'declined', 'expired', 'returned');

-- The lead is open again when a new offer is made, and its history says why.
create function app.lead_offer_again(l app.lead) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare o app.sale;
begin
  select * into o from app.sale where lead_id = l.id order by created_at desc limit 1;
  if o.id is null then return; end if;
  if not app.sale_over(o.status) or exists (select 1 from app.sale where lead_id = l.id and not app.sale_over(status)) then
    raise exception '%', case when l.kind = 'bulk' then 'This enquiry already has its bulk deal.' else 'This request already has its offer. Open it to change or reopen it.' end using errcode = 'P0001';
  end if;
  if l.status = 'spam' then raise exception 'This lead is marked as spam. Open it again first.' using errcode = 'P0001'; end if;
  if l.status in ('won', 'lost') then update app.lead set status = 'contacted', closed_at = null, outcome_reason = null, updated_at = now() where id = l.id; end if;
  insert into app.lead_note (lead_id, author, body, kind) values (l.id, app.staff_now(), 'A new offer was started. The earlier sale ' || o.code || ' stays here: ' || replace(o.status, '_', ' ') || '.', 'status');
end $$;
select pg_temp.patch_fn('app.offer_create(jsonb)'::regprocedure, $o$  if exists (select 1 from app.sale where lead_id = l.id) then raise exception 'This request already has its offer. Open it to change or reopen it.' using errcode = 'P0001'; end if;$o$, $n$  perform app.lead_offer_again(l);$n$);
select pg_temp.patch_fn('app.bulk_deal_create(jsonb)'::regprocedure, $o$  if exists (select 1 from app.sale where lead_id = l.id) then raise exception 'This enquiry already has its bulk deal.' using errcode = 'P0001'; end if;$o$, $n$  perform app.lead_offer_again(l);
  select * into l from app.lead where id = l.id;$n$);
-- an agent makes the first offer only
select pg_temp.patch_fn('app._agent_guard(uuid,text,jsonb)'::regprocedure, $o$    if p_name <> 'lead_note_add' and l.owner_id is not null$o$, $n$    if p_name in ('offer_create', 'bulk_deal_create') and exists (select 1 from app.sale x where x.lead_id = l.id) then raise exception 'This request had an offer before. A person makes the next one: hand back.' using errcode = 'P0001'; end if;
    if p_name <> 'lead_note_add' and l.owner_id is not null$n$);
-- an older offer is not opened again beside a newer one
create function app.offer_newer_check(s app.sale) returns void language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v text := (select o.code from app.sale o where o.lead_id = s.lead_id and o.id <> s.id and (o.created_at > s.created_at or not app.sale_over(o.status)) order by o.created_at desc limit 1);
begin
  if v is not null then raise exception 'This request has a newer offer, %. Use that one.', v using errcode = 'P0001'; end if;
end $$;
select pg_temp.patch_fn('app.offer_send(jsonb)'::regprocedure, $o$  if s.status not in ('requested', 'expired', 'declined') then raise exception 'This offer has already been sent.' using errcode = 'P0001'; end if;$o$, $n$  if s.status not in ('requested', 'expired', 'declined') then raise exception 'This offer has already been sent.' using errcode = 'P0001'; end if;
  perform app.offer_newer_check(s);$n$);
select pg_temp.patch_fn('app.bulk_offer_send(jsonb)'::regprocedure, $o$  if s.status not in ('requested', 'expired', 'declined') then raise exception 'This offer has already been sent.' using errcode = 'P0001'; end if;$o$, $n$  if s.status not in ('requested', 'expired', 'declined') then raise exception 'This offer has already been sent.' using errcode = 'P0001'; end if;
  perform app.offer_newer_check(s);$n$);
-- where one sale of a request is read, it is the one that counts: the open one, else the latest
create function app.lead_sale(p_lead uuid) returns app.sale language sql stable security definer set search_path = app, pg_temp as $$
  select s from app.sale s where s.lead_id = p_lead order by app.sale_over(s.status), s.created_at desc limit 1 $$;
select pg_temp.patch_fn('app.accept_now(text)'::regprocedure, $o$  select id, token into v_id, v_token from app.sale where lead_id = l.id;$o$, $n$  select s.id, s.token into v_id, v_token from app.lead_sale(l.id) s;$n$);
select pg_temp.patch_fn('app.my_request(text)'::regprocedure, $o$(select s.token from app.sale s where s.lead_id = l.id and s.status <> 'requested')$o$, $n$(select s.token from app.sale s where s.lead_id = l.id and s.status <> 'requested' order by app.sale_over(s.status), s.created_at desc limit 1)$n$);
select pg_temp.patch_fn('app.cx_comms(jsonb)'::regprocedure, $o$select * into v_sale from app.sale where lead_id = v_lead.id;$o$, $n$select * into v_sale from app.lead_sale(v_lead.id);$n$);
select pg_temp.patch_fn('app.business_list(jsonb)'::regprocedure, $o$left join app.sale s on s.lead_id = l.id$o$, $n$left join lateral app.lead_sale(l.id) s on true$n$);

-- ---------------------------------------------------------------- 4. failed jobs stay visible, repairs come back
select pg_temp.patch_fn('app.heal_signals(timestamptz)'::regprocedure, $o$where not t.ok and t.at > p_now - interval '2 hours' and t.job <> 'heal'$o$, $n$where not t.ok and t.job <> 'heal'$n$);
select pg_temp.patch_fn('app.heal_signals(timestamptz)'::regprocedure, $o$a job whose latest run failed in the last 2 hours$o$, $n$a job whose latest run failed$n$);
select pg_temp.patch_fn('app.heal_tick_report(jsonb,timestamptz)'::regprocedure, $o$    continue when coalesce(r ->> 'name', '')$o$, $n$    if jsonb_typeof(r -> 'plan') = 'array' and r -> 'plan' <> '[]' then delete from app.heal_tick_run t where not t.ok and not (r -> 'plan' ? t.job); end if;
    continue when coalesce(r ->> 'name', '')$n$);
delete from app.heal_tick_run where not ok and at < now() - interval '8 days';
create table app.heal_tick_fail (
  job  text not null,
  hour timestamptz not null,
  n    integer not null default 1,
  primary key (job, hour)
);
alter table app.heal_tick_fail enable row level security;
revoke all on app.heal_tick_fail from public, anon, authenticated;

create function app.heal_tick_count() returns trigger
language plpgsql set search_path = app, pg_temp as $$
begin
  if not new.ok and (tg_op = 'INSERT' or new.at is distinct from old.at) then
    insert into app.heal_tick_fail as f (job, hour) values (new.job, date_trunc('hour', new.at)) on conflict (job, hour) do update set n = f.n + 1;
    delete from app.heal_tick_fail where job = new.job and hour < new.at - interval '2 days';
  end if;
  new.fails_24h := coalesce((select sum(f.n) from app.heal_tick_fail f where f.job = new.job and f.hour > new.at - interval '24 hours'), 0);
  return new;
end $$;
revoke all on function app.heal_tick_count() from public, anon, authenticated;
grant execute on function app.heal_tick_count() to service_role;
-- an insert that meets an existing row goes on as its update, so the failure is counted there and not twice
create trigger heal_tick_count_new after insert on app.heal_tick_run for each row when (not new.ok) execute function app.heal_tick_count();
create trigger heal_tick_count before update on app.heal_tick_run for each row execute function app.heal_tick_count();
update app.heal_tick_run set fails_24h = 0 where fails_24h <> 0;

-- a repair that is on again, by itself or by an Admin, asks nobody any more
create function app.heal_on_again() returns trigger
language plpgsql set search_path = app, pg_temp as $$
begin
  update app.todo set done_at = now() where source = 'heal_breaker:' || new.id and done_at is null;
  return null;
end $$;
revoke all on function app.heal_on_again() from public, anon, authenticated;
grant execute on function app.heal_on_again() to service_role;
create trigger heal_on_again after update of enabled on app.heal_playbook for each row when (new.enabled and not old.enabled) execute function app.heal_on_again();
update app.todo t set done_at = now() where t.done_at is null and exists (select 1 from app.heal_playbook b where b.enabled and t.source = 'heal_breaker:' || b.id);

create function app.heal_tidy(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare p record; n integer := 0;
begin
  -- what an Admin switched off stays off
  for p in update app.heal_playbook b set enabled = true, disabled_at = null, disabled_reason = null, updated_at = p_now,
                  consecutive_failures = greatest((select breaker_failures from app.heal_setting) - 1, 0)
            where not b.enabled and b.disabled_reason like '%circuit breaker%' and b.disabled_at < p_now - interval '7 days' returning b.id loop
    perform app.heal_audit('heal_back_on', 'heal_playbook:' || p.id, '{}'::jsonb);
    n := n + 1;
  end loop;
  -- a day later another build runs, and for an hour: the job closes the problem and its To do now, as it does any problem that is gone
  update app.heal_incident h set keep_open = false, updated_at = p_now from app.heal_server_state ss
   where h.keep_open and h.status = 'escalated' and h.escalated_at < p_now - interval '1 day' and ss.deployed_at > h.escalated_at and ss.deployed_at < p_now - interval '1 hour';
  -- the month of a plan is over: nobody can approve it any more (the source, subject or reference names the month)
  update app.todo t set done_at = p_now from (
    select x.id, substring(concat_ws(' ', to_jsonb(x) ->> 'source', to_jsonb(x) ->> 'subject', to_jsonb(x) ->> 'ref') from 'social(?:_plan)?:(2[0-9]{3}-(?:0[1-9]|1[0-2]))') as ym
      from app.todo x where x.done_at is null) m
   where t.id = m.id and m.ym is not null and (m.ym || '-01')::date + interval '1 month' <= p_now;
  return n;
end $$;
revoke all on function app.heal_tidy(timestamptz) from public, anon, authenticated;
grant execute on function app.heal_tidy(timestamptz) to service_role;
select pg_temp.patch_fn('app.job_heal(timestamptz)'::regprocedure, '  -- 1. the problems now: open or update their incidents', '  perform app.heal_tidy(p_now);
  -- 1. the problems now: open or update their incidents');

-- The local admin (break-glass, 0012) is a second sign-in of the same person. It never prepares, approves or sends money: with it
-- one person could approve their own payout.
create function app.payout_no_local_admin() returns trigger language plpgsql set search_path = app, pg_temp as $$
begin
  raise exception 'The local admin sign-in does not move money. Sign in through the hub.' using errcode = '42501';
end $$;
create trigger payout_no_local_admin before update on app.payout for each row
  when (app.staff_now() = '00000000-0000-4000-8000-00000000b6b6'::uuid
    and ((new.status is distinct from old.status and new.status in ('ready', 'approved', 'sent')) or (new.awx_queued_at is not null and old.awx_queued_at is null)))
  execute function app.payout_no_local_admin();

do $$ declare f regprocedure; begin
  foreach f in array array['app.payout_no_local_admin()', 'app.name_key(text)', 'app.payouts_start_over(uuid)', 'app.seller_renamed()', 'app.seller_name_save(uuid,text)', 'app.agreement_replaced_kept()', 'app.agreement_kept()', 'app.sign_again_open(app.sale)',
      'app.bill_again_text(app.sale,text,text,text)', 'app.sale_sign_again_ask(jsonb)', 'app.sign_address(jsonb)', 'app.sign_declared(jsonb)', 'app.sale_sign_again(uuid,uuid,jsonb)', 'app.bills_replaced(uuid)', 'app.agreement_old_copy(uuid,uuid)',
      'app.sale_over(text)', 'app.lead_offer_again(app.lead)', 'app.offer_newer_check(app.sale)', 'app.lead_sale(uuid)']::regprocedure[] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
grant execute on function app.seller_name_save(uuid, text), app.agreement_old_copy(uuid, uuid) to service_role;
revoke all on app.seller_rename, app.agreement_replaced from public, anon, authenticated;
update app.schema_marker set version = 179, applied_at = now();
