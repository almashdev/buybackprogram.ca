-- 0077 Seller payouts through Airwallex (Almash REQ-088, kit 0.16 payouts). BuyBack keeps its own payout ledger
-- (app.payout per sale, Finance prepares, an Admin approves above the Finance limit, sending is recorded with a reference),
-- so the kit's SQL template does not fit as is; this migration gives BuyBack the same contract the kit job calls
-- (app.payout_awx_due, payout_awx_claim, payout_awx_beneficiary, payout_awx_result), on BuyBack's own table:
--   1. A seller adds a bank account in their account (direct deposit). The number arrives encrypted by the server and only
--      its last four digits are ever shown. The Admins get a To do to verify it by phone.
--   2. A payout to a seller paid by direct deposit that is ready to send (prepared, and approved when over the limit) is put on
--      Airwallex by Finance or an Admin ("Send through Airwallex"): only with the switch on and a verified bank account.
--   3. The tick claims it under a row lock, makes the transfer with the payout's own request id (never twice) and reads its
--      status. When Airwallex says PAID the payout is recorded as sent (reference "Airwallex <id>") and the seller is told,
--      exactly as a hand payout.
--   4. While Airwallex has a payout it cannot be sent by hand or marked failed. A refused or failed transfer comes off
--      Airwallex with the reason and an alert; an Admin can take a stuck one off after checking Airwallex.

create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ---------------------------------------------------------------- tables (the kit's, with BuyBack's party: the seller)
create table app.payout_switch (
  one boolean primary key default true check (one),
  on_ boolean not null default true
);
insert into app.payout_switch default values;

create table app.payout_bank (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  party_id       uuid not null references app.seller (id) on delete cascade,
  account_holder text not null check (length(btrim(account_holder)) between 2 and 120),
  institution_no text not null check (institution_no ~ '^\d{3}$'),
  transit_no     text not null check (transit_no ~ '^\d{5}$'),
  account_no     text not null,            -- encrypted by the app before it is stored
  account_last4  text not null check (account_last4 ~ '^\d{4}$'),
  beneficiary_id text,
  is_current     boolean not null default true,
  verified_at    timestamptz,
  verified_by    uuid references app.staff (id) on delete set null
);
create unique index payout_bank_current on app.payout_bank (party_id) where is_current;
create index payout_bank_party on app.payout_bank (party_id);
create index payout_bank_verified_by on app.payout_bank (verified_by);
comment on table app.payout_bank is 'A seller''s bank account for direct deposit through Airwallex (0077); the account number is encrypted by the server';

alter table app.payout
  add column bank_id       uuid references app.payout_bank (id),
  add column awx_queued_by uuid references app.staff (id) on delete set null,
  add column awx_queued_at timestamptz,
  add column request_id    text unique,
  add column transfer_id   text,
  add column awx_status    text,
  add column awx_error     text,
  add column attempts      integer not null default 0,
  add column awx_gen       integer not null default 0,   -- counts each time it is put on Airwallex: part of the request id
  add column claimed_at    timestamptz,
  add column checked_at    timestamptz;
create index payout_bank_ref on app.payout (bank_id);
create index payout_awx_queued_by on app.payout (awx_queued_by);
create index payout_awx_open on app.payout (awx_queued_at) where awx_queued_at is not null;

-- ---------------------------------------------------------------- the kit's helpers
create function app.payout_bank_verify(p_staff uuid, p_id uuid) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from app.staff where id = p_staff and active and (owner or role = 'admin')) then raise exception 'This is for administrators.' using errcode = '42501'; end if;
  update app.payout_bank set verified_at = now(), verified_by = p_staff where id = p_id and is_current and verified_at is null;
  if not found then raise exception 'This bank account is not the current one, or is already verified.' using errcode = 'P0001'; end if;
  update app.todo set done_at = now() where source = 'payout_bank:' || p_id::text and done_at is null;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'payout.bank_verify', p_id::text, '{}'::jsonb);
  perform app.live_bump(array['payouts', 'todos']);
end $$;

create function app.payout_bank_of(p_party uuid) returns uuid
language sql stable security definer set search_path = app, pg_temp as $$
  select id from app.payout_bank where party_id = p_party and is_current and verified_at is not null $$;

