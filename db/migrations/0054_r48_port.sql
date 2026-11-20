-- Release 5, part 1: the CarmaCars release 48 port that fits BuyBack.
--   * Texts that cannot go: a text the line refuses falls back to email (a notice whose email already went is marked so);
--     out of credits pauses texts (one retry every 30 minutes, one alert a day to Admin); a text waiting past 2 hours or
--     one whose sale moved on is dropped, never sent late.
--   * Phone alerts that stay on: every device the push service drops is recorded, the app subscribes again by itself, and
--     staff see "Phone alerts stopped" until they are back.
--   * Staff access: 5 days in a row without using the portal suspends a staff account (warned on day 3; Admins never).
--     A suspended person gets only "You no longer have access" with the restore link, and "Your access is back".
--   * Onboarding: academy reminders on days 1, 2 and 4 without progress; the Work chats step with the WhatsApp group links,
--     the member tag pre-written ("Name - Role") and both ticks (joined, tag set).
--   * Evidence for every price deduction: photos of that device, what was found, the IMEI and lock checks recorded. The
--     inspection cannot finish with a deduction that lacks it; Intake gets a To do naming what is missing; an Admin may
--     override with a reason (audit log).
--   * The dispute kit: payout disputes, shop chargebacks and small claims, with the evidence pack and a cover letter per
--     reason, deadlines and alerts.
--   * Tips: a seller may tip the team from the payout; half to the salesperson, half to the person who received the
--     device (the drop-off or pickup hand-off); posted to the books as owed to staff.
--   * Leads: the source (Google, ChatGPT and the rest), the search terms and the landing page on every lead; a repeat
--     from the same person is marked and Sales merge it in one step.
-- From CarmaCars 3110_r48cm_comms (texts, push, inactivity), the r48 hiring fix (nudges, Work chats tag step), the r48
-- evidence registry and dispute pack (0154 dispute-pack.ts), 3053_r48_tips, and the r48 lead source and duplicates.
-- Car-only parts (renders, trackers, agreement car charges, deposits) are not ported.

create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ------------------------------------------------------------------ settings
insert into app.setting (key, value, label, grp, is_public) values
  ('text_stale_minutes', '120', 'A text not sent within this many minutes is dropped, never sent late', 'texts', false),
  ('text_retry_paused_minutes', '30', 'While texts are paused (the line is out of credits), one text is tried again every this many minutes', 'texts', false),
  ('text_fallback_email_on', 'true', 'When a text to a seller cannot go, email the same words', 'texts', false),
  ('staff_inactive_days', '5', 'Days in a row without using the portal before a staff account is suspended (Admins never are)', 'staff', false),
  ('staff_inactive_warn_day', '3', 'Day without use on which the staff member is warned', 'staff', false),
  ('staff_inactive_grace_from', to_jsonb(current_date::text), 'Inactivity counts from this day', 'staff', false),
  ('academy_nudge_days', '[1, 2, 4]', 'Days without academy progress on which a reminder goes', 'staff', false),
  ('whatsapp_team_group_url', '""', 'Team WhatsApp group invite link, shown in the Work chats step', 'staff', false),
  ('whatsapp_sales_group_url', '""', 'Sales WhatsApp group invite link, shown to Sales and to anyone who passed the Sales academy', 'staff', false),
  ('deduction_photo_min', '2', 'Photos of a device needed for each price deduction', 'intake', false),
  ('tips_on', 'true', 'Sellers may tip the team from their payout', 'tips', false),
  ('tip_percents', '[5, 10, 15]', 'Tip choices shown to sellers, in percent of the payout', 'tips', false),
  ('tip_max_pct', '25', 'Largest tip, in percent of the payout', 'tips', false),
  ('dispute_warn_days', '3', 'Alert Finance this many days before a dispute answer is due', 'money', false),
  ('lead_duplicate_days', '30', 'A new lead with the email or phone of an open lead from these days is marked a repeat', 'leads', false);

-- ------------------------------------------------------------------ texts: fall back, pause, drop
alter table app.text_outbox drop constraint text_outbox_status_check;
alter table app.text_outbox add constraint text_outbox_status_check check (status in ('queued', 'sent', 'failed', 'dropped', 'fell_back'));
alter table app.text_outbox add column outcome text check (outcome is null or length(outcome) <= 200);
create table app.text_line_state (
  id            boolean primary key default true check (id),
  paused_at     timestamptz,
  paused_reason text,
  last_try_at   timestamptz,
  alerted_on    date
);
insert into app.text_line_state default values;
alter table app.text_line_state enable row level security;
revoke all on app.text_line_state from public, anon, authenticated;

-- A text that cannot go. A notice whose email went with it is only marked; a text Sales wrote on a sale is emailed to the
-- seller in the BuyBack design; anything else (a sign-in code) stays failed, and the person sees it at once.
create function app.text_fall_back(p_id uuid, p_why text) returns void
language plpgsql security definer set search_path = app as $$
declare t app.text_outbox; s app.sale; v_email text;
begin
  select * into t from app.text_outbox where id = p_id for update;
  if t.id is null or t.status not in ('queued', 'failed') then return; end if;
  if t.code is not null then
    update app.text_outbox set status = 'fell_back', outcome = left('Not sent (' || p_why || '): the email of the same notice went', 200) where id = t.id;
    return;
  end if;
  if t.sale_id is not null and app.setting_bool('text_fallback_email_on', true) then
    select * into s from app.sale where id = t.sale_id;
    v_email := nullif(app.sale_email(s), '');
  end if;
  if v_email is null then
    update app.text_outbox set status = 'failed', outcome = left('Not sent (' || p_why || ')', 200) where id = t.id;
    return;
  end if;
  perform app.notify('text_fell_back', v_email, app.sale_vars(s) || jsonb_build_object('text_body', t.body), 'text-fallback:' || t.id);
  update app.text_outbox set status = 'fell_back', outcome = left('Not sent (' || p_why || '): emailed instead', 200) where id = t.id;
end $$;

-- Before texts are taken: a text waiting too long, or one about a sale that has moved on, is dropped (no late email either).
create function app.texts_tidy() returns integer
language plpgsql security definer set search_path = app as $$
declare n integer; m integer;
begin
  update app.text_outbox set status = 'dropped', outcome = 'Dropped: not sent in time, so it would have gone late'
    where status = 'queued' and created_at < now() - make_interval(mins => greatest(app.setting_num('text_stale_minutes', 120)::integer, 10));
  get diagnostics n = row_count;
  update app.text_outbox t set status = 'dropped', outcome = 'Dropped: the sale moved on'
    from app.sale s where t.status = 'queued' and t.sale_id = s.id and t.code is not null
      and ((t.code = 'offer_reminder' and s.status <> 'offered') or (t.code in ('final_offer_ready', 'final_offer_reminder') and s.status <> 'final_offer_sent')
        or s.status in ('cancelled', 'closed', 'returned', 'expired', 'declined'));
  get diagnostics m = row_count;
  return n + m;
end $$;

create or replace function app.texts_due(p_limit integer) returns jsonb
language plpgsql security definer set search_path = app as $$
declare st app.text_line_state; t record;
begin
  perform app.texts_tidy();
  select * into st from app.text_line_state where id for update;
  if st.paused_at is not null then
    if st.last_try_at is null or st.last_try_at < now() - make_interval(mins => greatest(app.setting_num('text_retry_paused_minutes', 30)::integer, 5)) then
      -- one text tries the line again; the first that goes ends the pause
      update app.text_line_state set last_try_at = now() where id;
      return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'to', to_phone, 'body', body, 'staff_id', staff_id)), '[]'::jsonb)
        from (select * from app.text_outbox where status = 'queued' order by created_at limit 1) x);
    end if;
    for t in select id from app.text_outbox where status = 'queued' order by created_at loop perform app.text_fall_back(t.id, 'texts are paused'); end loop;
    return '[]'::jsonb;
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'to', to_phone, 'body', body, 'staff_id', staff_id)), '[]'::jsonb)
    from (select * from app.text_outbox where status = 'queued' and attempts < 5 order by created_at limit least(p_limit, 50)) x);
end $$;

