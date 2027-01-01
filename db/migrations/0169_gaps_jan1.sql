-- 0169: small things the reference platform had and we did not (almash REQ-150). See docs/changes/2027-01-01-0169_gaps_jan1.md.
--   1. An email about a moment is not sent once the moment is over, and staff see why.
--   2. A sign-in from a device the account never used is told to the seller.
--   3. Only the seller accepts an offer. Sales send the offer link again.
--   4. Drop-offs of today and tomorrow, with their times, on the Today page.
--   5. A lower commission starts some days after the partner was told.
--   6. A later email on an open sale is answered at once: it arrived.
--   7. A chat belongs to the seller who wrote it: only they read it, and the desk sees their name.
-- Nothing goes to old rows: no email, notice or alert is made here.
-- locks-ok: columns without a rewrite on three small tables, and an index on the small chat table.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, grp, is_public) values
  ('partner_notice_days', '7', 'Days between telling a partner of a lower commission and its start (0 starts at once)', 'partners', false);
insert into app.notification_type (code, audience, category, label) values ('message_received', 'seller', 'transactional', 'We have your message about a sale');

-- 1. late mail. The time counts from the moment it could have gone first. Receipts, answers of a person, papers, security and money mail have no time: they still go.
create function app.outbox_drop_late() returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer;
begin
  update app.notification_outbox o set status = 'suppressed', claimed_at = null, last_error = left('too late to send' || coalesce('. ' || o.last_error, ''), 300)
   where o.status = 'queued' and coalesce(o.claimed_at < now() - interval '5 minutes', true) and (
     exists (select 1 from (values ('account_sign_in_link', 30), ('account_password_reset', 30), ('chat_still_waiting', 360), ('holiday_greeting', 1200), ('game_code_reminder', 2880), ('offer_reminder', 2880), ('final_offer_reminder', 2880), ('label_reminder', 4320),
         ('staff_site_alert', 720), ('staff_site_recovered', 720), ('staff_chat_waiting', 720), ('staff_sell_request_waiting', 720), ('staff_academy_nudge', 2880),
         ('staff_digest_admin', 1200), ('staff_digest_finance', 1200), ('staff_digest_intake', 1200), ('staff_digest_sales', 1200), ('admin_digest', 1200)) a(code, minutes)
       where a.code = o.code and case when o.attempts = 0 then greatest(o.created_at, o.send_after) else o.created_at end < now() - make_interval(mins => a.minutes)
         -- the link to a request stays good; only a sign-in link runs out
         and (o.code <> 'account_sign_in_link' or coalesce(o.vars ->> 'link_token', '') <> ''))
     or exists (select 1 from app.sale s where s.id = case when o.vars ->> 'sale_id' ~ '^[0-9a-f-]{36}$' then (o.vars ->> 'sale_id')::uuid end and case o.code
         when 'dropoff_reminder' then s.status <> 'dropoff_booked' or s.dropoff_at < now()
         when 'device_dropoff_booked' then s.dropoff_at < now()
         when 'offer_ready' then s.status <> 'offered' or s.expires_at < now()
         when 'bulk_offer_ready' then s.status <> 'offered' or s.expires_at < now()
         when 'offer_reminder' then s.status <> 'offered' or s.expires_at < now()
         when 'final_offer_ready' then s.status <> 'final_offer_sent' or s.final_offer_at + make_interval(days => greatest(app.setting_num('final_offer_days', 7)::integer, 1)) < now()
         when 'final_offer_reminder' then s.status <> 'final_offer_sent' or s.final_offer_at + make_interval(days => greatest(app.setting_num('final_offer_days', 7)::integer, 1)) < now()
         when 'label_reminder' then s.status <> 'label_sent'
         else false end));
  get diagnostics n = row_count;
  return n;