create function app.payout_switch_set(p_staff uuid, p_on boolean) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from app.staff where id = p_staff and active and (owner or role = 'admin')) then raise exception 'This is for administrators.' using errcode = '42501'; end if;
  update app.payout_switch set on_ = p_on where one;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'payout.switch', 'airwallex', jsonb_build_object('on', p_on));
  perform app.live_bump(array['payouts']);
end $$;

-- With no Airwallex key on the server the tick turns the switch off: nothing can be sent, the hand payout stays.
create function app.payout_awx_no_key() returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.payout_switch set on_ = false where one and on_;
  if found then insert into app.audit_log (actor, action, subject, detail) values ('tick', 'payout.switch', 'airwallex', '{"on": false, "why": "no key"}'::jsonb); end if;
end $$;

-- The current bank account as the seller's payout details read: "Bank account ending 1234".
create function app.seller_bank_detail(p_seller uuid) returns text
language sql stable security definer set search_path = app, pg_temp as $$
  select 'Bank account ending ' || account_last4 from app.payout_bank where party_id = p_seller and is_current $$;

-- Payouts a changed payout destination takes back: those Airwallex never claimed come off it first (one that was claimed
-- may exist at Airwallex and stays until it settles or an Admin takes it off).
create function app.payout_awx_unqueue_seller(p_seller uuid) returns void
language sql security definer set search_path = app, pg_temp as $$
  update app.payout set awx_queued_at = null, awx_queued_by = null, bank_id = null
   where seller_id = p_seller and awx_queued_at is not null and request_id is null and transfer_id is null $$;

-- ---------------------------------------------------------------- the seller
-- The seller gives a bank account from their account: it becomes the current one, unverified, and their payout method is
-- direct deposit. As any change of payout destination: the seller is told and payouts in progress go back to Finance.
create function app.seller_bank_save(p_seller uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.seller; v_id uuid;
begin
  select * into s from app.seller where id = p_seller and deleted_at is null for update;
  if s.id is null then raise exception 'That account was not found.' using errcode = 'P0001'; end if;
  if not (select on_ from app.payout_switch) or not app.setting_bool('payout_bank_enabled', true) then raise exception 'Direct deposit is not available right now. Choose another way to be paid.' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'account_holder', ''))) < 2 then raise exception 'Type the name on the bank account.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'institution_no', '') !~ '^\d{3}$' then raise exception 'The institution number is 3 digits.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'transit_no', '') !~ '^\d{5}$' then raise exception 'The transit number is 5 digits.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'account_last4', '') !~ '^\d{4}$' or coalesce(p ->> 'account_no', '') = '' then raise exception 'Type the account number (7 to 12 digits).' using errcode = 'P0001'; end if;
  perform app.payout_awx_unqueue_seller(p_seller);
  update app.payout_bank set is_current = false where party_id = p_seller and is_current;
  insert into app.payout_bank (party_id, account_holder, institution_no, transit_no, account_no, account_last4)
  values (p_seller, left(btrim(p ->> 'account_holder'), 120), p ->> 'institution_no', p ->> 'transit_no', p ->> 'account_no', p ->> 'account_last4') returning id into v_id;
  update app.seller set payout_method = 'bank', payout_detail = app.seller_bank_detail(p_seller) where id = p_seller;
  if s.payout_method is not null then
    perform app.notify('account_security_notice', s.email, jsonb_build_object('first_name', app.first_name(s.name), 'what', 'Your payout details were changed'), null);
    update app.payout set status = 'due', prepared_by = null, prepared_at = null, approved_by = null, approved_at = null
     where seller_id = p_seller and status in ('ready', 'approved', 'failed') and awx_queued_at is null;
  end if;
  update app.todo set done_at = now() where source like 'payout_bank:%' and done_at is null and source in (select 'payout_bank:' || id::text from app.payout_bank where party_id = p_seller and not is_current);
  insert into app.todo (title, due, priority, source, kind, role, url)
  values (format('Verify the bank account of %s (ending %s) by phone before Airwallex pays it', coalesce(s.name, s.email), p ->> 'account_last4'), current_date, 1, 'payout_bank:' || v_id::text, 'task', 'admin', '/staff/payouts?view=banks');
  perform app.live_bump(array['payouts', 'todos']);
  return jsonb_build_object('ok', true);
