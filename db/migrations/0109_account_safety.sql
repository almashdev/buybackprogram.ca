-- 0109: who owns an account, and three smaller rules.
-- 1. An account whose address nobody had proved keeps no password and no open session from before the proof. Google, the emailed
--    sign-in link and the Almash login (REQ-114) all go through app.seller_prove.
-- 2. app.seller_almash: the seller of an address the Almash hub has proved. It follows merged addresses, as Google does.
-- 3. A price alert starts when the person presses the button in our email, so nobody can sign up somebody else.
-- 4. A carrier-locked device found in a lower grade gets the locked price of that grade.
-- 5. A birthday is a real date.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- The number a seller saved while signed in: the only one that opens an account by text. A number typed on a form proves nobody, so it is
-- never added to an account that exists.
alter table app.seller add column phone_own_at timestamptz;
select pg_temp.patch_fn('app.seller_profile_save(uuid,jsonb)'::regprocedure, 'phone = coalesce(nullif(trim(p ->> ''phone''), ''''), phone) where id = p_seller;',
  'phone = coalesce(nullif(trim(p ->> ''phone''), ''''), phone), phone_own_at = case when nullif(trim(p ->> ''phone''), '''') is not null then now() else phone_own_at end where id = p_seller;');
select pg_temp.patch_fn('app.seller_for(text,text,text)'::regprocedure, 'phone = coalesce(app.seller.phone, excluded.phone), ', '');
select pg_temp.patch_fn('app.phone_code_start(text,text)'::regprocedure, 'where phone = p_phone and deleted_at is null order by', 'where phone = p_phone and deleted_at is null and email_verified_at is not null and phone_own_at is not null order by');
select pg_temp.patch_fn('app.phone_code_verify(text,text)'::regprocedure, 'where phone = p_phone and used_at is null and expires_at > now() order by', 'where phone = p_phone and used_at is null and expires_at > now() and exists (select 1 from app.seller x where x.id = seller_id and x.phone = p_phone and x.phone_own_at is not null and x.email_verified_at is not null and x.deleted_at is null) order by');
select pg_temp.patch_fn('app.seller_merge(jsonb)'::regprocedure, 'phone = coalesce(k.phone, m.phone),', 'phone = coalesce(k.phone, m.phone), phone_own_at = case when k.phone is not null then k.phone_own_at else m.phone_own_at end,');

-- The person has just proved the address. A password, a session, a phone or a way to be paid from before that may be somebody else's.
-- With a signed sale in progress or a payout on record the way to be paid stays (the payout needs it), and the owner is told where it goes.
create function app.seller_prove(p_seller uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.seller;
begin
  update app.seller set email_verified_at = now(), password_hash = null, phone = null, phone_own_at = null, phone_verified_at = null where id = p_seller and email_verified_at is null returning * into s;
  if found then
    delete from app.seller_session where seller_id = p_seller;
    update app.seller_link set used_at = now() where seller_id = p_seller and used_at is null;
    update app.seller_phone_code set used_at = now() where seller_id = p_seller and used_at is null;
    delete from app.push_device where seller_id = p_seller;
    if s.payout_method is null then null;
    elsif exists (select 1 from app.sale x join app.agreement a on a.sale_id = x.id where x.seller_id = p_seller and x.status in ('accepted', 'label_sent', 'dropoff_booked', 'received', 'inspected', 'final_offer_sent', 'final_offer_accepted'))
      or exists (select 1 from app.payout where seller_id = p_seller) then
      perform app.notify('account_security_notice', s.email, jsonb_build_object('first_name', app.first_name(s.name), 'what', 'Your account is confirmed. Your payout goes to ' || case s.payout_method when 'cash' then 'you in cash' else coalesce(s.payout_detail, 'the way you chose') end || '. Is that not yours? Change it under Profile'), null);
    else
      update app.seller set payout_method = null, payout_detail = null where id = p_seller;
      update app.payout_bank set is_current = false where party_id = p_seller and is_current;
      update app.todo set done_at = now() where done_at is null and source in (select 'payout_bank:' || id::text from app.payout_bank where party_id = p_seller);
    end if;
  end if;
end $$;
select pg_temp.patch_fn('app.seller_oauth(jsonb)'::regprocedure, 'update app.seller set email_verified_at = coalesce(email_verified_at, now()) where id = v;', 'perform app.seller_prove(v);');
select pg_temp.patch_fn('app.seller_link_use(text,text)'::regprocedure, 'update app.seller set email_verified_at = coalesce(email_verified_at, now()) where id = v;', 'perform app.seller_prove(v);');

insert into app.setting (key, value, label, grp, is_public) values ('signin_almash_on', 'true', 'Sellers may sign in with their Almash account', 'accounts', false);
-- The answer: {"ok":true,"id":...} or the reason the kit has words for.
create function app.seller_almash(p_email text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid; v_email text := app.email_norm(p_email);
begin
  if not app.setting_bool('signin_almash_on', true) then return jsonb_build_object('ok', false, 'reason', 'switched_off'); end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'That email address does not look right.' using errcode = 'P0001'; end if;
  v := app.seller_for_email(v_email);
  if v is null then
    if not app.setting_bool('signin_google_new_account', true) then return jsonb_build_object('ok', false, 'reason', 'no_account'); end if;
    insert into app.seller (email, email_verified_at) values (v_email, now()) returning id into v;
    perform app.notify('seller_account_created', v_email, jsonb_build_object('first_name', app.first_name(null)), 'welcome:' || v);
  end if;
  perform app.seller_prove(v);
  perform app.seller_attach_earlier(v);
  return jsonb_build_object('ok', true, 'id', v);
end $$;
select pg_temp.patch_fn('app.signin_methods()'::regprocedure, '''google'', app.setting_bool(''signin_google_on'', true)', '''google'', app.setting_bool(''signin_google_on'', true), ''almash'', app.setting_bool(''signin_almash_on'', true)');

-- Price alerts: one email asks the person to start them; one answer starts every alert of that address.
insert into app.notification_type (code, audience, category, label) values ('price_watch_confirm', 'seller', 'transactional', 'Start a price alert (asked for)');
alter table app.price_watch add column confirmed_at timestamptz;
select pg_temp.patch_fn('app.price_watch_add(jsonb)'::regprocedure, '  perform app.live_bump(array[''prices'']);', $n$  if exists (select 1 from app.price_watch where email = v_email and confirmed_at is not null) then
    update app.price_watch set confirmed_at = now() where email = v_email and ended_at is null and confirmed_at is null;
  else
    perform app.notify('price_watch_confirm', v_email, jsonb_build_object('device_name', concat_ws(', ', m.name, v_storage, g.label), 'stop_token', (select token from app.price_watch where email = v_email and ended_at is null order by created_at limit 1)),
      'price-watch-confirm:' || v_email || ':' || current_date);
  end if;
  perform app.live_bump(array['prices']);$n$);
create function app.price_watch_confirm(p_token text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_email text;
begin
  select email into v_email from app.price_watch where token = p_token and length(p_token) = 64;
  if v_email is null then raise exception 'That link is not valid. Open it from your latest email.' using errcode = 'P0001'; end if;
  update app.price_watch set confirmed_at = now() where email = v_email and ended_at is null and confirmed_at is null;
  return app.price_watch_open(p_token);
end $$;
select pg_temp.patch_fn('app.price_watch_rows(text[])'::regprocedure, $o$'since', w.created_at,$o$, $n$'since', w.created_at, 'waiting', w.confirmed_at is null,$n$);
select pg_temp.patch_fn('app.price_watch_tick()'::regprocedure, $o$where ended_at is null and ends_at <= now();$o$, $n$where ended_at is null and (ends_at <= now() or (confirmed_at is null and consent_at < now() - interval '7 days'));$n$);
select pg_temp.patch_fn('app.price_watch_tick()'::regprocedure, $o$    where w.ended_at is null and pc.price_cents - w.base_cents >= v_min$o$, $n$    where w.ended_at is null and w.confirmed_at is not null and pc.price_cents - w.base_cents >= v_min$n$);
select pg_temp.patch_fn('app.prices_list(jsonb)'::regprocedure, $o$from app.price_watch where ended_at is null and ends_at > now()$o$, $n$from app.price_watch where ended_at is null and confirmed_at is not null and ends_at > now()$n$);

-- The grade found on the bench: the price of that grade for this device, locked or not.
select pg_temp.patch_fn('app.intake_grade(jsonb)'::regprocedure, 'app.bulk_unit(dp.price_cents) else dp.price_cents end', 'app.bulk_unit(app.locked_price(dp.price_cents, d.carrier_locked)) else app.locked_price(dp.price_cents, d.carrier_locked) end');

-- 2000 is a leap year, so February 29 stays a birthday.
select pg_temp.patch_fn('app.seller_birthday_set(uuid,text)'::regprocedure, $o$  update app.seller set birth_md$o$, $n$  if p_md is not null and split_part(p_md, '-', 2)::integer > extract(day from (make_date(2000, split_part(p_md, '-', 1)::integer, 1) + interval '1 month - 1 day')) then raise exception 'That month does not have that day.' using errcode = 'P0001'; end if;
  update app.seller set birth_md$n$);

revoke all on function app.seller_prove(uuid), app.seller_almash(text), app.price_watch_confirm(text) from public, anon, authenticated, service_role;
grant execute on function app.seller_almash(text), app.price_watch_confirm(text) to service_role;
update app.schema_marker set version = 109, applied_at = now();