create or replace function app.texts_result(p jsonb) returns void
language plpgsql security definer set search_path = app as $$
declare r jsonb; t app.text_outbox; v_paused text;
begin
  for r in select * from jsonb_array_elements(coalesce(p, '[]'::jsonb)) loop
    select * into t from app.text_outbox where id = (r ->> 'id')::uuid for update;
    continue when t.id is null or t.status <> 'queued';
    update app.text_outbox set attempts = attempts + 1, error = case when (r ->> 'ok')::boolean then null else left(r ->> 'error', 200) end where id = t.id;
    if (r ->> 'ok')::boolean then
      update app.text_outbox set status = 'sent', sent_at = now() where id = t.id;
      update app.text_line_state set paused_at = null, paused_reason = null where id and paused_at is not null;
    elsif coalesce((r ->> 'paused')::boolean, false) then
      v_paused := coalesce(left(r ->> 'error', 120), 'out of text credits');
      update app.text_line_state set paused_at = coalesce(paused_at, now()), paused_reason = v_paused, last_try_at = now() where id;
      perform app.text_fall_back(t.id, 'the line is out of text credits');
    elsif t.attempts >= 4 or coalesce((r ->> 'final')::boolean, false) then
      perform app.text_fall_back(t.id, 'the line refused it');
    end if;
  end loop;
  if v_paused is not null and (select alerted_on is distinct from current_date from app.text_line_state where id) then
    update app.text_line_state set alerted_on = current_date where id;
    perform app.notify_staff('staff_texts_not_sending', array['admin'], jsonb_build_object('reason', v_paused, 'retry_minutes', app.setting_num('text_retry_paused_minutes', 30)::text),
      'Texts are not sending: sellers get emails instead', '/admin/settings', 'urgent', 'texts-paused:' || current_date);
  end if;
end $$;

-- ------------------------------------------------------------------ phone alerts that stay on
create table app.push_lost (
  id         uuid primary key default gen_random_uuid(),
  seller_id  uuid references app.seller (id) on delete cascade,
  staff_id   uuid references app.staff (id) on delete cascade,
  device     text not null,
  reason     text not null check (reason in ('gone', 'refused')),
  lost_at    timestamptz not null default now(),
  cleared_at timestamptz,
  check ((seller_id is null) <> (staff_id is null))
);
create index push_lost_seller on app.push_lost (seller_id) where seller_id is not null;
create index push_lost_staff on app.push_lost (staff_id) where staff_id is not null;
alter table app.push_lost enable row level security;
revoke all on app.push_lost from public, anon, authenticated;

select pg_temp.patch_fn('app.push_result(jsonb)'::regprocedure,
  $o$      delete from app.push_device where id = o.device_id;    -- the app was removed: its queue goes with it$o$,
  $n$      insert into app.push_lost (seller_id, staff_id, device, reason) select seller_id, staff_id, device, 'gone' from app.push_device where id = o.device_id;
      delete from app.push_device where id = o.device_id;    -- the app was removed: its queue goes with it (recorded in push_lost)$n$);
select pg_temp.patch_fn('app.push_result(jsonb)'::regprocedure,
  $o$      delete from app.push_device where id = o.device_id and fails >= 3;$o$,
  $n$      insert into app.push_lost (seller_id, staff_id, device, reason) select seller_id, staff_id, device, 'refused' from app.push_device where id = o.device_id and fails >= 3;
      delete from app.push_device where id = o.device_id and fails >= 3;$n$);
select pg_temp.patch_fn('app.push_register(jsonb)'::regprocedure,
  $o$  returning id into v_id;
  return jsonb_build_object('id', v_id);$o$,
  $n$  returning id into v_id;
  update app.push_lost set cleared_at = now() where cleared_at is null and (seller_id = v_s or staff_id = v_t);
  return jsonb_build_object('id', v_id);$n$);