end $$;

-- Direct deposit is a payout method while Airwallex payouts are on (the seller adds the bank account in their account).
select pg_temp.patch_fn('app.payout_methods()'::regprocedure,
  $o$('crypto', 'crypto', 'Wallet address and network', 3), ('cheque', 'cheque', null, 4)) m (id, label, detail_label, sort)
  where app.setting_bool('payout_' || m.id || '_enabled', false)$o$,
  $n$('crypto', 'crypto', 'Wallet address and network', 3), ('cheque', 'cheque', null, 4), ('bank', 'direct deposit to your bank account', null, 5)) m (id, label, detail_label, sort)
  where case when m.id = 'bank' then app.setting_bool('payout_bank_enabled', true) and (select on_ from app.payout_switch) else app.setting_bool('payout_' || m.id || '_enabled', false) end$n$);
insert into app.setting (key, value, label, grp, is_public) values ('payout_bank_enabled', 'true', 'Offer direct deposit to a bank account (sent through Airwallex once an Admin verifies the account)', 'payout', false)
on conflict (key) do nothing;

-- Choosing direct deposit needs the bank account on file; the details are then that account.
select pg_temp.patch_fn('app.seller_profile_save(uuid, jsonb)'::regprocedure,
  $o$  if v_method = 'etransfer' and$o$,
  $n$  if v_method = 'bank' then
    v_detail := app.seller_bank_detail(p_seller);
    if v_detail is null then raise exception 'Add your bank account below first.' using errcode = 'P0001'; end if;
  end if;
  if v_method = 'etransfer' and$n$);
select pg_temp.patch_fn('app.seller_profile_save(uuid, jsonb)'::regprocedure,
  $o$    update app.payout set status = 'due', prepared_by = null, prepared_at = null, approved_by = null, approved_at = null where seller_id = p_seller and status in ('ready', 'approved', 'failed');$o$,
  $n$    perform app.payout_awx_unqueue_seller(p_seller);
    update app.payout set status = 'due', prepared_by = null, prepared_at = null, approved_by = null, approved_at = null where seller_id = p_seller and status in ('ready', 'approved', 'failed') and awx_queued_at is null;$n$);
select pg_temp.patch_fn('app.sale_accept(uuid, jsonb, text)'::regprocedure,
  $o$  -- an account that already has payout details keeps them$o$,
  $n$  if v_method = 'bank' then
    v_detail := app.seller_bank_detail(v_seller);
    if v_detail is null then raise exception 'Direct deposit needs your bank account in your account first. Sign in, add it under Profile, or choose another way to be paid.' using errcode = 'P0001'; end if;
  end if;
  -- an account that already has payout details keeps them$n$);

-- Deleting an account erases the bank accounts too (rows kept only as the payouts' history, with nothing in them).
select pg_temp.patch_fn('app.seller_delete(uuid)'::regprocedure,
  $o$  update app.seller set email = 'deleted-' || id || '@deleted.invalid',$o$,
  $n$  perform app.payout_awx_unqueue_seller(p_seller);
  update app.payout_bank set account_holder = 'Erased', account_no = 'erased', institution_no = '000', transit_no = '00000', account_last4 = '0000', beneficiary_id = null, is_current = false where party_id = p_seller;
  update app.todo set done_at = now() where done_at is null and source in (select 'payout_bank:' || id::text from app.payout_bank where party_id = p_seller);
  update app.seller set email = 'deleted-' || id || '@deleted.invalid',$n$);

-- The seller's account page shows the bank account on file (last four digits) and whether it is confirmed.
select pg_temp.patch_fn('app.seller_home(uuid)'::regprocedure,
  $o$'methods', app.payout_methods(),$o$,
  $n$'methods', app.payout_methods(), 'bank', (select jsonb_build_object('last4', b.account_last4, 'verified', b.verified_at is not null) from app.payout_bank b where b.party_id = x.id and b.is_current),$n$);

-- ---------------------------------------------------------------- the hand path, guarded
-- While Airwallex has a payout it is never sent by hand; the tick's settle is the one caller that may (app.awx_settle).
select pg_temp.patch_fn('app.payout_send(jsonb)'::regprocedure,
  $o$  if v_ref is null or length(v_ref) < 4 then$o$,
  $n$  if y.awx_queued_at is not null and current_setting('app.awx_settle', true) is distinct from 'on' then
    raise exception 'This payout is being sent through Airwallex. Do not send it by hand.' using errcode = 'P0001';
  end if;
  if v_ref is null or length(v_ref) < 4 then$n$);
select pg_temp.patch_fn('app.payout_send(jsonb)'::regprocedure,
  $o$  if y.kind = 'payout' then
    b := app.payout_blockers(y.sale_id);$o$,
  $n$  if y.kind = 'payout' and current_setting('app.awx_settle', true) is distinct from 'on' then
    b := app.payout_blockers(y.sale_id);$n$);
select pg_temp.patch_fn('app.payout_send(jsonb)'::regprocedure,
  $o$x ->> 'id' = y.method), y.method, '')$o$,
  $n$x ->> 'id' = y.method), case y.method when 'bank' then 'direct deposit to your bank account' else y.method end, '')$n$);