end $$;
select pg_temp.patch_fn('app.emails_undelivered(jsonb)'::regprocedure, $o$else 'It could not be sent' end$o$, $n$when x.status = 'suppressed' then 'It waited until its moment was over' else 'It could not be sent' end$n$);
select pg_temp.patch_fn('app.emails_undelivered(jsonb)'::regprocedure, $o$(o.status = 'failed' or$o$, $n$(o.status = 'failed' or (o.status = 'suppressed' and o.last_error like 'too late to send%') or$n$);

-- 2. the devices of a seller, as words: no address, no full browser line
create table app.seller_device (seller_id uuid not null references app.seller(id) on delete cascade, device text not null check (length(device) between 1 and 80), first_at timestamptz not null default now(), last_at timestamptz not null default now(), primary key (seller_id, device));
alter table app.seller_device enable row level security;
create function app.device_words(p_ua text) returns text language sql immutable set search_path = app, pg_temp as $$
  select case when u is null or u = '' then 'a device we do not know' when u like 'buyback app%' then 'the BuyBack app on ' || os else browser || ' on ' || os end
  from (select u, case when u ~ 'iphone' then 'iPhone' when u ~ 'ipad' then 'iPad' when u ~ 'android|okhttp' then 'Android' when u ~ 'windows' then 'Windows' when u ~ 'cros' then 'a Chromebook' when u ~ 'macintosh|mac os' then 'a Mac'
      when u ~ 'cfnetwork|darwin' then 'an iPhone or iPad' when u ~ 'linux' then 'Linux' else 'another device' end as os,
    case when u ~ 'edg(e|a|ios)?/' then 'Edge' when u ~ 'opr/|opera' then 'Opera' when u ~ 'samsungbrowser' then 'Samsung Internet' when u ~ 'firefox|fxios' then 'Firefox' when u ~ 'chrome|crios' then 'Chrome' when u ~ 'safari' then 'Safari' else 'A browser' end as browser
    from (select lower(btrim(p_ua)) as u) a) b $$;
insert into app.seller_device (seller_id, device, first_at, last_at) select seller_id, app.device_words(ua), min(created_at), max(created_at) from app.seller_session group by 1, 2;
-- The first device of an account says nothing: it is the person who made it, or one who was here before we kept devices.
create function app.seller_device_seen(p_seller uuid, p_ua text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v text := app.device_words(p_ua); v_had boolean := exists (select 1 from app.seller_device where seller_id = p_seller);
begin
  update app.seller_device set last_at = now() where seller_id = p_seller and device = v;
  if found then return; end if;
  insert into app.seller_device (seller_id, device) values (p_seller, v) on conflict do nothing;
  if found and v_had then
    perform app.notify('account_security_notice', s.email, jsonb_build_object('first_name', app.first_name(s.name), 'what', 'New sign-in: ' || v || ', ' || to_char(now() at time zone 'America/Toronto', 'FMMonth FMDD, FMHH12:MI am')), 'new-device:' || s.id || ':' || v)
      from app.seller s where s.id = p_seller and s.deleted_at is null;
  end if;
end $$;
select pg_temp.patch_fn('app.seller_session_open(uuid,text,text)'::regprocedure, $o$  update app.seller set last_sign_in_at$o$, $n$  perform app.seller_device_seen(p_seller, p_ua);
  update app.seller set last_sign_in_at$n$);
select pg_temp.patch_fn('app.seller_merge(jsonb)'::regprocedure, $o$  delete from app.seller_session where seller_id = m.id;$o$, $n$  insert into app.seller_device (seller_id, device, first_at, last_at) select k.id, device, first_at, last_at from app.seller_device where seller_id = m.id on conflict do nothing;
  delete from app.seller_device where seller_id = m.id;
  update app.chat set seller_id = k.id where seller_id = m.id;
  delete from app.seller_session where seller_id = m.id;$n$);
select pg_temp.patch_fn('app.seller_delete(uuid)'::regprocedure, 'declare s app.seller;', 'declare s app.seller; v_chat uuid;');
select pg_temp.patch_fn('app.seller_delete(uuid)'::regprocedure, $o$  delete from app.seller_session where seller_id = p_seller;$o$, $n$  delete from app.seller_session where seller_id = p_seller;
  delete from app.seller_device where seller_id = p_seller;
  -- their chats stay for the record of the team, with no name and no address, and no device opens them again
  for v_chat in update app.chat set email = null, contact_name = null, seller_id = null, token = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
      where seller_id = p_seller or lower(email) = any (array_append(app.seller_emails(p_seller), lower(s.email::text))) returning id loop
    perform app.chat_close_one(v_chat);
  end loop;$n$);


-- 3. the offer link again, in place of "Accepted by phone"
create function app.offer_resend(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.sale; v_code text;
begin
  select * into s from app.sale where id = (p ->> 'id')::uuid for update;
  if s.id is null then raise exception 'That sale was not found.' using errcode = 'P0001'; end if;
  if s.status <> 'offered' then raise exception 'There is no open offer to send again.' using errcode = 'P0001'; end if;
  if s.expires_at < now() then raise exception 'This offer has passed its last day. Reopen it in a few minutes, then it goes out with a new date.' using errcode = 'P0001'; end if;
  if app.sale_email(s) is null then raise exception 'This seller has no email address. Add it under Messages with the seller, then send the offer.' using errcode = 'P0001'; end if;
  if not app.email_may_send(app.sale_email(s), 'transactional') then raise exception 'Email to this address does not arrive. Call or text this seller.' using errcode = 'P0001'; end if;
  v_code := case when s.kind = 'bulk' then 'bulk_offer_ready' else 'offer_ready' end;
  if exists (select 1 from app.notification_outbox where code = v_code and vars ->> 'sale_id' = s.id::text and created_at > now() - interval '10 minutes') then
    raise exception 'The offer went out a few minutes ago. Give it ten minutes to arrive.' using errcode = 'P0001';
  end if;
  perform app.notify(v_code, app.sale_email(s), app.sale_vars(s) || case when s.kind = 'bulk' then jsonb_build_object('company_name', s.contact ->> 'company', 'device_count', s.quantity::text,
    'route_label', case s.route when 'pickup' then 'Free courier pickup from your office' else 'Prepaid shipping labels' end) else '{}'::jsonb end, 'offer-again:' || s.id || ':' || extract(epoch from now())::bigint);
  update app.lead set last_contact_at = now(), updated_at = now() where id = s.lead_id;
  return jsonb_build_object('ok', true);
end $$;
insert into app.door_route (route, fn, roles, refusal) values ('staff_do:offer_resend', 'app.offer_resend', array['sales'], 'This is for Sales and administrators.');
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$    when 'staff_do:offer_accept_staff' then return app.offer_accept_staff(p);
$o$, '');
drop function app.offer_accept_staff(jsonb);

-- 4. who comes in today and tomorrow. The words of the time are made here, so every phone shows the same.
select pg_temp.patch_fn('app.today(jsonb)'::regprocedure, $o$    'ids_pending', (select$o$, $n$    'dropoffs', case when app.role_now() in ('admin', 'intake', 'sales') then (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'code', s.code, 'title', s.title, 'seller_name', coalesce((select name from app.seller where id = s.seller_id), s.contact ->> 'name'),
        'day', case when (s.dropoff_at at time zone 'America/Toronto')::date = app.today_toronto() then 'Today' else 'Tomorrow' end, 'time', to_char(s.dropoff_at at time zone 'America/Toronto', 'FMHH12:MI am'), 'past', s.dropoff_at < now()) order by s.dropoff_at), '[]'::jsonb)
      from (select * from app.sale where status = 'dropoff_booked' and (dropoff_at at time zone 'America/Toronto')::date between app.today_toronto() and app.today_toronto() + 1 order by dropoff_at limit 50) s) else '[]'::jsonb end,
    'ids_pending', (select$n$);

-- 5. a partner hears of a lower commission before it starts. A higher one starts at once.
alter table app.partner add column commission_next_cents integer check (commission_next_cents between 0 and 20000), add column commission_next_on date,
  add constraint partner_commission_next check ((commission_next_cents is null) = (commission_next_on is null));
create function app.partner_commission_start() returns void language sql security definer set search_path = app, pg_temp as $$
  update app.partner set commission_cents = commission_next_cents, commission_next_cents = null, commission_next_on = null where commission_next_on <= app.today_toronto() $$;
create function app.partner_commission_tell(pt app.partner, p_old integer, p_new integer, p_on date) returns void language sql security definer set search_path = app, pg_temp as $$
  select app.notify('partner_commission_changed', pt.contact_email, jsonb_build_object('partner_name', pt.name, 'partner_token', pt.token, 'old_price', app.money_exact(p_old), 'new_price', app.money_exact(p_new), 'from_day', to_char(p_on, 'FMMonth FMDD'), 'stays', p_old = p_new),
    'partner-commission:' || pt.id || ':' || extract(epoch from now())::bigint || ':' || p_new) $$;
select pg_temp.patch_fn('app.partner_commission_told()'::regprocedure, $o$  perform app.notify('partner_commission_changed', new.contact_email, jsonb_build_object('partner_name', new.name, 'partner_token', new.token, 'old_price', app.money_exact(old.commission_cents), 'new_price', app.money_exact(new.commission_cents)),
    'partner-commission:' || new.id || ':' || extract(epoch from now())::bigint || ':' || new.commission_cents);$o$,
  $n$  -- the change that was told some days ago starts: nothing more to say
  if old.commission_next_on <= app.today_toronto() and old.commission_next_cents = new.commission_cents then return new; end if;
  perform app.partner_commission_tell(new, old.commission_cents, new.commission_cents, app.today_toronto());$n$);
select pg_temp.patch_fn('app.partner_save(jsonb)'::regprocedure, $o$declare v_id uuid;$o$, $n$declare v_id uuid; o app.partner; pt app.partner; v_new integer := (p ->> 'commission_cents')::integer; v_days integer := greatest(app.setting_num('partner_notice_days', 7)::integer, 0);$n$);
select pg_temp.patch_fn('app.partner_save(jsonb)'::regprocedure, $o$  insert into app.partner$o$, $n$  perform app.partner_commission_start();
  select * into o from app.partner where slug = v_slug for update;
  if o.id is not null then
    -- an empty amount changes nothing. A partner made today that brought nobody yet is still being set up.
    if v_days > 0 and coalesce(v_new, o.commission_cents) < o.commission_cents and not (o.created_at > now() - interval '1 day' and not exists (select 1 from app.lead where partner_id = o.id)) then
      update app.partner set name = trim(p ->> 'name'), contact_email = nullif(lower(trim(p ->> 'contact_email')), ''), active = coalesce((p ->> 'active')::boolean, true),
        commission_next_cents = v_new, commission_next_on = case when commission_next_cents = v_new then commission_next_on else app.today_toronto() + v_days end where id = o.id returning * into pt;
      if o.commission_next_cents is distinct from v_new then perform app.partner_commission_tell(pt, o.commission_cents, v_new, pt.commission_next_on); end if;
      return jsonb_build_object('ok', true, 'id', o.id, 'starts_on', pt.commission_next_on);
    end if;
    if v_new is not null and o.commission_next_cents is not null then
      update app.partner set commission_next_cents = null, commission_next_on = null, contact_email = nullif(lower(trim(p ->> 'contact_email')), '') where id = o.id returning * into pt;
      if v_new = o.commission_cents then perform app.partner_commission_tell(pt, v_new, v_new, app.today_toronto()); end if;
    end if;
    p := p || jsonb_build_object('commission_cents', coalesce(v_new, o.commission_cents));
  end if;
  insert into app.partner$n$);
-- the sale that is paid on the first day already earns the new amount
select pg_temp.patch_fn('app.partner_earn()'::regprocedure, $o$is distinct from 'paid_out' then$o$, $n$is distinct from 'paid_out' then
    perform app.partner_commission_start();$n$);
select pg_temp.patch_fn('app.growth_tick()'::regprocedure, $o$begin
$o$, $n$begin
  perform app.partner_commission_start();
$n$);
select pg_temp.patch_fn('app.partner_portal(text)'::regprocedure, $o$'active', pt.active,$o$, $n$'active', pt.active, 'next_cents', pt.commission_next_cents, 'next_from', to_char(pt.commission_next_on, 'FMMonth FMDD'),$n$);
select pg_temp.patch_fn('app.partners_list(jsonb)'::regprocedure, $o$'active', pt.active,$o$, $n$'active', pt.active, 'next_cents', pt.commission_next_cents, 'next_from', to_char(pt.commission_next_on, 'FMMonth FMDD'),$n$);

-- 6. "it arrived", once for each time the person waits for us, to the address that wrote when it is this seller's own. Mail that our sorting names (a receipt, a
-- bank, a pitch) is not a person who waits. An automatic answer never gets here (app._inbound_set_aside), and one to this email meets the same key.
create function app.sale_message_ack(p_sale uuid, p_from text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.sale; v_to text := lower(btrim(p_from));
begin
  select * into s from app.sale where id = p_sale;
  if s.id is null or v_to is null then return; end if;
  if exists (select 1 from app.seller where id = s.seller_id and deleted_at is null) then
    if not v_to = any (array(select lower(e) from unnest(app.seller_emails(s.seller_id)) e)) or exists (select 1 from app.seller where id = s.seller_id and person_only) then return; end if;
  elsif v_to is distinct from lower(s.contact ->> 'email') and not exists (select 1 from app.lead where id = s.lead_id and lower(email) = v_to) then return; end if;
  if app.person_only(v_to) or exists (select 1 from app.notification_outbox where code = 'message_received' and vars ->> 'sale_id' = s.id::text and created_at > now() - interval '1 day') then return; end if;
  perform app.notify('message_received', v_to, app.sale_vars(s), 'message-received:' || s.id || ':' || coalesce((select m.id::text from app.sale_message m where m.sale_id = s.id and m.sender = 'staff' order by m.at desc limit 1), 'first'));
end $$;
select pg_temp.patch_fn('app.inbound_email_take(jsonb)'::regprocedure, $o$    insert into app.inbound_email (message_id, from_address, to_address, subject, body, matched, sale_id)$o$, $n$    if v_why is null then perform app.sale_message_ack(s.id, v_from); end if;
    insert into app.inbound_email (message_id, from_address, to_address, subject, body, matched, sale_id)$n$);

-- a sale that came by phone and got its address later has it on the sale only: the answer belongs there too
select pg_temp.patch_fn('app.inbound_email_take(jsonb)'::regprocedure, 'or lower(ld.email) = v_from)', 'or lower(ld.email) = v_from or lower(x.contact ->> ''email'') = v_from)');

-- 7. a chat belongs to the seller who wrote it. `seller` comes from the session on our server, never from the page.
alter table app.chat add column seller_id uuid references app.seller(id) on delete set null;
create index chat_seller on app.chat (seller_id) where seller_id is not null;
/* The chat of this device that this person may read: a signed-in seller their own, a visitor one that no account wrote in. A seller who signs in
   goes on with the chat they began before, when it names nobody or has their own address. */
create function app.chat_of(p_token text, p_seller uuid) returns app.chat language sql stable security definer set search_path = app, pg_temp as $$
  select c from app.chat c where length(p_token) >= 32 and c.token = p_token and (c.seller_id = p_seller or c.seller_id is null and (p_seller is null
    or c.email is null and c.contact_name is null or lower(c.email) = any (array(select lower(e) from unnest(app.seller_emails(p_seller)) e)))) $$;
select pg_temp.patch_fn('app.chat_send(jsonb)'::regprocedure, $o$  select * into c from app.chat where token = p ->> 'token' and status <> 'closed' for update;$o$,
  $n$  select * into c from app.chat where id = (app.chat_of(p ->> 'token', (p ->> 'seller')::uuid)).id and status <> 'closed' for update;$n$);
select pg_temp.patch_fn('app.chat_send(jsonb)'::regprocedure, $o$  if (select count(*) from app.chat_message where chat_id = c.id and sender = 'visitor'$o$, $n$  if p ->> 'seller' is not null and c.seller_id is null then
    update app.chat t set seller_id = x.id, contact_name = nullif(left(btrim(x.name), 120), ''), email = coalesce(t.email, x.email) from app.seller x where t.id = c.id and x.id = (p ->> 'seller')::uuid and x.deleted_at is null;
    select * into c from app.chat where id = c.id;
  end if;
  if (select count(*) from app.chat_message where chat_id = c.id and sender = 'visitor'$n$);
select pg_temp.patch_fn('app.chat_view(text)'::regprocedure, '(p_token text)', '(p_token text, p_seller uuid default null)');
drop function app.chat_view(text);
select pg_temp.patch_fn('app.chat_view(text, uuid)'::regprocedure, $o$  select * into c from app.chat where token = p_token;$o$, $n$  select * into c from app.chat where id = (app.chat_of(p_token, p_seller)).id;$n$);
revoke all on function app.chat_view(text, uuid) from public, anon, authenticated;
grant execute on function app.chat_view(text, uuid) to service_role;
select pg_temp.patch_fn('app.chats_list(jsonb)'::regprocedure, $o$'has_email', c.email is not null,$o$, $n$'has_email', c.email is not null, 'name', c.contact_name,$n$);
select pg_temp.patch_fn('app.chat_get(jsonb)'::regprocedure, $o$'email', c.email,$o$, $n$'email', c.email, 'name', c.contact_name,$n$);

revoke all on function app.outbox_drop_late(), app.device_words(text), app.seller_device_seen(uuid, text), app.offer_resend(jsonb), app.partner_commission_start(), app.partner_commission_tell(app.partner, integer, integer, date), app.sale_message_ack(uuid, text), app.chat_of(text, uuid) from public, anon, authenticated, service_role;
grant execute on function app.outbox_drop_late() to service_role;

update app.schema_marker set version = 169, applied_at = now();