-- The signed-in staff member's lost phones (the "Phone alerts stopped" banner).
create function app.push_lost_mine(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object('devices', (select count(*) from app.push_device where staff_id = app.staff_now()),
    'lost', (select coalesce(jsonb_agg(jsonb_build_object('device', device, 'at', lost_at) order by lost_at desc), '[]'::jsonb) from app.push_lost where staff_id = app.staff_now() and cleared_at is null)) $$;

-- ------------------------------------------------------------------ staff: last seen, suspension after inactivity
alter table app.staff add column last_seen_at timestamptz, add column suspended_at timestamptz, add column suspended_reason text,
  add column restore_requested_at timestamptz, add column inactive_warned_at timestamptz;

-- Each signed-in request: has the session ended, is the person suspended; marks them seen (at most every 5 minutes).
create function app.session_state(p_sid text, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_ended boolean := app.session_ended(p_sid, p_staff); v_susp boolean;
begin
  if v_ended then return jsonb_build_object('ended', true, 'suspended', false); end if;
  select suspended_at is not null into v_susp from app.staff where id = p_staff;
  if not v_susp then update app.staff set last_seen_at = now() where id = p_staff and (last_seen_at is null or last_seen_at < now() - interval '5 minutes'); end if;
  return jsonb_build_object('ended', false, 'suspended', coalesce(v_susp, false));
end $$;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$from app.staff where id = p_staff and active;$o$,
  $n$from app.staff where id = p_staff and active and suspended_at is null;$n$);
select pg_temp.patch_fn('app.notify_staff(text, text[], jsonb, text, text, text, text)'::regprocedure,
  $o$where active and (role = any (p_roles)$o$,
  $n$where active and suspended_at is null and (role = any (p_roles)$n$);

create function app.staff_inactivity_run() returns jsonb
language plpgsql security definer set search_path = app as $$
declare s app.staff; v_days integer := greatest(app.setting_num('staff_inactive_days', 5)::integer, 2); v_warn integer := app.setting_num('staff_inactive_warn_day', 3)::integer;
  v_from timestamptz := coalesce(nullif(app.setting_text('staff_inactive_grace_from', ''), '')::date, current_date)::timestamptz; v_since timestamptz; v_idle numeric; n_s integer := 0; n_w integer := 0;
begin
  for s in select * from app.staff where active and suspended_at is null and role <> 'admin' and not owner for update skip locked loop
    v_since := greatest(coalesce(s.last_seen_at, s.last_sign_in_at, s.created_at), v_from);
    v_idle := extract(epoch from now() - v_since) / 86400;
    if v_idle >= v_days then
      update app.staff set suspended_at = now(), suspended_reason = 'No use of the portal for ' || v_days || ' days in a row' where id = s.id;
      insert into app.audit_log (actor, action, subject, detail) values ('system', 'staff_suspended', s.id::text, jsonb_build_object('days', v_days, 'since', v_since));
      perform app.notify('staff_suspended', s.email, jsonb_build_object('first_name', app.first_name(s.name), 'days', v_days::text), 'staff-suspended:' || s.id || ':' || current_date);
      perform app.notify_staff('staff_member_suspended', array['admin'], jsonb_build_object('staff_name', s.name, 'days', v_days::text), s.name || ' was suspended after ' || v_days || ' days without the portal', '/admin/staff-access', 'normal', 'staff-suspended-admin:' || s.id || ':' || current_date);
      n_s := n_s + 1;
    elsif v_idle >= v_warn and (s.inactive_warned_at is null or s.inactive_warned_at < v_since) then
      update app.staff set inactive_warned_at = now() where id = s.id;
      perform app.notify('staff_inactive_warning', s.email, jsonb_build_object('first_name', app.first_name(s.name), 'days', v_days::text, 'days_left', greatest(v_days - floor(v_idle)::integer, 1)::text), 'staff-inactive:' || s.id || ':' || current_date);
      n_w := n_w + 1;
    end if;
  end loop;
  return jsonb_build_object('suspended', n_s, 'warned', n_w);
end $$;

-- The suspended person asks for access back (from /staff-restore; the door is closed to them, so the server passes the id
-- from their signed session).
create function app.staff_restore_request(p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app as $$
declare s app.staff;
begin
  select * into s from app.staff where id = p_staff and active for update;
  if s.id is null or s.suspended_at is null then return jsonb_build_object('ok', true, 'suspended', false); end if;
  if s.restore_requested_at is null or s.restore_requested_at < now() - interval '1 day' then
    update app.staff set restore_requested_at = now() where id = s.id;
    perform app.notify_staff('staff_restore_requested', array['admin'], jsonb_build_object('staff_name', s.name), s.name || ' asks for portal access back', '/admin/staff-access', 'urgent', 'staff-restore:' || s.id || ':' || current_date);
  end if;
  return jsonb_build_object('ok', true, 'suspended', true, 'requested_at', coalesce(s.restore_requested_at, now()));
end $$;

create function app.staff_restore_request_state(p_staff uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('suspended', suspended_at is not null, 'requested_at', restore_requested_at) from app.staff where id = p_staff $$;

create function app.staff_restore(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare s app.staff;
begin
  select * into s from app.staff where id = (p ->> 'staff_id')::uuid for update;
  if s.id is null or s.suspended_at is null then raise exception 'That person is not suspended.' using errcode = 'P0001'; end if;
  update app.staff set suspended_at = null, suspended_reason = null, restore_requested_at = null, inactive_warned_at = null, last_seen_at = now() where id = s.id;
  insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'staff_restored', s.id::text, jsonb_build_object('was', s.suspended_reason));
  perform app.notify('staff_access_restored', s.email, jsonb_build_object('first_name', app.first_name(s.name)), 'staff-restored:' || s.id || ':' || now()::date);
  return jsonb_build_object('ok', true);
end $$;

create function app.staff_access_list(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object('days', app.setting_num('staff_inactive_days', 5), 'rows', coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'role', s.role, 'last_seen_at', coalesce(s.last_seen_at, s.last_sign_in_at),
    'suspended_at', s.suspended_at, 'reason', s.suspended_reason, 'restore_requested_at', s.restore_requested_at) order by s.suspended_at desc nulls last, s.name), '[]'::jsonb))
  from app.staff s where s.active $$;

-- ------------------------------------------------------------------ academy reminders and the Work chats step
create table app.academy_nudge (
  staff_id uuid not null references app.staff (id) on delete cascade,
  since    date not null,
  day      integer not null,
  sent_at  timestamptz not null default now(),
  primary key (staff_id, since, day)
);
alter table app.academy_nudge enable row level security;
revoke all on app.academy_nudge from public, anon, authenticated;

-- Staff whose path is not passed get a reminder on each listed day without progress (a lesson opened or a quiz taken).
create function app.academy_nudge_run() returns integer
language plpgsql security definer set search_path = app as $$
declare r record; d integer; n integer := 0; v_days integer[] := array(select x::integer from jsonb_array_elements_text(coalesce((select value from app.setting where key = 'academy_nudge_days'), '[1,2,4]')) x order by 1 desc);
begin
  for r in
    select s.id, s.email, s.name, x.left_n, greatest(s.created_at, (select max(viewed_at) from app.academy_lesson_view v where v.staff_id = s.id), (select max(created_at) from app.academy_attempt a where a.staff_id = s.id)) last_at
    from app.staff s cross join lateral (
      select count(*) left_n from app.academy_path p join app.academy_path_section ps on ps.path_code = p.code
      where s.role = any (p.roles) and not exists (select 1 from app.academy_attempt a where a.staff_id = s.id and a.section_id = ps.section_id and a.passed)) x
    where s.active and s.suspended_at is null and s.role <> 'admin' and not s.owner and x.left_n > 0
  loop
    foreach d in array v_days loop
      if now() - r.last_at >= make_interval(days => d) and not exists (select 1 from app.academy_nudge where staff_id = r.id and since = r.last_at::date and day >= d) then
        insert into app.academy_nudge (staff_id, since, day) values (r.id, r.last_at::date, d);
        perform app.notify('staff_academy_nudge', r.email, jsonb_build_object('first_name', app.first_name(r.name), 'sections_left', r.left_n::text), 'academy-nudge:' || r.id || ':' || r.last_at::date || ':' || d);
        insert into app.alert (staff_id, code, tier, title, url, grp) values (r.id, 'staff_academy_nudge', 'normal', r.left_n || ' academy sections to go: pick up where you left off', '/staff/academy', 'academy');
        n := n + 1;
        exit;
      end if;
    end loop;
  end loop;
  if n > 0 then perform app.live_bump(array['alerts']); end if;
  return n;
end $$;

create table app.staff_chat_join (
  staff_id   uuid not null references app.staff (id) on delete cascade,
  grp        text not null check (grp in ('team', 'sales')),
  tag        text not null,
  joined_at  timestamptz not null default now(),
  primary key (staff_id, grp)
);
alter table app.staff_chat_join enable row level security;
revoke all on app.staff_chat_join from public, anon, authenticated;

create function app.role_label(p_role text) returns text language sql immutable set search_path = app as $$
  select case p_role when 'sales' then 'Sales' when 'intake' then 'Intake' when 'finance' then 'Finance' when 'admin' then 'Admin' else initcap(p_role) end $$;

-- The Work chats step: the groups this person joins, the member tag written for them, and what they have confirmed.
create function app.work_chats(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app as $$
declare s app.staff; v_sales boolean;
begin
  select * into s from app.staff where id = app.staff_now();
  v_sales := s.role in ('sales', 'admin') or not exists (select 1 from app.academy_path_section ps where ps.path_code = 'sales'
    and not exists (select 1 from app.academy_attempt a where a.staff_id = s.id and a.section_id = ps.section_id and a.passed));
  return jsonb_build_object('tag', app.first_name(s.name) || ' - ' || app.role_label(s.role), 'admin', s.role = 'admin',
    'groups', (select jsonb_agg(jsonb_build_object('grp', g.grp, 'title', g.title, 'url', nullif(app.setting_text(g.k, ''), ''),
      'joined_at', (select joined_at from app.staff_chat_join j where j.staff_id = s.id and j.grp = g.grp)) order by g.o)
      from (values ('team', 'Team group', 'whatsapp_team_group_url', 1), ('sales', 'Sales group', 'whatsapp_sales_group_url', 2)) g (grp, title, k, o) where g.grp = 'team' or v_sales));
end $$;

create function app.work_chat_confirm(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare s app.staff; v_grp text := p ->> 'grp';
begin
  select * into s from app.staff where id = app.staff_now();
  if v_grp not in ('team', 'sales') then raise exception 'Choose the group.' using errcode = 'P0001'; end if;
  if not coalesce((p ->> 'joined')::boolean, false) or not coalesce((p ->> 'tag_set')::boolean, false) then
    raise exception 'Tick both: you joined the group, and you set your member tag in it.' using errcode = 'P0001';
  end if;
  insert into app.staff_chat_join (staff_id, grp, tag) values (s.id, v_grp, app.first_name(s.name) || ' - ' || app.role_label(s.role))
    on conflict (staff_id, grp) do update set tag = excluded.tag, joined_at = now();
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ evidence for every price deduction
-- A device paid less than offered needs: photos of that device (a one-device sale may use the sale's inspection photos),
-- what was found (the seller reads it), the IMEI or serial checked for blacklist and finance, and the lock state.
create function app.deduction_evidence(p_sale uuid) returns jsonb
language sql stable security definer set search_path = app as $$
  with d as (
    select sd.*, (select count(*) from app.sale_device x where x.sale_id = sd.sale_id) n_dev,
      (select count(*) from app.document o where o.sale_id = sd.sale_id and o.kind = 'intake_photo' and o.purged_at is null
        and (o.device_id = sd.id or (o.device_id is null and (select count(*) from app.sale_device x where x.sale_id = sd.sale_id) = 1))) photos
    from app.sale_device sd where sd.sale_id = p_sale and sd.graded_at is not null and sd.final_unit_cents is not null and sd.final_unit_cents < sd.unit_cents
      and not sd.missing),
  m as (
    select d.*, array_remove(array[
      case when d.photos < app.setting_num('deduction_photo_min', 2) then (app.setting_num('deduction_photo_min', 2)::integer - d.photos) || ' more photo' || case when app.setting_num('deduction_photo_min', 2)::integer - d.photos > 1 then 's' else '' end || ' of this device' end,
      case when nullif(trim(d.grade_note), '') is null then 'what you found (the grade note)' end,
      case when d.imei_check = 'pending' then 'the IMEI blacklist and finance check' end,
      case when d.lock_state = 'unknown' then 'the lock check (iCloud, Google or managed)' end], null) needs
    from d)
  select jsonb_build_object('missing_count', (select count(*) from m where cardinality(needs) > 0),
    'devices', coalesce((select jsonb_agg(jsonb_build_object('device_id', id, 'n', n, 'model_name', model_name, 'quoted', quoted_condition, 'graded', graded_condition, 'deduction_cents', unit_cents - final_unit_cents,
      'photos', photos, 'photos_needed', app.setting_num('deduction_photo_min', 2), 'note', grade_note, 'imei_check', imei_check, 'lock_state', lock_state, 'missing', to_jsonb(needs)) order by n) from m), '[]'::jsonb)) $$;

-- Intake's To do follows the evidence: open while something is missing, done when it is all there.
create function app.deduction_todo_sync(p_sale uuid) returns void
language plpgsql security definer set search_path = app as $$
declare s app.sale; v jsonb;
begin
  select * into s from app.sale where id = p_sale;
  if s.id is null then return; end if;
  v := app.deduction_evidence(s.id);
  if (v ->> 'missing_count')::integer > 0 and s.status = 'received' then
    if not exists (select 1 from app.todo where source = 'sale_evidence:' || s.id and done_at is null) then
      insert into app.todo (title, due, priority, source, kind, role, url, detail) values ('Attach the evidence for the price change on ' || s.code, (now() at time zone 'America/Toronto')::date, 1,
        'sale_evidence:' || s.id, 'sale', 'intake', '/staff/sales/' || s.id, (select string_agg(x, '; ') from jsonb_array_elements(v -> 'devices') e, jsonb_array_elements_text(e -> 'missing') x));
      perform app.live_bump(array['todos']);
    end if;
  else
    update app.todo set done_at = now() where source = 'sale_evidence:' || s.id and done_at is null;
  end if;
end $$;
create function app.deduction_todo_trg() returns trigger language plpgsql security definer set search_path = app as $$
begin
  perform app.deduction_todo_sync(coalesce(new.sale_id, old.sale_id));
  return null;
end $$;
create trigger sale_device_evidence after update of graded_at, final_unit_cents, grade_note, imei_check, lock_state on app.sale_device for each row execute function app.deduction_todo_trg();
create trigger document_evidence after insert or update of purged_at on app.document for each row when (new.kind = 'intake_photo' and new.sale_id is not null) execute function app.deduction_todo_trg();

select pg_temp.patch_fn('app.intake_finish(jsonb)'::regprocedure,
  $o$declare s app.sale; v_total integer; v_missing integer;$o$,
  $n$declare s app.sale; v_total integer; v_missing integer; v_ev jsonb;$n$);
select pg_temp.patch_fn('app.intake_finish(jsonb)'::regprocedure,
  $o$then raise exception 'Add at least one inspection photo first.' using errcode = 'P0001'; end if;$o$,
  $n$then raise exception 'Add at least one inspection photo first.' using errcode = 'P0001'; end if;
  -- every price deduction carries its evidence (release 5); an Admin may go ahead without it, with a reason in the audit log
  v_ev := app.deduction_evidence(s.id);
  if (v_ev ->> 'missing_count')::integer > 0 then
    if app.role_now() = 'admin' and length(trim(coalesce(p ->> 'evidence_override', ''))) >= 10 then
      insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'deduction_evidence_override', s.code, jsonb_build_object('reason', left(trim(p ->> 'evidence_override'), 500), 'evidence', v_ev));
    else
      raise exception 'Attach the evidence for each price change first: %.', (select string_agg('device ' || (e ->> 'n') || ': ' || (select string_agg(x, ', ') from jsonb_array_elements_text(e -> 'missing') x), '; ')
        from jsonb_array_elements(v_ev -> 'devices') e where jsonb_array_length(e -> 'missing') > 0) using errcode = 'P0001';
    end if;
  end if;$n$);

-- ------------------------------------------------------------------ the dispute kit
create sequence app.dispute_number_seq start 101;
create table app.dispute (
  id              uuid primary key default gen_random_uuid(),
  number          text not null unique default 'DP-' || nextval('app.dispute_number_seq'),
  kind            text not null check (kind in ('payout', 'chargeback', 'small_claims')),
  reason          text not null check (reason in ('not_received', 'deduction', 'wrong_amount', 'fraud', 'not_recognized', 'not_as_described', 'credit_not_processed', 'duplicate', 'other')),
  sale_id         uuid references app.sale (id) on delete set null,
  resale_item_id  uuid references app.resale_item (id) on delete set null,
  lead_id         uuid references app.lead (id) on delete set null,
  amount_cents    integer not null check (amount_cents > 0),
  provider_ref    text check (provider_ref is null or length(provider_ref) <= 80),
  respond_by      date not null,
  status          text not null default 'open' check (status in ('open', 'submitted', 'won', 'lost', 'settled', 'closed')),
  claim           text not null check (length(claim) between 3 and 2000),
  outcome_note    text check (outcome_note is null or length(outcome_note) <= 2000),
  opened_by       uuid references app.staff (id) on delete set null,
  opened_at       timestamptz not null default now(),
  submitted_at    timestamptz,
  closed_at       timestamptz,
  warned_at       timestamptz,
  check (sale_id is not null or resale_item_id is not null)
);
create index dispute_sale on app.dispute (sale_id);
create index dispute_item on app.dispute (resale_item_id);
create index dispute_lead on app.dispute (lead_id);
create index dispute_opened_by on app.dispute (opened_by);
create index dispute_open on app.dispute (respond_by) where status in ('open', 'submitted');
alter table app.dispute enable row level security;
revoke all on app.dispute from public, anon, authenticated;

create function app.dispute_open(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_kind text := p ->> 'kind'; v_sale uuid; v_item uuid; v_id uuid; v_num text; v_code text := upper(trim(coalesce(p ->> 'ref', ''))); v_cents integer := (p ->> 'amount_cents')::integer;
begin
  if v_kind not in ('payout', 'chargeback', 'small_claims') then raise exception 'Choose what kind of dispute it is.' using errcode = 'P0001'; end if;
  select id into v_sale from app.sale where code = v_code or code = 'BB-' || v_code;
  select id into v_item from app.resale_item where number = v_code;
  if v_sale is null and v_item is null then raise exception 'Enter the sale code (BB-...) or the shop item number.' using errcode = 'P0001'; end if;
  if v_cents is null or v_cents <= 0 then raise exception 'Enter the amount in dispute.' using errcode = 'P0001'; end if;
  if nullif(trim(p ->> 'claim'), '') is null then raise exception 'Write what the other side says.' using errcode = 'P0001'; end if;
  if nullif(p ->> 'respond_by', '') is null or (p ->> 'respond_by')::date < current_date then raise exception 'Enter the date the answer is due (today or later).' using errcode = 'P0001'; end if;
  insert into app.dispute (kind, reason, sale_id, resale_item_id, amount_cents, provider_ref, respond_by, claim, opened_by)
  values (v_kind, coalesce(nullif(p ->> 'reason', ''), 'other'), v_sale, v_item, v_cents, nullif(left(trim(p ->> 'provider_ref'), 80), ''), (p ->> 'respond_by')::date, left(trim(p ->> 'claim'), 2000), app.staff_now())
  returning id, number into v_id, v_num;
  insert into app.todo (title, due, priority, source, kind, role, url) values ('Answer dispute ' || v_num, (p ->> 'respond_by')::date, 1, 'dispute:' || v_id, 'money', 'finance', '/staff/disputes/' || v_id);
  perform app.emit('dispute.opened', 'dispute', v_id::text, jsonb_build_object('kind', v_kind), 'Dispute opened: ' || v_num, '/staff/disputes/' || v_id);
  perform app.live_bump(array['todos', 'payouts']);
  return jsonb_build_object('ok', true, 'id', v_id, 'number', v_num);
end $$;

create function app.dispute_update(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare d app.dispute; v_status text := p ->> 'status';
begin
  select * into d from app.dispute where id = (p ->> 'id')::uuid for update;
  if d.id is null then raise exception 'That dispute was not found.' using errcode = 'P0001'; end if;
  if v_status not in ('open', 'submitted', 'won', 'lost', 'settled', 'closed') then raise exception 'Choose the status.' using errcode = 'P0001'; end if;
  if v_status in ('won', 'lost', 'settled', 'closed') and nullif(trim(p ->> 'note'), '') is null then raise exception 'Write how it ended.' using errcode = 'P0001'; end if;
  update app.dispute set status = v_status, outcome_note = coalesce(nullif(left(trim(p ->> 'note'), 2000), ''), outcome_note),
    submitted_at = case when v_status = 'submitted' then coalesce(submitted_at, now()) else submitted_at end,
    closed_at = case when v_status in ('won', 'lost', 'settled', 'closed') then now() end where id = d.id;
  if v_status <> 'open' then update app.todo set done_at = now() where source = 'dispute:' || d.id and done_at is null; end if;
  perform app.live_bump(array['todos']);
  return jsonb_build_object('ok', true);
end $$;

create function app.disputes_list(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'number', d.number, 'kind', d.kind, 'reason', d.reason, 'amount_cents', d.amount_cents, 'status', d.status, 'respond_by', d.respond_by,
    'ref', coalesce(s.code, i.number), 'opened_at', d.opened_at) order by (d.status in ('open', 'submitted')) desc, d.respond_by, d.opened_at desc), '[]'::jsonb)
  from app.dispute d left join app.sale s on s.id = d.sale_id left join app.resale_item i on i.id = d.resale_item_id $$;

-- The cover letter, in plain words, per kind and reason. It states facts the pack proves; staff edit nothing in it.
create function app.dispute_letter(d app.dispute, s app.sale, i app.resale_item) returns text
language sql stable security definer set search_path = app as $$
  select concat_ws(E'\n\n',
    'Re: ' || case d.kind when 'chargeback' then 'card dispute ' when 'small_claims' then 'claim ' else 'payout question ' end || coalesce(d.provider_ref || ', ', '') || 'our reference ' || d.number || ', amount ' || app.money(d.amount_cents) || '.',
    case
      when d.kind = 'payout' and d.reason = 'not_received' then 'The payout for sale ' || s.code || ' was sent' || coalesce(' on ' || (select app.day_text(max(y.sent_at)) from app.payout y where y.sale_id = s.id and y.status = 'sent'), '') || coalesce(' by ' || (select max(y.method) from app.payout y where y.sale_id = s.id and y.status = 'sent'), '') || coalesce(', reference ' || (select max(y.reference) from app.payout y where y.sale_id = s.id and y.status = 'sent'), '') || ', to the details the seller gave when signing the bill of sale. The payout record is attached.'
      when d.kind = 'payout' and d.reason in ('deduction', 'wrong_amount') then 'The seller accepted an offer of ' || app.money(s.offer_cents) || ' for the device as they described it. On inspection the device did not match that description; the final offer of ' || coalesce(app.money(s.final_cents), 'the amount shown') || ' was sent with the reason, and the seller could decline it and have the device sent back free. Each price change is shown below with the photos, what was found and the checks made.'
      when d.kind = 'chargeback' and d.reason in ('fraud', 'not_recognized') then 'The buyer arranged the purchase of ' || coalesce(i.title, 'the device') || ' with our team and received it. The purchase record, the contact with the buyer and the device record are attached.'
      when d.kind = 'chargeback' and d.reason = 'not_as_described' then 'The device ' || coalesce(i.title, '') || ' was sold as described: graded on a written checklist, erased, and its IMEI checked clear of blacklist and finance. The grading, photos and checks are attached.'
      when d.kind = 'chargeback' and d.reason = 'credit_not_processed' then 'No return was received for this device, so no credit was due under the shop terms. The record of the sale and any messages are attached.'
      when d.kind = 'chargeback' and d.reason = 'duplicate' then 'This is one purchase, charged once. The single sale record is attached.'
      else 'The record of this sale, the signed documents and every notice sent are attached.' end,
    case when s.id is not null then 'The seller signed the bill of sale' || coalesce(' on ' || (select app.day_text(a.signed_at) from app.agreement a where a.sale_id = s.id order by a.signed_at limit 1), '') || ', declaring they own the device, that it is not stolen, and that the description was true. The signed copy carries its fingerprint (SHA-256) and the device used to sign.' end,
    'We ask that the dispute be decided in our favour. Every document named here is in the attached pack.') $$;

create function app.dispute_pack(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app as $$
declare d app.dispute; s app.sale; i app.resale_item; v_sale uuid;
begin
  select * into d from app.dispute where id = (p ->> 'id')::uuid;
  if d.id is null then return null; end if;
  select * into i from app.resale_item where id = d.resale_item_id;
  v_sale := coalesce(d.sale_id, (select sd.sale_id from app.sale_device sd where sd.id = i.sale_device_id));
  select * into s from app.sale where id = v_sale;
  return jsonb_build_object('dispute', to_jsonb(d) || jsonb_build_object('ref', coalesce(s.code, i.number)), 'letter', app.dispute_letter(d, s, i),
    'sale', case when s.id is not null then jsonb_build_object('id', s.id, 'code', s.code, 'title', s.title, 'status', s.status, 'offer_cents', s.offer_cents, 'final_cents', s.final_cents,
      'final_offer_reason', s.final_offer_reason, 'route', s.route, 'offered_at', s.offered_at, 'accepted_at', s.accepted_at, 'received_at', s.received_at, 'inspected_at', s.inspected_at,
      'final_offer_at', s.final_offer_at, 'final_decided_at', s.final_decided_at, 'paid_at', s.paid_at, 'seller', s.contact ->> 'name', 'email', app.sale_email(s)) end,
    'agreement', (select jsonb_build_object('kind', a.kind, 'signer', a.signer_name, 'signed_at', a.signed_at, 'sha256', a.sha256, 'version', a.template_version, 'declarations', a.declarations, 'device', a.signer_ua, 'network_key', a.signer_ip_key)
      from app.agreement a where a.sale_id = s.id order by a.signed_at limit 1),
    'identity', (select jsonb_build_object('status', c.status, 'at', c.created_at) from app.identity_check c where c.seller_id = s.seller_id order by c.created_at desc limit 1),
    'devices', (select coalesce(jsonb_agg(jsonb_build_object('n', sd.n, 'model', sd.model_name, 'storage', sd.storage, 'quoted', sd.quoted_condition, 'graded', sd.graded_condition, 'offered_cents', sd.unit_cents,
      'final_cents', sd.final_unit_cents, 'note', sd.grade_note, 'checklist', sd.checklist, 'imei', sd.imei, 'serial', sd.serial, 'imei_check', sd.imei_check, 'imei_check_note', sd.imei_check_note,
      'imei_checked_at', sd.imei_checked_at, 'lock_state', sd.lock_state, 'wiped', sd.wiped, 'graded_at', sd.graded_at, 'graded_by', (select name from app.staff where id = sd.graded_by)) order by sd.n), '[]'::jsonb)
      from app.sale_device sd where sd.sale_id = s.id or sd.id = i.sale_device_id),
    'deductions', case when s.id is not null then app.deduction_evidence(s.id) end,
    'photos', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'kind', o.kind, 'at', o.created_at, 'device_n', (select n from app.sale_device where id = o.device_id), 'sha256', o.sha256) order by o.created_at), '[]'::jsonb)
      from app.document o where o.sale_id = s.id and o.kind in ('intake_photo', 'device_photo') and o.purged_at is null),
    'shop_item', case when i.id is not null then jsonb_build_object('number', i.number, 'title', i.title, 'condition', i.condition, 'price_cents', i.price_cents, 'sold_at', i.sold_at, 'description', i.description) end,
    'shop_photos', (select coalesce(jsonb_agg(jsonb_build_object('id', ph.id) ), '[]'::jsonb) from app.resale_photo ph where ph.item_id = i.id),
    'buyer', (select jsonb_build_object('name', l.name, 'email', l.email, 'phone', l.phone, 'created_at', l.created_at, 'notes', (select coalesce(jsonb_agg(jsonb_build_object('at', n.at, 'kind', n.kind, 'body', n.body) order by n.at), '[]'::jsonb) from app.lead_note n where n.lead_id = l.id))
      from app.lead l where l.id = d.lead_id),
    'notices', (select coalesce(jsonb_agg(jsonb_build_object('code', o.code, 'to', o.to_address, 'status', o.status, 'at', o.created_at, 'sent_at', o.sent_at, 'provider', o.provider, 'message_id', o.message_id) order by o.created_at), '[]'::jsonb)
      from app.notification_outbox o where s.id is not null and (o.vars ->> 'sale_id' = s.id::text or o.dedupe_key like '%' || s.id::text || '%')),
    'texts', (select coalesce(jsonb_agg(jsonb_build_object('at', t.created_at, 'status', t.status, 'body', t.body, 'outcome', t.outcome) order by t.created_at), '[]'::jsonb) from app.text_outbox t where t.sale_id = s.id),
    'payouts', (select coalesce(jsonb_agg(jsonb_build_object('kind', y.kind, 'amount_cents', y.amount_cents, 'tip_cents', y.tip_cents, 'method', y.method, 'status', y.status, 'reference', y.reference, 'sent_at', y.sent_at,
      'sent_by', (select name from app.staff where id = y.sent_by), 'approved_by', (select name from app.staff where id = y.approved_by)) order by y.created_at), '[]'::jsonb) from app.payout y where y.sale_id = s.id),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('at', m.at, 'from', m.sender, 'body', m.body) order by m.at), '[]'::jsonb) from app.sale_message m where m.sale_id = s.id),
    'history', (select coalesce(jsonb_agg(to_jsonb(h) - 'sale_id' order by h.at), '[]'::jsonb) from app.sale_history h where h.sale_id = s.id),
    'other_sales', (select coalesce(jsonb_agg(jsonb_build_object('code', o.code, 'status', o.status, 'paid_at', o.paid_at) order by o.created_at), '[]'::jsonb) from app.sale o where s.seller_id is not null and o.seller_id = s.seller_id and o.id <> s.id));