select pg_temp.patch_fn('app.payout_fail(jsonb)'::regprocedure,
  $o$  if y.status = 'sent' and y.sent_at < now() - interval '30 days' then$o$,
  $n$  if y.awx_queued_at is not null and y.status <> 'sent' then raise exception 'This payout is with Airwallex. Take it off Airwallex first.' using errcode = 'P0001'; end if;
  if y.status = 'sent' and y.sent_at < now() - interval '30 days' then$n$);
-- a sent Airwallex payout that came back leaves Airwallex with it, so it can be prepared and sent again
select pg_temp.patch_fn('app.payout_fail(jsonb)'::regprocedure,
  $o$approved_by = null, approved_at = null where id = y.id;$o$,
  $n$approved_by = null, approved_at = null, awx_queued_at = null, awx_queued_by = null, bank_id = null, transfer_id = null, request_id = null, claimed_at = null, attempts = 0 where id = y.id;$n$);
-- a tip never changes a payout Airwallex has
select pg_temp.patch_fn('app.sale_tip(uuid, jsonb)'::regprocedure,
  $o$  select * into y from app.payout where sale_id = s.id and kind = 'payout' and status in ('due', 'ready') for update;$o$,
  $n$  select * into y from app.payout where sale_id = s.id and kind = 'payout' and status in ('due', 'ready') and awx_queued_at is null for update;$n$);
-- a prepared payout that changes (prepared again, or failed) comes off Airwallex if Airwallex never claimed it
select pg_temp.patch_fn('app.payout_prepare(jsonb)'::regprocedure,
  $o$  if y.id is null or y.status not in ('due', 'failed') then raise exception 'That payout is not waiting to be prepared.' using errcode = 'P0001'; end if;$o$,
  $n$  if y.id is null or y.status not in ('due', 'failed') then raise exception 'That payout is not waiting to be prepared.' using errcode = 'P0001'; end if;
  if y.awx_queued_at is not null then raise exception 'This payout is with Airwallex. Take it off Airwallex first.' using errcode = 'P0001'; end if;$n$);

