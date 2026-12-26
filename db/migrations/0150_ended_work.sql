-- 0150: when a sale or a lead ends, nothing about it stays open; one stuck email is one alert (almash REQ-135; reference platform REQ-1454)
-- Found by pressing every staff button once on a test copy and by cancelling a sale in every status:
--   1. "Send the prepaid label" stayed on the Intake list after the sale was cancelled, and "Pay the seller" on the Finance list.
--   2. The lead of a cancelled sale stayed won or quoted. A request cancelled before an offer told the seller nothing, although the form says they read the reason.
--   3. The To do of a lead that was deleted (an unfinished form after 90 days) opened a missing page.
--   4. The check on late email read the next try as the start of the wait, so one stuck email raised a new alert at each try, by email too.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ------------------------------------------------------------------ 1. the To dos of a sale that ended
create function app.sale_ends() returns trigger
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  -- a question of the seller, a dispute and the records of a device we hold stay: a person still answers those
  update app.todo set done_at = now() where done_at is null and right(source, 37) = ':' || new.id::text
    and split_part(source, ':', 1) = any (case
      when new.status in ('cancelled', 'declined', 'expired') then array['sale_route', 'sale_final', 'sale_inspect', 'sale_evidence', 'sale_return', 'sale_records', 'sale_wipe']
      when new.status in ('returned', 'paid_out', 'closed') then array['sale_route', 'sale_final', 'sale_inspect', 'sale_evidence', 'sale_return']
      else array['sale_route'] end);
  if new.status in ('cancelled', 'declined', 'expired') then
    update app.todo t set done_at = now() from app.payout y where y.sale_id = new.id and t.done_at is null and t.source = 'payout_awx:' || y.id;
  end if;
  perform app.live_bump(array['todos']);
  return new;
end $$;
revoke all on function app.sale_ends() from public, anon, authenticated, service_role;
create trigger sale_ends after update of status on app.sale for each row
  when (new.status is distinct from old.status and new.status in ('cancelled', 'declined', 'expired', 'returned', 'paid_out', 'closed', 'label_sent', 'received')) execute function app.sale_ends();
-- the ones that are open now
update app.todo t set done_at = now() from app.sale s where t.done_at is null and right(t.source, 37) = ':' || s.id::text
  and (s.status in ('cancelled', 'declined', 'expired') and split_part(t.source, ':', 1) in ('sale_route', 'sale_final', 'sale_inspect', 'sale_evidence', 'sale_return', 'sale_records', 'sale_wipe')
    or s.status in ('returned', 'paid_out', 'closed') and split_part(t.source, ':', 1) in ('sale_route', 'sale_final', 'sale_inspect', 'sale_evidence', 'sale_return'));

-- ------------------------------------------------------------------ 2. a cancelled sale ends its lead and tells the seller why
select pg_temp.patch_fn('app.offer_withdraw(jsonb)'::regprocedure, $o$  if s.offered_at is not null then perform$o$, $n$  update app.lead l set status = 'lost', closed_at = now(), outcome_reason = left('Sale cancelled: ' || s.cancelled_reason, 300), updated_at = now()
    where l.id = s.lead_id and l.status not in ('lost', 'spam') and not exists (select 1 from app.sale o where o.lead_id = l.id and o.id <> s.id and o.status not in ('cancelled', 'declined', 'expired', 'returned'));
  if found then update app.todo set done_at = now() where done_at is null and source = 'lead_unanswered:' || s.lead_id; end if;
  if app.sale_email(s) is not null then perform$n$);

-- ------------------------------------------------------------------ 3. a lead that is deleted takes its To dos along
create function app.lead_gone() returns trigger
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.todo set done_at = now() where done_at is null and (right(source, 37) = ':' || old.id::text or url = '/staff/leads/' || old.id);
  return old;
end $$;
revoke all on function app.lead_gone() from public, anon, authenticated, service_role;
create trigger lead_gone after delete on app.lead for each row execute function app.lead_gone();
update app.todo t set done_at = now() where t.done_at is null and t.url ~ '^/staff/leads/[0-9a-f-]{36}$' and not exists (select 1 from app.lead l where l.id::text = right(t.url, 36));