end $$;

create function app.disputes_tick() returns integer
language plpgsql security definer set search_path = app as $$
declare d app.dispute; n integer := 0;
begin
  for d in select * from app.dispute where status = 'open' and warned_at is null and respond_by <= current_date + app.setting_num('dispute_warn_days', 3)::integer for update skip locked loop
    update app.dispute set warned_at = now() where id = d.id;
    perform app.notify_staff('staff_dispute_due', array['finance'], jsonb_build_object('dispute_number', d.number, 'dispute_id', d.id, 'respond_by', app.day_text(d.respond_by::timestamptz), 'amount', app.money(d.amount_cents)),
      'Dispute ' || d.number || ' needs its answer by ' || app.day_text(d.respond_by::timestamptz), '/staff/disputes/' || d.id, 'urgent', 'dispute-due:' || d.id);
    n := n + 1;
  end loop;
  return n;
end $$;

-- ------------------------------------------------------------------ tips from the payout
alter table app.payout add column tip_cents integer not null default 0 check (tip_cents >= 0);
create table app.tip (
  id         uuid primary key default gen_random_uuid(),
  sale_id    uuid not null references app.sale (id) on delete cascade,
  payout_id  uuid references app.payout (id) on delete set null,
  seller_id  uuid references app.seller (id) on delete set null,
  cents      integer not null check (cents > 0),
  created_at timestamptz not null default now()
);
create unique index tip_one_per_sale on app.tip (sale_id);
create index tip_payout on app.tip (payout_id);
create index tip_seller on app.tip (seller_id);
create table app.tip_share (
  tip_id   uuid not null references app.tip (id) on delete cascade,
  staff_id uuid not null references app.staff (id) on delete cascade,
  why      text not null check (why in ('sales', 'handoff', 'both')),
  cents    integer not null check (cents > 0),
  primary key (tip_id, staff_id)
);
create index tip_share_staff on app.tip_share (staff_id);
alter table app.tip enable row level security; alter table app.tip_share enable row level security;
revoke all on app.tip, app.tip_share from public, anon, authenticated;