-- ---------------------------------------------------------------- Airwallex
-- Finance or an Admin puts a payout that is ready to send on Airwallex: direct deposit, a verified account, the switch on,
-- nothing blocking it. The account is fixed now; the tick sends it within minutes.
create function app.payout_awx_queue(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare y app.payout; b text[]; v_bank uuid;
begin
  select * into y from app.payout where id = (p ->> 'id')::uuid for update;
  if y.id is null or y.status not in ('ready', 'approved') then raise exception 'Prepare this payout first.' using errcode = 'P0001'; end if;
  if y.needs_approval and y.status <> 'approved' then raise exception 'This payout is above the Finance limit and waits for an Admin approval.' using errcode = 'P0001'; end if;
  if y.amount_cents <= 0 then raise exception 'Only money to the seller goes through Airwallex.' using errcode = 'P0001'; end if;
  if y.awx_queued_at is not null then raise exception 'This payout is already with Airwallex.' using errcode = 'P0001'; end if;
  if not (select on_ from app.payout_switch) then raise exception 'Airwallex payouts are switched off. Send it by hand, or an Admin turns them on.' using errcode = 'P0001'; end if;
  if y.method is distinct from 'bank' then raise exception 'This seller is not paid by direct deposit.' using errcode = 'P0001'; end if;
  v_bank := app.payout_bank_of(y.seller_id);
  if v_bank is null then raise exception 'The seller''s bank account is not verified yet. An Admin verifies it by phone first.' using errcode = 'P0001'; end if;
  if y.kind = 'payout' then
    b := app.payout_blockers(y.sale_id);
    if array_length(b, 1) > 0 then raise exception 'This payout cannot go yet. %.', array_to_string(b, '. ') using errcode = 'P0001'; end if;
  end if;
  update app.payout set awx_queued_at = now(), awx_queued_by = app.staff_now(), bank_id = v_bank, awx_error = null, attempts = 0, claimed_at = null, request_id = null, awx_gen = awx_gen + 1 where id = y.id;
  perform app.emit('payout.airwallex', 'payout', y.id::text, jsonb_build_object('cents', y.amount_cents), 'Payout put on Airwallex: ' || app.money(y.amount_cents), '/staff/payouts');
  perform app.live_bump(array['payouts']);
  return jsonb_build_object('ok', true);
end $$;

-- An Admin takes a payout off Airwallex: refused once a transfer exists. One that was claimed may exist at Airwallex
-- without our knowing: the Admin confirms it is not in the Airwallex transfers (search by the request id) first.
create function app.payout_awx_release(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare y app.payout;
begin
  if app.role_now() <> 'admin' then raise exception 'This is for administrators.' using errcode = '42501'; end if;
  select * into y from app.payout where id = (p ->> 'id')::uuid for update;
  if y.id is null or y.awx_queued_at is null then raise exception 'This payout is not with Airwallex.' using errcode = 'P0001'; end if;
  if y.transfer_id is not null then raise exception 'Airwallex already made this transfer (%). It is recorded when Airwallex says it is paid.', y.transfer_id using errcode = 'P0001'; end if;
  if y.claimed_at > now() - interval '10 minutes' then raise exception 'The tick is sending it right now. Wait 10 minutes and check Airwallex.' using errcode = 'P0001'; end if;
  if y.request_id is not null and coalesce((p ->> 'checked')::boolean, false) is not true then
    raise exception 'Check in Airwallex that no transfer has the request id % first, then tick the box.', y.request_id using errcode = 'P0001';
  end if;
  update app.payout set awx_queued_at = null, awx_queued_by = null, bank_id = null, request_id = null, attempts = 0, claimed_at = null where id = y.id;
  insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'payout.airwallex_release', y.id::text, jsonb_build_object('request_id', y.request_id));
  perform app.live_bump(array['payouts']);
  return jsonb_build_object('ok', true);
end $$;

-- What the job must do now: payouts on Airwallex to send, and transfers whose status to read.
create function app.payout_awx_due() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object(
    'on', (select on_ from app.payout_switch),
    'send', coalesce((select jsonb_agg(o.id order by o.awx_queued_at) from app.payout o
       where (select on_ from app.payout_switch) and o.awx_queued_at is not null and o.transfer_id is null and o.status in ('ready', 'approved') and o.attempts < 5
         and (o.claimed_at is null or o.claimed_at < now() - interval '10 minutes')), '[]'::jsonb),
    'check', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'transfer_id', o.transfer_id)) from app.payout o
       where o.awx_queued_at is not null and o.transfer_id is not null and o.status in ('ready', 'approved')
         and (o.checked_at is null or o.checked_at < now() - interval '15 minutes')), '[]'::jsonb)) $$;