-- ------------------------------------------------------------------ 4. one stuck email is one alert
-- an email that was tried twice and is not out waits since its first try, whenever its next try is; and an alert about email does not go by email
select pg_temp.patch_fn('app.site_checks_run()'::regprocedure, $o$where status = 'queued' and send_after < now() - interval '15 minutes';$o$,
  $n$where status = 'queued' and (send_after < now() - interval '15 minutes' or (attempts > 1 and created_at < now() - interval '15 minutes'));$n$);
select pg_temp.patch_fn('app.site_checks_run()'::regprocedure, $o$      perform app.notify_staff(case when v_ok then 'staff_site_recovered'$o$, $n$      if c.code = 'outbox_stale' then
        insert into app.alert (staff_id, code, tier, title, url, grp)
          select id, case when v_ok then 'staff_site_recovered' else 'staff_site_alert' end, case when v_ok then 'normal' else 'urgent' end, case when v_ok then 'Recovered: ' else 'Site alert: ' end || c.name, '/admin/health', 'site'
          from app.staff where active and suspended_at is null and (role = 'admin' or owner);
        perform app.live_bump(array['alerts']);
        continue;
      end if;
      perform app.notify_staff(case when v_ok then 'staff_site_recovered'$n$);

-- ------------------------------------------------------------------ 5. contact details of a sale that has none
-- A request by phone has no email address, and an offer needs one. The refusal said "Add one", and there was no place to.
create function app.phone_plus(p_phone text) returns text language sql immutable set search_path = '' as $$
  select case when d ~ '^[2-9][0-9]{9}$' then '+1' || d when d ~ '^1[2-9][0-9]{9}$' then '+' || d when d ~ '^\+[1-9][0-9]{7,14}$' then d end from (select regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g') d) x
$$;
revoke all on function app.phone_plus(text) from public, anon, authenticated, service_role;
-- a walk-in kept the number as typed, so a text to that seller was refused with "no mobile number on file"
select pg_temp.patch_fn('app.sale_walk_in(jsonb)'::regprocedure, $o$'phone', nullif(trim(p ->> 'phone'), '')$o$, $n$'phone', coalesce(app.phone_plus(p ->> 'phone'), nullif(trim(p ->> 'phone'), ''))$n$);
create function app.sale_contact_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.sale; v_email text := nullif(app.email_norm(p ->> 'email'), ''); v_phone text := app.phone_plus(p ->> 'phone'); v_old text; v_swap boolean;
begin
  select * into s from app.sale where id = (p ->> 'id')::uuid for update;
  if s.id is null then raise exception 'That sale was not found.' using errcode = 'P0001'; end if;
  -- after acceptance the seller owns these details in their account; an offer that is out went to the address it has
  if s.seller_id is not null or s.status not in ('requested', 'expired', 'declined') then
    raise exception 'Contact details can be changed here only before the offer goes out. After that the seller changes them in their account.' using errcode = 'P0001';
  end if;
  if v_email is null and nullif(trim(p ->> 'phone'), '') is null then raise exception 'Enter an email address or a phone number.' using errcode = 'P0001'; end if;
  if v_email is not null and (v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' or length(v_email) > 254) then raise exception 'That email address does not look right.' using errcode = 'P0001'; end if;
  if v_phone is null and nullif(trim(p ->> 'phone'), '') is not null then raise exception 'That phone number does not look right. Ten digits, or + and the country code.' using errcode = 'P0001'; end if;
  v_old := app.email_norm(s.contact ->> 'email'); v_swap := coalesce(v_old <> v_email, false);
  update app.sale set contact = contact || jsonb_strip_nulls(jsonb_build_object('email', v_email, 'phone', v_phone)),
    -- the earlier address holds the old links of the sale and of its request: a new address gets new ones
    token = case when v_swap then replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') else token end
  where id = s.id;
  update app.lead set email = case when v_swap and app.email_norm(email) = v_old then v_email else coalesce(email, v_email) end, phone = coalesce(phone, v_phone),
    token = case when v_swap then replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') else token end, updated_at = now() where id = s.lead_id;
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.staff_now()::text, 'system'), 'sale_contact_set', 'sale:' || s.id, jsonb_build_object('email', v_email is not null, 'phone', v_phone is not null, 'earlier_email', case when v_swap then v_old end));
  perform app.live_bump(array['sales', 'leads']);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function app.sale_contact_set(jsonb) from public, anon, authenticated, service_role;
insert into app.door_route (route, fn, roles, refusal) values ('staff_do:sale_contact_set', 'app.sale_contact_set', '{sales}', 'This is for Sales and administrators.');
select pg_temp.patch_fn('app.offer_send(jsonb)'::regprocedure, 'This seller has no email address. Add one, or accept the offer for them by phone.', 'This seller has no email address. Add it under Messages with the seller, then send the offer.');
select pg_temp.patch_fn('app.offer_accept_staff(jsonb)'::regprocedure, 'Add the seller''''s email address first: the bill of sale is signed from an emailed link.', 'Add the seller''''s email address first, under Messages with the seller: the bill of sale is signed from an emailed link.');

-- a deleted account: the page showed its made-up address and offered to write to it
select pg_temp.patch_fn('app.sale_get(jsonb)'::regprocedure, $o$coalesce(x.email, s.contact ->> 'email')$o$, $n$coalesce(case when x.deleted_at is null then x.email::text end, s.contact ->> 'email')$n$);

-- the reminder was offered on a request that has no seller account yet, and refused each time
select pg_temp.patch_fn('app.data_checks_view(jsonb)'::regprocedure, $o$'title', s.title, 'issues', i.v,$o$, $n$'title', s.title, 'issues', i.v, 'no_seller', not exists (select 1 from app.seller y where y.id = s.seller_id and y.deleted_at is null),$n$);

-- ------------------------------------------------------------------ 6. what the hub asks for (almash hub 0044)
-- when a text was meant to be written: one held for the morning counts from the morning
select pg_temp.patch_fn('app.texts_due(integer)'::regprocedure, $o$'staff_id', staff_id)$o$, $n$'staff_id', staff_id, 'written_at', greatest(created_at, send_after))$n$);
-- the newest sale of a person: a phone number belongs to who has it newest
select pg_temp.patch_fn('app.internal_list(text, integer, timestamptz, text, jsonb)'::regprocedure, $o$'updated_at', l.updated_at, 'deleted', false)$o$,
  $n$'updated_at', l.updated_at, 'last_order_at', (select max(x.created_at) from app.sale x where x.lead_id = l.id), 'deleted', false)$n$);