-- What a seller may tip now: only while the payout waits (not yet approved or sent), and only when staff handled the sale.
create function app.tip_state(p_sale uuid) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object('allowed', app.setting_bool('tips_on', true) and y.id is not null and t.id is null and (s.owner_id is not null or s.received_by is not null),
    'payout_cents', y.amount_cents, 'tipped_cents', t.cents, 'max_cents', floor(coalesce(y.amount_cents, 0) * app.setting_num('tip_max_pct', 25) / 100)::integer,
    'options', (select coalesce(jsonb_agg(jsonb_build_object('pct', v::integer, 'cents', (round(coalesce(y.amount_cents, 0) * v::integer / 100.0 / 100) * 100)::integer)), '[]'::jsonb)
      from jsonb_array_elements_text(coalesce((select value from app.setting where key = 'tip_percents'), '[5,10,15]')) v))
  from app.sale s left join app.payout y on y.sale_id = s.id and y.kind = 'payout' and y.status in ('due', 'ready')
    left join app.tip t on t.sale_id = s.id where s.id = p_sale $$;

create function app.sale_tip(p_sale uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare s app.sale; y app.payout; v_cents integer := (p ->> 'cents')::integer; v_id uuid; v_sales uuid; v_hand uuid; v_half integer;
begin
  select * into s from app.sale where id = p_sale for update;
  if not app.setting_bool('tips_on', true) then raise exception 'Tips are not taken at the moment.' using errcode = 'P0001'; end if;
  select * into y from app.payout where sale_id = s.id and kind = 'payout' and status in ('due', 'ready') for update;
  if y.id is null then raise exception 'A tip can be added only while your payout is being prepared.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.tip where sale_id = s.id) then raise exception 'You already left a tip on this sale. Thank you.' using errcode = 'P0001'; end if;
  if v_cents is null or v_cents < 100 then raise exception 'Choose a tip of at least $1.' using errcode = 'P0001'; end if;
  if v_cents > floor(y.amount_cents * app.setting_num('tip_max_pct', 25) / 100) or v_cents >= y.amount_cents then raise exception 'That tip is more than we can take from this payout.' using errcode = 'P0001'; end if;
  v_sales := (select id from app.staff where id = s.owner_id and active);
  v_hand := (select id from app.staff where id = s.received_by and active);
  if v_sales is null and v_hand is null then raise exception 'Tips go to the team who handled your sale, and no one is listed on this one.' using errcode = 'P0001'; end if;
  insert into app.tip (sale_id, payout_id, seller_id, cents) values (s.id, y.id, s.seller_id, v_cents) returning id into v_id;
  if v_sales is not null and v_hand is not null and v_sales <> v_hand then
    v_half := v_cents / 2;
    insert into app.tip_share (tip_id, staff_id, why, cents) values (v_id, v_sales, 'sales', v_cents - v_half), (v_id, v_hand, 'handoff', v_half);
  else
    insert into app.tip_share (tip_id, staff_id, why, cents) values (v_id, coalesce(v_sales, v_hand), case when v_sales = v_hand then 'both' when v_sales is not null then 'sales' else 'handoff' end, v_cents);
  end if;
  update app.payout set amount_cents = amount_cents - v_cents, tip_cents = tip_cents + v_cents where id = y.id;
  insert into app.alert (staff_id, code, tier, title, url, grp) select ts.staff_id, 'staff_tip_received', 'normal', 'A seller tipped you ' || app.money(ts.cents) || ' on ' || s.code, '/staff/scorecard', 'tip' from app.tip_share ts where ts.tip_id = v_id;
  perform app.emit('sale.tip', 'sale', s.id::text, jsonb_build_object('cents', v_cents), 'Seller tip ' || app.money(v_cents) || ': ' || s.code, '/staff/sales/' || s.id);
  perform app.live_bump(array['alerts', 'payouts']);
  return jsonb_build_object('ok', true, 'cents', v_cents);
end $$;

create function app.sale_tip_state(p_token text, p_seller uuid, p_id uuid) returns jsonb
language sql stable security definer set search_path = app as $$ select app.tip_state(app.sale_id_for(p_token, p_seller, p_id)) $$;

select pg_temp.patch_fn('app.seller_act(text, uuid, uuid, text, jsonb)'::regprocedure,
  $o$    when 'message' then return app.sale_message_from_seller(v, p ->> 'body');$o$,
  $n$    when 'message' then return app.sale_message_from_seller(v, p ->> 'body');
    when 'tip' then return app.sale_tip(v, p);$n$);

create function app.my_tips(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object('total_cents', coalesce(sum(ts.cents), 0), 'month_cents', coalesce(sum(ts.cents) filter (where t.created_at >= date_trunc('month', now())), 0),
    'rows', coalesce(jsonb_agg(jsonb_build_object('code', s.code, 'cents', ts.cents, 'why', ts.why, 'at', t.created_at) order by t.created_at desc) filter (where t.created_at > now() - interval '90 days'), '[]'::jsonb))
  from app.tip_share ts join app.tip t on t.id = ts.tip_id join app.sale s on s.id = t.sale_id where ts.staff_id = app.staff_now() $$;

create function app.tips_report(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object('people', (select coalesce(jsonb_agg(jsonb_build_object('name', st.name, 'cents', x.c, 'n', x.n) order by x.c desc), '[]'::jsonb)
      from (select staff_id, sum(cents) c, count(*) n from app.tip_share group by 1) x join app.staff st on st.id = x.staff_id),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('code', s.code, 'cents', t.cents, 'at', t.created_at, 'shares', (select jsonb_agg(jsonb_build_object('name', st.name, 'cents', ts.cents, 'why', ts.why)) from app.tip_share ts join app.staff st on st.id = ts.staff_id where ts.tip_id = t.id)) order by t.created_at desc), '[]'::jsonb)
      from (select * from app.tip order by created_at desc limit 200) t join app.sale s on s.id = t.sale_id)) $$;