-- Everything checked again under the row lock; then claimed: the request id is set once and the try is counted.
create function app.payout_awx_claim(p_id uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.payout; bk app.payout_bank; s app.sale;
begin
  select * into r from app.payout where id = p_id for update;
  if r.id is null then return jsonb_build_object('ok', false, 'reason', 'Payout not found'); end if;
  if not (select on_ from app.payout_switch) then return jsonb_build_object('ok', false, 'reason', 'Airwallex payouts are switched off'); end if;
  if r.awx_queued_at is null then return jsonb_build_object('ok', false, 'reason', 'Not on Airwallex'); end if;
  if r.transfer_id is not null then return jsonb_build_object('ok', false, 'reason', 'Already sent'); end if;
  if r.status not in ('ready', 'approved') or (r.needs_approval and r.status <> 'approved') then return jsonb_build_object('ok', false, 'reason', 'The payout is ' || r.status); end if;
  if r.claimed_at > now() - interval '10 minutes' then return jsonb_build_object('ok', false, 'reason', 'Another run is sending it'); end if;
  if r.attempts >= 5 then return jsonb_build_object('ok', false, 'reason', 'Five tries failed'); end if;
  if r.amount_cents <= 0 then return jsonb_build_object('ok', false, 'reason', 'No amount'); end if;
  if r.kind = 'payout' and r.request_id is null and coalesce(array_length(app.payout_blockers(r.sale_id), 1), 0) > 0 then
    -- something stands between the sale and its payout again (ID, IMEI, signature): not sent until it is cleared
    update app.payout set awx_error = 'Waiting: ' || left(array_to_string(app.payout_blockers(r.sale_id), '. '), 280) where id = r.id;
    return jsonb_build_object('ok', false, 'reason', 'Blocked: ' || array_to_string(app.payout_blockers(r.sale_id), '. '));
  end if;
  select * into bk from app.payout_bank where id = r.bank_id;
  if bk.id is null or not bk.is_current or bk.verified_at is null then
    -- the account changed after it was put on Airwallex: never sent to an account nobody verified
    update app.payout set awx_error = 'The bank account changed. An Admin takes it off Airwallex (after checking Airwallex if it was tried) and it is prepared again.' where id = r.id;
    return jsonb_build_object('ok', false, 'reason', 'The bank account changed after it was put on Airwallex');
  end if;
  update app.payout set claimed_at = now(), attempts = attempts + 1, request_id = coalesce(request_id, 'payout_' || replace(id::text, '-', '') || '_' || awx_gen) where id = r.id returning * into r;
  select * into s from app.sale where id = r.sale_id;
  return jsonb_build_object('ok', true, 'payout_id', r.id, 'request_id', r.request_id, 'recover', r.attempts > 1, 'amount_cents', r.amount_cents, 'currency', 'CAD',
    'reference', left('BuyBack ' || s.code, 30), 'party_id', r.seller_id,
    'bank', jsonb_build_object('id', bk.id, 'account_holder', bk.account_holder, 'institution_no', bk.institution_no, 'transit_no', bk.transit_no, 'account_no', bk.account_no,
      'account_last4', bk.account_last4, 'beneficiary_id', bk.beneficiary_id));
end $$;

create function app.payout_awx_beneficiary(p_id uuid, p_beneficiary text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if nullif(btrim(coalesce(p_beneficiary, '')), '') is null then raise exception 'No beneficiary' using errcode = '23514'; end if;
  update app.payout_bank set beneficiary_id = btrim(p_beneficiary) where id = (select bank_id from app.payout where id = p_id) and beneficiary_id is null;
end $$;

-- Recorded as sent exactly as a hand payout (the same function: seller email, sale paid out, the ledger), by the staff
-- member who put it on Airwallex, with the transfer id as its reference.
create function app.payout_awx_settle(p_id uuid) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.payout;
begin
  select * into r from app.payout where id = p_id;
  perform set_config('app.awx_settle', 'on', true);
  perform set_config('app.staff_id', coalesce(r.awx_queued_by::text, ''), true);
  perform app.payout_send(jsonb_build_object('id', r.id, 'reference', left('Airwallex ' || r.transfer_id, 80)));
  perform set_config('app.awx_settle', 'off', true);
  perform set_config('app.staff_id', '', true);
end $$;

-- Every answer from Airwallex: a transfer made, a refusal, or the status of a transfer.
create function app.payout_awx_result(p_id uuid, p jsonb) returns text
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.payout; s app.sale; v_st text := upper(nullif(p ->> 'status', '')); v_err text := left(nullif(btrim(coalesce(p ->> 'error', '')), ''), 300); v_alert text;
begin
  select * into r from app.payout where id = p_id for update;
  if r.id is null then raise exception 'Payout not found' using errcode = 'P0002'; end if;
  select * into s from app.sale where id = r.sale_id;
  if nullif(p ->> 'transfer_id', '') is not null and r.transfer_id is null then
    if r.request_id is null or r.awx_queued_at is null then raise exception 'The payout was not claimed: a transfer is not recorded on it' using errcode = '23514'; end if;
    update app.payout set transfer_id = p ->> 'transfer_id', awx_error = null, checked_at = null where id = r.id returning * into r;
  end if;
  if v_err is not null and r.transfer_id is null then
    if coalesce((p ->> 'final')::boolean, false) and r.attempts <= 1 then
      -- refused on the first try: no transfer exists, so it comes off Airwallex for Finance to fix or send by hand
      update app.payout set awx_queued_at = null, awx_queued_by = null, bank_id = null, request_id = null, attempts = 0, claimed_at = null, awx_error = 'Airwallex refused it: ' || v_err where id = r.id;
      v_alert := 'Airwallex refused the payout for ' || s.code || ': ' || v_err;
    else
      update app.payout set awx_error = v_err, claimed_at = null where id = r.id returning * into r;
      if r.attempts >= 5 then v_alert := 'Five tries to send the payout for ' || s.code || ' through Airwallex failed (' || v_err || '). Check Airwallex for request ' || r.request_id || ' before anything else.'; end if;
    end if;
    if v_alert is not null then
      perform app.notify_staff('staff_risk_hold', array['finance'], jsonb_build_object('sale_code', s.code, 'device_name', left(v_alert, 200), 'sale_id', s.id), left(v_alert, 200), '/staff/payouts', 'urgent', 'awx-fail:' || r.id || ':' || r.attempts);
    end if;
    perform app.live_bump(array['payouts']);
    return 'error';
  end if;
  if v_st is null or r.transfer_id is null then return r.status; end if;
  update app.payout set awx_status = v_st, checked_at = now() where id = r.id;
  if v_st = 'PAID' and r.status in ('ready', 'approved') then
    begin
      perform app.payout_awx_settle(r.id);
    exception when others then
      -- paid at Airwallex but not recorded: the transfer stays on the payout, the next status read tries again, Finance is told
      perform set_config('app.awx_settle', 'off', true);
      update app.payout set awx_error = left('Paid by Airwallex but not recorded yet: ' || sqlerrm, 300) where id = r.id;
      perform app.notify_staff('staff_risk_hold', array['finance'], jsonb_build_object('sale_code', s.code, 'device_name', 'Paid by Airwallex but not recorded', 'sale_id', s.id),
        left('Airwallex paid ' || s.code || ' but the payout could not be recorded: ' || sqlerrm, 200), '/staff/payouts', 'urgent', 'awx-settle:' || r.id || ':' || current_date);
    end;
  elsif v_st in ('FAILED', 'CANCELLED', 'APPROVAL_REJECTED', 'APPROVAL_BLOCKED', 'APPROVAL_RECALLED') and r.status in ('ready', 'approved') then
    update app.payout set awx_queued_at = null, awx_queued_by = null, bank_id = null, transfer_id = null, request_id = null, attempts = 0, claimed_at = null,
      awx_error = left(format('Airwallex %s transfer %s%s', lower(v_st), r.transfer_id, coalesce(': ' || v_err, '')), 300) where id = r.id;
    v_alert := 'The Airwallex transfer for ' || s.code || ' ' || lower(v_st) || '. Nothing was paid: fix the bank details or send it by hand.';
    perform app.notify_staff('staff_risk_hold', array['finance'], jsonb_build_object('sale_code', s.code, 'device_name', left(v_alert, 200), 'sale_id', s.id), left(v_alert, 200), '/staff/payouts', 'urgent', 'awx-fail:' || r.id || ':' || r.transfer_id);
  elsif v_st in ('FAILED', 'CANCELLED') and r.status = 'sent' then
    v_alert := 'The Airwallex transfer for ' || s.code || ' was recorded as paid and is now ' || lower(v_st) || '. Mark the payout as come back and pay it again.';
    perform app.notify_staff('staff_risk_hold', array['finance'], jsonb_build_object('sale_code', s.code, 'device_name', left(v_alert, 200), 'sale_id', s.id), left(v_alert, 200), '/staff/payouts', 'urgent', 'awx-back:' || r.id);
  end if;
  perform app.live_bump(array['payouts']);
  return (select status from app.payout where id = p_id);
end $$;

-- A sent payout that Airwallex fails later is followed until it settles (the "check" list keeps sent ones for 10 days).
select pg_temp.patch_fn('app.payout_awx_due()'::regprocedure,
  $o$       where o.awx_queued_at is not null and o.transfer_id is not null and o.status in ('ready', 'approved')$o$,
  $n$       where o.awx_queued_at is not null and o.transfer_id is not null and (o.status in ('ready', 'approved') or (o.status = 'sent' and o.sent_at > now() - interval '10 days' and o.awx_status is distinct from 'FAILED'))$n$);

-- ---------------------------------------------------------------- the staff payouts page
create function app.payout_banks(p jsonb) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('on', (select on_ from app.payout_switch),
    'banks', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'seller_id', b.party_id, 'seller_name', coalesce(x.name, x.email), 'holder', b.account_holder, 'institution_no', b.institution_no,
        'transit_no', b.transit_no, 'last4', b.account_last4, 'verified', b.verified_at is not null, 'verified_name', (select name from app.staff where id = b.verified_by), 'created_at', b.created_at, 'phone', x.phone)
        order by (b.verified_at is null) desc, b.created_at desc), '[]'::jsonb)
      from (select * from app.payout_bank where is_current order by created_at desc limit 300) b join app.seller x on x.id = b.party_id)) $$;