-- ------------------------------------------------------------------ 7. two Admin forms that failed with "tell the office"
-- a French opening could be approved once and never changed: the page was already on the list that tells search engines.
-- The other three skipped a page that was told before, so a changed guide, event or opening was never told again. All four do what a new price does.
select pg_temp.patch_fn('app.fr_intro_decide(jsonb)'::regprocedure, $o$where id = (p ->> 'model_id')::uuid;
  return$o$, $n$where id = (p ->> 'model_id')::uuid
    on conflict (path) do update set queued_at = now(), sent_at = null, status = null;
  return$n$);
select pg_temp.patch_fn(f, 'on conflict do nothing;', 'on conflict (path) do update set queued_at = now(), sent_at = null, status = null;')
  from unnest(array['app.howto_save(jsonb)', 'app.event_status(jsonb)', 'app.seo_draft_decide(jsonb)']::regprocedure[]) f;
select pg_temp.patch_fn('app.social_save(jsonb)'::regprocedure, $o$  begin v_at :=$o$, $n$  if nullif(trim(p ->> 'link'), '') !~ '^https://buybackprogram\.ca(/[a-z0-9/_-]*)?$' then raise exception 'The link must be a page of this site, for example https://buybackprogram.ca/sell.' using errcode = 'P0001'; end if;
  if nullif(trim(p ->> 'image_url'), '') !~ '^https://' then raise exception 'The picture link must start with https://.' using errcode = 'P0001'; end if;
  begin v_at :=$n$);

update app.schema_marker set version = 150, applied_at = now();