-- the books: tips owed to staff; the seller's payable covers the payout and the tip together
insert into app.ledger_account (code, name, type, cra_line, note) values ('2220', 'Tips payable to staff', 'liability', null, 'Tips sellers left from their payout, paid with pay');
alter table app.journal drop constraint journal_kind_check;
alter table app.journal add constraint journal_kind_check check (kind in ('payout_due', 'payout', 'payout_back', 'payout_void', 'correction', 'fee', 'shop_sale', 'partner', 'commission', 'expense', 'manual', 'reversal', 'tip'));
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure,
  $o$jsonb_build_array(jsonb_build_object('a', '1200', 'cents', y.amount_cents - least(s.bonus_cents, y.amount_cents)), jsonb_build_object('a', '5010', 'cents', least(s.bonus_cents, y.amount_cents)),
              jsonb_build_object('a', '2000', 'party', y.seller_id, 'cents', -y.amount_cents)))$o$,
  $n$jsonb_build_array(jsonb_build_object('a', '1200', 'cents', y.amount_cents + y.tip_cents - least(s.bonus_cents, y.amount_cents + y.tip_cents)), jsonb_build_object('a', '5010', 'cents', least(s.bonus_cents, y.amount_cents + y.tip_cents)),
              jsonb_build_object('a', '2000', 'party', y.seller_id, 'cents', -(y.amount_cents + y.tip_cents))))$n$);
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure,
  $o$    order by 2 limit v_lim$o$,
  $n$    union all select 'tip:' || t.id, 12, t.id::text from app.tip t where t.payout_id is not null and exists (select 1 from app.journal j where j.source_key = 'payout_due:' || t.payout_id)
      and not exists (select 1 from app.journal j where j.source_key = 'tip:' || t.id)
    order by 2 limit v_lim$n$);
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure,
  $o$        else perform app.ledger_post(r.k, 'expense',$o$,
  $n$        -- a seller's tip: taken from what they are owed, owed to the staff who handled the sale
        when 12 then perform app.ledger_post(r.k, 'tip', app.ledger_day(t.created_at), s.code, 'Seller tip to the team on ' || s.code,
            jsonb_build_array(jsonb_build_object('a', '2000', 'party', t.seller_id, 'cents', t.cents)) || (select jsonb_agg(jsonb_build_object('a', '2220', 'party', ts.staff_id, 'cents', -ts.cents)) from app.tip_share ts where ts.tip_id = t.id))
          from app.tip t join app.sale s on s.id = t.sale_id where t.id = r.i::uuid;
        else perform app.ledger_post(r.k, 'expense',$n$);

-- ------------------------------------------------------------------ leads: where they came from, repeats and merging
alter table app.lead add column landing_path text, add column search_terms text, add column source_channel text,
  add column duplicate_of uuid references app.lead (id) on delete set null, add column merged_into uuid references app.lead (id) on delete set null;
create index lead_duplicate_of on app.lead (duplicate_of);
create index lead_merged_into on app.lead (merged_into);
create index lead_email_lower on app.lead (lower(email)) where email is not null;
create index lead_phone_open on app.lead (phone) where phone is not null;

-- Where a visit came from, in the words Sales use: the AI assistants and search engines by name, paid and social apart.
create function app.lead_channel(p_ref text, p_utm jsonb, p_source text) returns text
language sql immutable set search_path = app as $$
  select case
    when coalesce(p_utm ->> 'source', '') ~* 'chatgpt|openai' or coalesce(p_ref, '') ~* 'chatgpt\.com|chat\.openai\.com' then 'ChatGPT'
    when coalesce(p_utm ->> 'source', '') ~* 'perplexity' or coalesce(p_ref, '') ~* 'perplexity\.ai' then 'Perplexity'
    when coalesce(p_ref, '') ~* 'gemini\.google\.com|bard\.google' then 'Gemini'
    when coalesce(p_ref, '') ~* 'copilot\.microsoft\.com' then 'Copilot'
    when coalesce(p_utm ->> 'source', '') ~* '^google' or coalesce(p_ref, '') ~* '(^|\.|//)google\.[a-z.]+(/|$)' then case when coalesce(p_utm ->> 'medium', '') ~* 'cpc|paid|ppc' or coalesce(p_utm ->> 'gclid', '') <> '' then 'Google Ads' else 'Google' end
    when coalesce(p_utm ->> 'source', '') ~* '^bing' or coalesce(p_ref, '') ~* 'bing\.com' then 'Bing'
    when coalesce(p_utm ->> 'source', '') ~* 'duckduckgo' or coalesce(p_ref, '') ~* 'duckduckgo\.com' then 'DuckDuckGo'
    when coalesce(p_utm ->> 'source', '') ~* 'facebook|^fb|meta' or coalesce(p_ref, '') ~* 'facebook\.com|fb\.me|m\.facebook' then case when coalesce(p_utm ->> 'medium', '') ~* 'cpc|paid' then 'Facebook Ads' else 'Facebook' end
    when coalesce(p_utm ->> 'source', '') ~* 'instagram|^ig' or coalesce(p_ref, '') ~* 'instagram\.com' then 'Instagram'
    when coalesce(p_utm ->> 'source', '') ~* 'tiktok' or coalesce(p_ref, '') ~* 'tiktok\.com' then 'TikTok'
    when coalesce(p_ref, '') ~* 'youtube\.com|youtu\.be' then 'YouTube'
    when coalesce(p_ref, '') ~* 'reddit\.com' then 'Reddit'
    when p_source in ('email', 'phone', 'call', 'chat', 'messenger', 'instagram', 'whatsapp', 'partner') then initcap(p_source)
    when nullif(p_utm ->> 'source', '') is not null then initcap(p_utm ->> 'source')
    when nullif(p_ref, '') is not null and p_ref !~* 'buybackprogram\.ca' then coalesce(substring(p_ref from '^[a-z]+://(?:www\.)?([^/:?#]+)'), 'Another site')
    else 'Direct' end $$;

-- The search words: the ad's keyword, else the q= of a search engine's address (most engines no longer send it).
create function app.lead_terms(p_ref text, p_utm jsonb) returns text
language sql immutable set search_path = app as $$
  select nullif(left(trim(replace(replace(replace(replace(coalesce(nullif(p_utm ->> 'term', ''), substring(coalesce(p_ref, '') from '[?&](?:q|p|query|text)=([^&#]+)')), '+', ' '), '%20', ' '), '%27', ''''), '%22', '"')), 200), '') $$;

create function app.lead_source_fill() returns trigger
language plpgsql security definer set search_path = app as $$
declare v app.visitor_session;
begin
  if new.visitor is not null then select * into v from app.visitor_session where vid = new.visitor order by first_at limit 1; end if;
  if (new.utm is null or new.utm = '{}'::jsonb) and v.utm is not null then new.utm := v.utm; end if;
  new.referrer := coalesce(nullif(new.referrer, ''), v.referrer);
  new.landing_path := coalesce(new.landing_path, left(v.landing, 300), left(new.path, 300));
  new.source_channel := coalesce(new.source_channel, app.lead_channel(new.referrer, new.utm, new.source));
  new.search_terms := coalesce(new.search_terms, app.lead_terms(new.referrer, new.utm));
  return new;
end $$;
create trigger lead_source before insert on app.lead for each row execute function app.lead_source_fill();

-- A repeat: the same email or phone as an open lead of the last days. The new lead points at it; Sales merge in one step.
create function app.lead_repeat_mark() returns trigger
language plpgsql security definer set search_path = app as $$
declare v_dup app.lead;
begin
  if new.kind in ('game', 'chat') then return null; end if;
  select * into v_dup from app.lead o where o.id <> new.id and o.merged_into is null and o.status not in ('won', 'lost', 'spam')
    and o.created_at > now() - make_interval(days => app.setting_num('lead_duplicate_days', 30)::integer)
    and ((new.email is not null and lower(o.email) = lower(new.email)) or (new.phone is not null and o.phone = new.phone)) order by o.created_at limit 1;
  if v_dup.id is null then return null; end if;
  update app.lead set duplicate_of = v_dup.id where id = new.id;
  insert into app.lead_note (lead_id, body, kind) values (new.id, 'The same person has an open lead from ' || app.day_text(v_dup.created_at) || '. Merge them on this page.', 'status');
  return null;
end $$;
create trigger lead_repeat after insert on app.lead for each row execute function app.lead_repeat_mark();

create function app.lead_extras(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object('source_channel', l.source_channel, 'search_terms', l.search_terms, 'landing_path', l.landing_path, 'referrer', l.referrer, 'utm', l.utm, 'merged_into', l.merged_into,
    'duplicate_of', (select jsonb_build_object('id', d.id, 'name', d.name, 'created_at', d.created_at, 'status', d.status) from app.lead d where d.id = l.duplicate_of and d.merged_into is null),
    'repeats', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'created_at', r.created_at, 'status', r.status) order by r.created_at desc), '[]'::jsonb) from app.lead r where r.duplicate_of = l.id and r.merged_into is null))
  from app.lead l where l.id = (p ->> 'id')::uuid $$;

-- Merge: the repeat's notes and sale move to the lead kept, its missing contact details fill in, and it closes as merged.
create function app.lead_merge(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare k app.lead; d app.lead;
begin
  select * into k from app.lead where id = (p ->> 'keep')::uuid for update;
  select * into d from app.lead where id = (p ->> 'drop')::uuid for update;
  if k.id is null or d.id is null or k.id = d.id then raise exception 'Choose the two leads to merge.' using errcode = 'P0001'; end if;
  if k.merged_into is not null or d.merged_into is not null then raise exception 'One of these leads was already merged.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.sale where lead_id = k.id) and exists (select 1 from app.sale where lead_id = d.id) then raise exception 'Both leads have a sale. Keep them apart.' using errcode = 'P0001'; end if;
  update app.sale set lead_id = k.id where lead_id = d.id;
  update app.lead_note set lead_id = k.id where lead_id = d.id;
  update app.lead set duplicate_of = k.id where duplicate_of = d.id and id <> k.id;
  update app.lead set name = coalesce(k.name, d.name), email = coalesce(k.email, d.email), phone = coalesce(k.phone, d.phone), company = coalesce(k.company, d.company),
    value_cents = greatest(coalesce(k.value_cents, 0), coalesce(d.value_cents, 0)), duplicate_of = null, updated_at = now() where id = k.id;
  update app.lead set merged_into = k.id, duplicate_of = null, status = 'lost', outcome_reason = 'Merged into the other lead of the same person', closed_at = now(), updated_at = now() where id = d.id;
  insert into app.lead_note (lead_id, body, kind) values (k.id, 'Merged the lead of ' || app.day_text(d.created_at) || ' into this one.', 'status');
  insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'lead_merge', k.id::text, jsonb_build_object('merged', d.id));
  perform app.live_bump(array['leads']);
  return jsonb_build_object('ok', true, 'id', k.id);
end $$;

-- the leads already on file get their source and landing page
update app.lead l set source_channel = app.lead_channel(l.referrer, l.utm, l.source), search_terms = app.lead_terms(l.referrer, l.utm),
  landing_path = coalesce((select left(v.landing, 300) from app.visitor_session v where v.vid = l.visitor order by v.first_at limit 1), left(l.path, 300)) where l.source_channel is null;

-- ------------------------------------------------------------------ emails, door routes, grants
insert into app.notification_type (code, audience, category, label) values
  ('text_fell_back', 'seller', 'transactional', 'A text we could not send, by email'),
  ('staff_texts_not_sending', 'staff', 'staff', 'Texts are paused: emails go instead'),
  ('staff_inactive_warning', 'staff', 'staff', 'Use the portal or your access pauses'),
  ('staff_suspended', 'staff', 'staff', 'You no longer have access'),
  ('staff_access_restored', 'staff', 'staff', 'Your access is back'),
  ('staff_member_suspended', 'staff', 'staff', 'A staff member was suspended'),
  ('staff_restore_requested', 'staff', 'staff', 'A staff member asks for access back'),
  ('staff_academy_nudge', 'staff', 'staff', 'Academy reminder'),
  ('staff_dispute_due', 'staff', 'staff', 'A dispute answer is due');

update app.notification_type set notice_title = 'A message about your sale', notice_body = 'We could not text you, so the message from our team is in your email.', notice_link = '/account/sales/{sale_id}'
  where code = 'text_fell_back';

insert into app.door_route (route, fn, roles, refusal) values
  ('staff_read:push_lost', 'app.push_lost_mine', null, null),
  ('staff_read:work_chats', 'app.work_chats', null, null),
  ('staff_do:work_chat_confirm', 'app.work_chat_confirm', null, null),
  ('admin_read:staff_access', 'app.staff_access_list', null, null),
  ('admin_do:staff_restore', 'app.staff_restore', null, null),
  ('staff_read:disputes', 'app.disputes_list', array['finance'], 'This is for Finance and administrators.'),
  ('staff_read:dispute_pack', 'app.dispute_pack', array['finance'], 'This is for Finance and administrators.'),
  ('staff_do:dispute_open', 'app.dispute_open', array['finance'], 'This is for Finance and administrators.'),
  ('staff_do:dispute_update', 'app.dispute_update', array['finance'], 'This is for Finance and administrators.'),
  ('staff_read:my_tips', 'app.my_tips', null, null),
  ('staff_read:tips_report', 'app.tips_report', array['finance'], 'This is for Finance and administrators.'),
  ('staff_read:deduction_evidence', 'app.deduction_evidence_door', null, null),
  ('staff_read:lead_extras', 'app.lead_extras', array['sales'], 'This is for Sales and administrators.'),
  ('staff_do:lead_merge', 'app.lead_merge', array['sales'], 'This is for Sales and administrators.');

create function app.deduction_evidence_door(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$ select app.deduction_evidence((p ->> 'sale_id')::uuid) $$;

revoke all on function app.text_fall_back(uuid, text), app.texts_tidy(), app.push_lost_mine(jsonb), app.session_state(text, uuid), app.staff_inactivity_run(), app.staff_restore_request(uuid), app.staff_restore_request_state(uuid),
  app.staff_restore(jsonb), app.staff_access_list(jsonb), app.academy_nudge_run(), app.role_label(text), app.work_chats(jsonb), app.work_chat_confirm(jsonb), app.deduction_evidence(uuid),
  app.deduction_todo_sync(uuid), app.deduction_todo_trg(), app.dispute_open(jsonb), app.dispute_update(jsonb), app.disputes_list(jsonb), app.dispute_letter(app.dispute, app.sale, app.resale_item),
  app.dispute_pack(jsonb), app.disputes_tick(), app.tip_state(uuid), app.sale_tip(uuid, jsonb), app.sale_tip_state(text, uuid, uuid), app.my_tips(jsonb), app.tips_report(jsonb),
  app.lead_channel(text, jsonb, text), app.lead_terms(text, jsonb), app.lead_source_fill(), app.lead_repeat_mark(), app.lead_extras(jsonb), app.lead_merge(jsonb), app.deduction_evidence_door(jsonb)
  from public, anon, authenticated;
grant execute on function app.session_state(text, uuid), app.staff_inactivity_run(), app.staff_restore_request(uuid), app.staff_restore_request_state(uuid), app.academy_nudge_run(), app.disputes_tick(), app.sale_tip_state(text, uuid, uuid) to service_role;

update app.schema_marker set version = 54, applied_at = now();