create function app.payout_bank_verify_do(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
begin perform app.payout_bank_verify(app.staff_now(), (p ->> 'id')::uuid); return jsonb_build_object('ok', true); end $$;
create function app.payout_switch_do(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
begin perform app.payout_switch_set(app.staff_now(), coalesce((p ->> 'on')::boolean, false)); return jsonb_build_object('ok', true); end $$;

select pg_temp.patch_fn('app.payouts_list(jsonb)'::regprocedure,
  $o$'seller_name', x.name, 'detail', x.payout_detail,$o$,
  $n$'seller_name', x.name, 'detail', x.payout_detail, 'seller_id', y.seller_id,
        'awx', case when y.awx_queued_at is not null or y.awx_error is not null or y.transfer_id is not null then jsonb_build_object('queued', y.awx_queued_at is not null, 'status', y.awx_status, 'transfer_id', y.transfer_id,
          'request_id', y.request_id, 'error', y.awx_error, 'claimed', y.request_id is not null) end,
        'bank_ready', y.method = 'bank' and app.payout_bank_of(y.seller_id) is not null,$n$);
select pg_temp.patch_fn('app.payouts_list(jsonb)'::regprocedure,
  $o$    'limit_cents', app.setting_num('payout_finance_limit_cents', 100000), 'me', app.staff_now(),$o$,
  $n$    'limit_cents', app.setting_num('payout_finance_limit_cents', 100000), 'me', app.staff_now(), 'awx_on', (select on_ from app.payout_switch),$n$);

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$    when 'staff_do:payout_send' then return app.payout_send(p);$o$,
  $n$    when 'staff_do:payout_send' then return app.payout_send(p);
    when 'staff_do:payout_awx_queue' then return app.payout_awx_queue(p);
    when 'staff_read:payout_banks' then return app.payout_banks(p);
    when 'admin_do:payout_awx_release' then return app.payout_awx_release(p);
    when 'admin_do:payout_bank_verify' then return app.payout_bank_verify_do(p);
    when 'admin_do:payout_switch' then return app.payout_switch_do(p);$n$);

-- ---------------------------------------------------------------- grants
alter table app.payout_switch enable row level security;
alter table app.payout_bank enable row level security;
revoke all on app.payout_switch, app.payout_bank from public, anon, authenticated, service_role;
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and p.proname = any (array['payout_bank_verify', 'payout_bank_of', 'payout_switch_set', 'payout_awx_no_key', 'seller_bank_detail', 'payout_awx_unqueue_seller',
              'seller_bank_save', 'payout_awx_queue', 'payout_awx_release', 'payout_awx_due', 'payout_awx_claim', 'payout_awx_beneficiary', 'payout_awx_settle', 'payout_awx_result',
              'payout_banks', 'payout_bank_verify_do', 'payout_switch_do']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
grant execute on function app.seller_bank_save(uuid, jsonb), app.payout_awx_no_key(), app.payout_awx_due(), app.payout_awx_claim(uuid), app.payout_awx_beneficiary(uuid, text), app.payout_awx_result(uuid, jsonb) to service_role;

update app.schema_marker set version = 77, applied_at = now();
