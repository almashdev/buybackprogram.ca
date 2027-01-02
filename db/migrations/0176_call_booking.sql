-- 0176: book a call with Sales (platform REQ-150). See docs/changes/2027-01-02-0176_call_booking.md.
-- From the meetings of the reference platform (hours per person, a private link, one person in one call at a time). Here the call is a normal
-- phone call over the shared line: we call the lead. New here: days off, emails that stop when the call starts, a call follows its lead.
-- Nothing is sent and no old row changes. Until a Sales person sets hours, no time is open and the site shows no link to the page.
create extension if not exists btree_gist;
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, grp, is_public) values
  ('call_booking_on', 'true', 'Let a lead book a call with Sales on the site', 'calls', false),
  ('call_minutes', '20', 'Length of a booked call, minutes (10 to 120)', 'calls', false),
  ('call_notice_hours', '2', 'Hours of notice before the first time a lead can book', 'calls', false),
  ('call_days_ahead', '14', 'Days ahead a lead can book a call (1 to 60)', 'calls', false);
insert into app.notification_type (code, audience, category, label, notice_title, notice_body, notice_link) values
  ('call_booked', 'seller', 'transactional', 'Your call is booked', 'Your call is booked', 'We call you on {call_when}.', '/call/{call_token}'),
  ('call_moved', 'seller', 'transactional', 'Your call has a new time', 'Your call has a new time', 'We call you on {call_when}.', '/call/{call_token}'),
  ('call_cancelled', 'seller', 'transactional', 'Your call is cancelled', 'Your call is cancelled', 'The call of {call_when} is off. You can pick another time.', '/call/{call_token}'),
  ('call_soon', 'seller', 'transactional', 'Your call is coming up', 'Your call is coming up', 'We call you on {call_when}.', '/call/{call_token}'),
  ('call_link', 'seller', 'transactional', 'Pick a time for a call', 'Pick a time for a call', 'Choose when we call you. It takes a minute.', '/call/{call_token}'),
  ('staff_call_booked', 'staff', 'staff', 'Staff: a call was booked with you', null, null, null),
  ('staff_call_changed', 'staff', 'staff', 'Staff: a booked call changed', null, null, null);
insert into app.todo_rule (src, role, admin_only) values
  ('call_result', 'sales', null),
  ('call_nobody', 'admin', 'Only an Admin gives the lead of a person who left to a colleague.');

-- 1. the weekly hours of a person, in minutes of the Toronto day, and days off (no person: a day off for everybody)
create table app.call_hours (
  id uuid primary key default gen_random_uuid(), staff_id uuid not null references app.staff(id) on delete cascade,
  weekday integer not null check (weekday between 1 and 7), from_min integer not null check (from_min between 0 and 1439), to_min integer not null check (to_min between 1 and 1440),
  created_at timestamptz not null default now(), check (to_min > from_min),
  constraint call_hours_no_overlap exclude using gist (staff_id with =, weekday with =, int4range(from_min, to_min) with &&));
create table app.call_off (
  id uuid primary key default gen_random_uuid(), staff_id uuid references app.staff(id) on delete cascade, from_day date not null, to_day date not null,
  reason text check (length(reason) <= 120), created_at timestamptz not null default now(), check (to_day >= from_day and to_day - from_day <= 366));
create index call_off_staff on app.call_off (staff_id);
create table app.call_booking (
  id uuid primary key default gen_random_uuid(), lead_id uuid not null references app.lead(id) on delete cascade, staff_id uuid not null references app.staff(id) on delete cascade,
  starts_at timestamptz not null, ends_at timestamptz not null check (ends_at > starts_at), status text not null default 'booked' check (status in ('booked', 'cancelled', 'done', 'no_answer')),
  booked_by text not null check (booked_by in ('lead', 'staff')), note text check (length(note) <= 500), seq integer not null default 0,
  timed_at timestamptz not null default now(), day_told_at timestamptz, hour_told_at timestamptz, staff_told_at timestamptz,
  closed_at timestamptz, closed_by text check (closed_by in ('lead', 'staff')), reason text check (length(reason) <= 300), created_at timestamptz not null default now(),
  -- one person is in one call at a time, whoever writes first and from wherever
  constraint call_booking_one_at_a_time exclude using gist (staff_id with =, tstzrange(starts_at, ends_at) with &&) where (status = 'booked'));
create index call_booking_lead on app.call_booking (lead_id);
create index call_booking_staff on app.call_booking (staff_id, starts_at);
create index call_booking_open on app.call_booking (starts_at) where status = 'booked';
alter table app.call_hours enable row level security;
alter table app.call_off enable row level security;
alter table app.call_booking enable row level security;

-- 2. small words and rules
create function app.call_when(p timestamptz) returns text language sql stable set search_path = app, pg_temp as $$
  select to_char(p at time zone 'America/Toronto', 'FMDay, FMMonth FMDD "at" FMHH12:MI am') $$;
create function app.call_clock(p_min integer) returns text language sql immutable set search_path = app, pg_temp as $$
  select to_char(make_interval(mins => p_min % 1440) + date '2000-01-01', 'FMHH12:MI am') $$;
create function app.call_len() returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select least(greatest(app.setting_num('call_minutes', 20)::integer, 10), 120) $$;
-- a time a person typed is Toronto time. An hour that the clocks jump over does not exist.
create function app.call_time(p text) returns timestamptz language plpgsql stable set search_path = app, pg_temp as $$
declare t timestamptz;
begin
  if nullif(btrim(p), '') is null then raise exception 'Pick a time for the call.' using errcode = 'P0001'; end if;
  if p ~ '^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?$' then
    t := p::timestamp at time zone 'America/Toronto';
    if t at time zone 'America/Toronto' <> p::timestamp then raise exception 'That time does not exist: the clocks change that night. Pick another one.' using errcode = 'P0001'; end if;
    return t;
  end if;
  return p::timestamptz;
exception when invalid_datetime_format or datetime_field_overflow then raise exception 'Pick a time for the call.' using errcode = 'P0001';
end $$;
create function app.call_person(p_staff uuid) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.staff s where s.id = p_staff and s.active and s.suspended_at is null and (s.role in ('sales', 'admin') or s.owner) and not app.staff_is_agent(s.id)) $$;
-- who a lead can pick: the person who holds the lead, or everybody with hours while nobody holds it
create function app.call_people(p_owner uuid) returns uuid[] language sql stable security definer set search_path = app, pg_temp as $$
  select case when p_owner is not null and app.call_person(p_owner) then array[p_owner]
    else (select coalesce(array_agg(distinct h.staff_id), '{}') from app.call_hours h where app.call_person(h.staff_id)) end $$;
-- Free times. The hours are wall clock: a call at 10:00 is at 10:00 on both sides of a clock change, and an hour that does not exist is left out.
create function app.call_free(p_people uuid[], p_except uuid default null, p_now timestamptz default now(), p_notice integer default null)
returns table (starts_at timestamptz, staff_id uuid) language sql stable security definer set search_path = app, pg_temp as $$
  with r as (select app.call_len() as len, least(greatest(app.setting_num('call_days_ahead', 14)::integer, 1), 60) as ahead, (p_now at time zone 'America/Toronto')::date as today,
      p_now + make_interval(hours => least(coalesce(p_notice, app.setting_num('call_notice_hours', 2)::integer), 720)) as earliest),
  t as (select h.staff_id, d::date as day, d::date + make_interval(mins => m) as wall, r.len, r.earliest from r
      cross join lateral generate_series(r.today::timestamp, r.today + r.ahead, interval '1 day') d
      join app.call_hours h on h.staff_id = any (p_people) and h.weekday = extract(isodow from d)
      cross join lateral generate_series(h.from_min, h.to_min - r.len, r.len) m)
  select t.wall at time zone 'America/Toronto', t.staff_id from t
   where (t.wall at time zone 'America/Toronto') at time zone 'America/Toronto' = t.wall and t.wall at time zone 'America/Toronto' >= t.earliest
     and not exists (select 1 from app.call_off o where (o.staff_id is null or o.staff_id = t.staff_id) and t.day between o.from_day and o.to_day)
     and not exists (select 1 from app.call_booking b where b.staff_id = t.staff_id and b.status = 'booked' and b.id is distinct from p_except
       and tstzrange(b.starts_at, b.ends_at) && tstzrange(t.wall at time zone 'America/Toronto', t.wall at time zone 'America/Toronto' + make_interval(mins => t.len))) $$;
create function app.call_slots(p_people uuid[], p_except uuid default null, p_now timestamptz default now(), p_notice integer default null) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(s order by s), '[]'::jsonb) from (select distinct starts_at as s from app.call_free(p_people, p_except, p_now, p_notice)) x $$;
-- the call of a lead that is still to come (or under way)
create function app.call_next(p_lead uuid) returns app.call_booking language sql stable security definer set search_path = app, pg_temp as $$
  select * from app.call_booking where lead_id = p_lead and status = 'booked' and ends_at > now() order by starts_at limit 1 $$;
-- a person who has a call coming is not written to by a follow-up rule
create function app.call_waits(p_email text, p_phone text default null) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.call_booking b join app.lead l on l.id = b.lead_id where b.status = 'booked' and b.ends_at > now()
    and (lower(l.email) = lower(btrim(p_email)) or (length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) >= 10 and right(regexp_replace(coalesce(l.phone, ''), '\D', '', 'g'), 10) = right(regexp_replace(p_phone, '\D', '', 'g'), 10)))) $$;

-- 3. what an email about a call says, and who hears of it
create function app.call_vars(b app.call_booking) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('first_name', app.first_name(l.name), 'lead_id', l.id, 'lead_name', coalesce(nullif(btrim(l.name), ''), 'A lead'), 'company_name', coalesce(l.company, ''), 'call_token', l.token, 'call_id', b.id,
    'call_when', app.call_when(b.starts_at), 'call_minutes', (extract(epoch from b.ends_at - b.starts_at) / 60)::integer::text, 'call_with', app.first_name(coalesce(nullif(s.greeting_name, ''), s.name)),
    'phone_end', coalesce(right(regexp_replace(l.phone, '\D', '', 'g'), 4), ''), 'call_note', coalesce(b.note, ''), 'reason', coalesce(b.reason, ''), 'call_seq', b.seq, 'call_starts', b.starts_at, 'call_ends', b.ends_at)
  from app.lead l, app.staff s where l.id = b.lead_id and s.id = b.staff_id $$;
create function app.call_mail(b app.call_booking, p_code text, p_tag text default '') returns void language sql security definer set search_path = app, pg_temp as $$
  select app.notify(p_code, l.email, app.call_vars(b), p_code || ':' || b.id || ':' || b.seq || p_tag) from app.lead l where l.id = b.lead_id and l.email is not null $$;
create function app.call_tell(b app.call_booking, p_code text, p_title text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v_to text;
begin
  perform app.live_bump(array['leads', 'alerts', 'todos']);
  if b.staff_id is not distinct from app.staff_now() then return; end if;   -- their own act
  select email into v_to from app.staff where id = b.staff_id and active and suspended_at is null;
  if v_to is null then return; end if;
  insert into app.alert (staff_id, code, tier, title, url, grp) values (b.staff_id, p_code, 'urgent', left(p_title, 200), '/staff/leads/' || b.lead_id, 'call');
  perform app.notify(p_code, v_to, app.call_vars(b) || jsonb_build_object('what', p_title), p_code || ':' || b.id || ':' || b.seq || ':' || b.staff_id || ':' || b.status);
end $$;
create function app.call_log(b app.call_booking, p_text text) returns void language sql security definer set search_path = app, pg_temp as $$
  insert into app.lead_note (lead_id, body, kind, author) values (b.lead_id, left(p_text, 2000), 'status', app.staff_now()) $$;

-- 4. book, move, cancel. Every way in ends here.
-- The caller holds the row of the lead. p_people comes in the order of choice: the next one is tried when somebody else took the time a moment ago.
create function app.call_put(p_lead uuid, p_people uuid[], p_at timestamptz, p_by text, p_note text) returns app.call_booking language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.call_booking; l app.lead; v_who uuid; v_say text;
begin
  select * into l from app.lead where id = p_lead;
  if nullif(btrim(l.phone), '') is null then raise exception 'A phone number is required: we call you on it.' using errcode = 'P0001'; end if;
  b := app.call_next(p_lead);
  if b.id is not null then raise exception 'There is already a call on %. Move that one.', app.call_when(b.starts_at) using errcode = 'P0001'; end if;
  foreach v_who in array p_people loop
    begin
      insert into app.call_booking (lead_id, staff_id, starts_at, ends_at, booked_by, note) values (p_lead, v_who, p_at, p_at + make_interval(mins => app.call_len()), p_by, left(nullif(btrim(p_note), ''), 500)) returning * into b;
      exit;
    exception when exclusion_violation then null;
    end;
  end loop;
  if b.id is null then raise exception 'That time was just taken. Pick another one.' using errcode = 'P0001'; end if;
  -- an earlier call nobody wrote a result for is over: this one takes its place
  update app.call_booking set status = 'no_answer', closed_at = now(), closed_by = 'staff' where lead_id = p_lead and status = 'booked' and id <> b.id;
  update app.todo t set done_at = now() from app.call_booking o where o.lead_id = p_lead and t.source = 'call_result:' || o.id and t.done_at is null;
  -- a booked call is the answer: the claim stays, no unanswered alert, no follow-up and no agent writes
  update app.lead set owner_id = b.staff_id, claimed_at = coalesce(claimed_at, now()), status = case when status in ('new', 'lost') then 'contacted' else status end, closed_at = case when status = 'lost' then null else closed_at end,
    outcome_reason = case when status = 'lost' then null else outcome_reason end, first_reply_at = coalesce(first_reply_at, now()), hold_until = null, hold_by = null, next_step = 'Call on ' || app.call_when(b.starts_at), updated_at = now() where id = p_lead;
  update app.lead set follow_up_at = null where id = p_lead and follow_up_at is not null;
  update app.todo set done_at = now() where done_at is null and source in ('lead_unanswered:' || p_lead, 'lead_again:' || p_lead);
  v_say := case p_by when 'lead' then 'They booked a call' else 'Booked a call' end || ' for ' || app.call_when(b.starts_at) || '.' || coalesce(' ' || b.note, '');
  perform app.call_log(b, v_say);
  perform app.call_mail(b, 'call_booked');
  perform app.call_tell(b, 'staff_call_booked', 'Call booked: ' || coalesce(nullif(btrim(l.name), ''), l.company, 'a lead') || ', ' || app.call_when(b.starts_at));
  return b;
end $$;
create function app.call_shift(b app.call_booking, p_at timestamptz, p_by text) returns app.call_booking language plpgsql security definer set search_path = app, pg_temp as $$
declare v_was text := app.call_when(b.starts_at);
begin
  if b.starts_at = p_at then return b; end if;
  begin
    update app.call_booking set starts_at = p_at, ends_at = p_at + (ends_at - starts_at), seq = seq + 1, timed_at = now(), day_told_at = null, hour_told_at = null, staff_told_at = null where id = b.id returning * into b;
  exception when exclusion_violation then raise exception 'That time was just taken. Pick another one.' using errcode = 'P0001';
  end;
  update app.lead set next_step = 'Call on ' || app.call_when(b.starts_at), updated_at = now() where id = b.lead_id;
  perform app.call_log(b, case p_by when 'lead' then 'They moved' else 'Moved' end || ' the call of ' || v_was || ' to ' || app.call_when(b.starts_at) || '.');
  perform app.call_mail(b, 'call_moved');
  perform app.call_tell(b, 'staff_call_changed', 'Call moved: ' || (select coalesce(nullif(btrim(name), ''), company, 'a lead') from app.lead where id = b.lead_id) || ', now ' || app.call_when(b.starts_at));
  return b;
end $$;
create function app.call_end(b app.call_booking, p_by text, p_reason text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v_who text := (select coalesce(nullif(btrim(name), ''), company, 'a lead') from app.lead where id = b.lead_id);
begin
  update app.call_booking set status = 'cancelled', seq = seq + 1, closed_at = now(), closed_by = p_by, reason = left(nullif(btrim(p_reason), ''), 300) where id = b.id returning * into b;
  update app.lead set next_step = 'The call is off. Get in touch', updated_at = now() where id = b.lead_id;
  perform app.call_log(b, case p_by when 'lead' then 'They cancelled' else 'Cancelled' end || ' the call of ' || app.call_when(b.starts_at) || '.' || coalesce(' ' || b.reason, ''));
  perform app.call_mail(b, 'call_cancelled');
  perform app.call_tell(b, 'staff_call_changed', 'Call cancelled: ' || v_who || ', ' || app.call_when(b.starts_at));
  -- nobody is forgotten: the lead comes back as a To do
  if p_by = 'lead' and exists (select 1 from app.lead where id = b.lead_id and status in ('new', 'contacted', 'qualified', 'quoted')) then perform app.lead_todo(b.lead_id, left('They cancelled their call. Get in touch: ' || v_who, 160)); end if;
end $$;

-- 5. the site: the public page, and the private link of a lead (the key of its request page)
create function app.call_lead(p_token text) returns app.lead language plpgsql stable security definer set search_path = app, pg_temp as $$
declare l app.lead;
begin
  select * into l from app.lead where token = p_token and length(p_token) >= 32;
  while l.merged_into is not null loop select * into l from app.lead where id = l.merged_into; end loop;
  if l.status = 'spam' then l := null; end if;
  return l;
end $$;
create function app.call_page(p_token text default null) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare l app.lead; b app.call_booking; o app.call_booking; v_on boolean := app.setting_bool('call_booking_on', true);
begin
  if p_token is null then return jsonb_build_object('minutes', app.call_len(), 'slots', case when v_on then app.call_slots(app.call_people(null)) else '[]'::jsonb end); end if;
  l := app.call_lead(p_token);
  if l.id is null then return null; end if;
  b := app.call_next(l.id);
  if b.id is null then select * into o from app.call_booking where lead_id = l.id order by starts_at desc limit 1; end if;
  return jsonb_build_object('minutes', case when b.id is null then app.call_len() else extract(epoch from b.ends_at - b.starts_at)::integer / 60 end, 'first_name', app.first_name(l.name), 'company', l.company,
    'phone_end', right(regexp_replace(l.phone, '\D', '', 'g'), 4), 'has_email', l.email is not null,
    'call', case when b.id is not null then jsonb_build_object('starts_at', b.starts_at, 'when', app.call_when(b.starts_at), 'with', app.call_vars(b) ->> 'call_with', 'started', b.starts_at <= now()) end,
    'last', case when o.id is not null then jsonb_build_object('when', app.call_when(o.starts_at), 'cancelled', o.status = 'cancelled') end,
    'slots', case when v_on or b.id is not null then app.call_slots(case when b.id is not null then array[b.staff_id] else app.call_people(l.owner_id) end, b.id) else '[]'::jsonb end);
end $$;
create function app.call_act(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead; b app.call_booking; v_at timestamptz; v_people uuid[]; v_phone text := nullif(btrim(p ->> 'phone'), ''); v_email text := nullif(lower(btrim(p ->> 'email')), '');
begin
  l := app.call_lead(p ->> 'token');
  if l.id is null then raise exception 'That link does not work any more. Call us or send us a message.' using errcode = 'P0001'; end if;
  select * into l from app.lead where id = l.id for update;
  b := app.call_next(l.id);
  if p ->> 'do' in ('move', 'cancel') then
    if b.id is null then raise exception 'There is no call to change. You can pick a new time.' using errcode = 'P0001'; end if;
    if b.starts_at <= now() then raise exception 'This call has already started.' using errcode = 'P0001'; end if;
    if p ->> 'do' = 'cancel' then perform app.call_end(b, 'lead', p ->> 'reason'); return jsonb_build_object('ok', true, 'when', app.call_when(b.starts_at)); end if;
    v_at := app.call_time(p ->> 'at');
    if v_at <> b.starts_at and not exists (select 1 from app.call_free(array[b.staff_id], b.id) f where f.starts_at = v_at) then raise exception 'That time was just taken. Pick another one.' using errcode = 'P0001'; end if;
    b := app.call_shift(b, v_at, 'lead');
  elsif p ->> 'do' = 'book' then
    if not app.setting_bool('call_booking_on', true) then raise exception 'Calls cannot be booked online right now. Send us a message and we call you.' using errcode = 'P0001'; end if;
    v_at := app.call_time(p ->> 'at');
    select array_agg(f.staff_id order by (select count(*) from app.call_booking x where x.staff_id = f.staff_id and x.status = 'booked' and x.ends_at > now()), f.staff_id) into v_people from app.call_free(app.call_people(l.owner_id)) f where f.starts_at = v_at;
    if v_people is null then raise exception 'That time was just taken. Pick another one.' using errcode = 'P0001'; end if;
    -- what the lead did not give before. What is on file stays: a link never replaces it
    if (l.phone is null and v_phone is not null) or (l.email is null and v_email is not null) then update app.lead set phone = coalesce(phone, left(v_phone, 40)), email = coalesce(email, left(v_email, 254)) where id = l.id; end if;
    b := app.call_put(l.id, v_people, v_at, 'lead', p ->> 'note');
  else raise exception 'That action is not known.' using errcode = 'P0001';
  end if;
  return jsonb_build_object('ok', true, 'when', app.call_when(b.starts_at));
end $$;
-- a new person on the public page: the form is a lead, and the lead has its call at once, or nothing is kept
create function app.call_book_new(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb; v_email text := lower(btrim(p ->> 'email')); v_phone text := btrim(p ->> 'phone');
begin
  if not app.setting_bool('call_booking_on', true) then raise exception 'Calls cannot be booked online right now. Send us a message and we call you.' using errcode = 'P0001'; end if;
  if nullif(btrim(p ->> 'name'), '') is null then raise exception 'Your name is required.' using errcode = 'P0001'; end if;
  if nullif(v_phone, '') is null then raise exception 'A phone number is required: we call you on it.' using errcode = 'P0001'; end if;
  if nullif(v_email, '') is null then raise exception 'An email address is required: the invite goes there.' using errcode = 'P0001'; end if;
  -- two forms of one person at the same moment: one call
  perform pg_advisory_xact_lock(hashtextextended('app.call_book_new:' || v_email, 0)), pg_advisory_xact_lock(hashtextextended('app.call_book_new:' || right(regexp_replace(v_phone, '\D', '', 'g'), 10), 0));
  if app.call_waits(v_email, v_phone) then raise exception 'You already have a call booked. Move it with the link in your email.' using errcode = 'P0001'; end if;
  v := app.lead_capture((p - 'at' - 'items' - 'quote_id' - 'dedupe_key') || jsonb_build_object('kind', case when nullif(btrim(p ->> 'company'), '') is null then 'contact' else 'bulk' end, 'form', 'book_call', 'message', p ->> 'note', 'call', true));
  perform app.call_act(jsonb_build_object('do', 'book', 'token', v ->> 'token', 'at', p ->> 'at', 'note', p ->> 'note'));
  return jsonb_build_object('ok', true, 'token', v ->> 'token');
end $$;
-- the booking writes the email and tells its person: no "we have your enquiry" beside it, no alert that a lead waits
select pg_temp.patch_fn('app.lead_capture(jsonb)'::regprocedure, $o$v_email, v_vars, 'lead-received:' || v_id);$o$, $n$case when not p ? 'call' then v_email end, v_vars, 'lead-received:' || v_id);$n$);
select pg_temp.patch_fn('app.lead_capture(jsonb)'::regprocedure, $o$'lead-new:' || v_id);$o$, $n$'lead-new:' || v_id) where not p ? 'call';$n$);

-- 6. staff. Sales: their own hours and the leads they may open. Admin: everybody.
create function app.call_whose(p jsonb) returns uuid language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v uuid := coalesce(nullif(p ->> 'staff_id', '')::uuid, app.staff_now());
begin
  if v <> app.staff_now() and app.role_now() <> 'admin' then raise exception 'You set your own hours. An Admin sets those of a colleague.' using errcode = 'P0001'; end if;
  if not app.call_person(v) then raise exception 'Calls are for an active Sales or Admin member.' using errcode = 'P0001'; end if;
  return v;
end $$;
create function app.call_minute(p text) returns integer language plpgsql immutable set search_path = app, pg_temp as $$
begin
  if p !~ '^([01]?\d|2[0-3]):[0-5]\d$' and p <> '24:00' or p is null then raise exception 'Enter the time like 09:00 or 17:30.' using errcode = 'P0001'; end if;
  return split_part(p, ':', 1)::integer * 60 + split_part(p, ':', 2)::integer;
end $$;
create function app.call_hours_add(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_who uuid := app.call_whose(p); v_from integer := app.call_minute(btrim(p ->> 'from')); v_to integer := app.call_minute(btrim(p ->> 'to')); v_days integer[];
begin
  v_days := case when p ->> 'days' = 'work' then array[1, 2, 3, 4, 5] when p ->> 'days' ~ '^[1-7]$' then array[(p ->> 'days')::integer] end;
  if v_days is null then raise exception 'Pick a day.' using errcode = 'P0001'; end if;
  if v_to <= v_from then raise exception 'The end must be after the start.' using errcode = 'P0001'; end if;
  if v_to - v_from < app.call_len() then raise exception 'These hours are shorter than one call of % minutes.', app.call_len() using errcode = 'P0001'; end if;
  begin
    insert into app.call_hours (staff_id, weekday, from_min, to_min) select v_who, d, v_from, v_to from unnest(v_days) d;
  exception when exclusion_violation then raise exception 'These hours overlap hours that are already set. Remove those first.' using errcode = 'P0001';
  end;
  perform app.live_bump(array['leads']);
  return jsonb_build_object('ok', true);
end $$;
create function app.call_hours_remove(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  delete from app.call_hours where id = (p ->> 'id')::uuid and (staff_id = app.staff_now() or app.role_now() = 'admin');
  if not found then raise exception 'Those hours were not found.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['leads']);
  return jsonb_build_object('ok', true);
end $$;
create function app.call_off_add(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_all boolean := p ->> 'staff_id' = 'all'; v_who uuid; v_from date := nullif(p ->> 'from_day', '')::date; v_to date := coalesce(nullif(p ->> 'to_day', '')::date, nullif(p ->> 'from_day', '')::date); n integer;
begin
  if v_all and app.role_now() <> 'admin' then raise exception 'Only an Admin sets a day off for everybody.' using errcode = 'P0001'; end if;
  if not coalesce(v_all, false) then v_who := app.call_whose(p); end if;
  if v_from is null then raise exception 'Pick the first day off.' using errcode = 'P0001'; end if;
  if v_to < v_from then raise exception 'The last day must be the first day or later.' using errcode = 'P0001'; end if;
  if v_to < app.today_toronto() then raise exception 'Those days are over.' using errcode = 'P0001'; end if;
  if v_to - v_from > 366 then raise exception 'Choose a year at most.' using errcode = 'P0001'; end if;
  insert into app.call_off (staff_id, from_day, to_day, reason) values (v_who, v_from, v_to, left(nullif(btrim(p ->> 'reason'), ''), 120));
  -- a call that is booked stays booked: a person decides, and is told
  select count(*) into n from app.call_booking b where b.status = 'booked' and b.ends_at > now() and (v_who is null or b.staff_id = v_who) and (b.starts_at at time zone 'America/Toronto')::date between v_from and v_to;
  perform app.live_bump(array['leads']);
  return jsonb_build_object('ok', true, 'message', case n when 0 then 'No call is booked on these days.' when 1 then 'One call is booked on these days: move or cancel it below.' else n || ' calls are booked on these days: move or cancel them below.' end);
end $$;
create function app.call_off_remove(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  delete from app.call_off where id = (p ->> 'id')::uuid and (staff_id = app.staff_now() or app.role_now() = 'admin');
  if not found then raise exception 'That day off was not found.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['leads']);
  return jsonb_build_object('ok', true);
end $$;
create function app.call_row(b app.call_booking) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('id', b.id, 'lead_id', b.lead_id, 'name', coalesce(nullif(btrim(l.name), ''), 'No name'), 'company', l.company, 'staff_id', b.staff_id, 'staff', s.name, 'mine', b.staff_id = app.staff_now(), 'starts_at', b.starts_at, 'when', app.call_when(b.starts_at),
    'time', to_char(b.starts_at at time zone 'America/Toronto', 'FMHH12:MI am'), 'day', case (b.starts_at at time zone 'America/Toronto')::date - app.today_toronto() when 0 then 'Today' when 1 then 'Tomorrow' else to_char(b.starts_at at time zone 'America/Toronto', 'FMDay, FMMonth FMDD') end,
    'minutes', (extract(epoch from b.ends_at - b.starts_at) / 60)::integer, 'status', b.status, 'note', b.note, 'reason', b.reason, 'by', b.booked_by, 'started', b.starts_at <= now(), 'over', b.ends_at <= now())
  from app.lead l, app.staff s where l.id = b.lead_id and s.id = b.staff_id $$;
create function app.calls_list(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  with x as (select b.* from app.call_booking b where app.role_now() = 'admin' or b.staff_id = app.staff_now()),
  who as (select s.id, s.name from app.staff s where app.call_person(s.id) and (app.role_now() = 'admin' or s.id = app.staff_now()))
  select jsonb_build_object(
    'on', app.setting_bool('call_booking_on', true), 'minutes', app.call_len(), 'notice_hours', app.setting_num('call_notice_hours', 2), 'days_ahead', app.setting_num('call_days_ahead', 14), 'admin', app.role_now() = 'admin', 'me', app.staff_now(),
    'free', (select count(*) from app.call_free((select array_agg(id) from who))),
    'next', (select coalesce(jsonb_agg(app.call_row(b) order by b.starts_at), '[]'::jsonb) from (select * from x where status = 'booked' and ends_at > now() order by starts_at limit 200) b),
    'past', (select coalesce(jsonb_agg(app.call_row(b) order by (b.status = 'booked') desc, b.starts_at desc), '[]'::jsonb) from (select * from x where not (status = 'booked' and ends_at > now()) order by (status = 'booked') desc, starts_at desc limit 50) b),
    'hours', (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'staff', w.name, 'mine', h.staff_id = app.staff_now(), 'weekday', h.weekday, 'day', to_char(date '2024-01-01' + h.weekday - 1, 'FMDay'), 'hours', app.call_clock(h.from_min) || ' to ' || app.call_clock(h.to_min)) order by w.name, h.weekday, h.from_min), '[]'::jsonb) from app.call_hours h join who w on w.id = h.staff_id),
    'off', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'staff', coalesce(w.name, 'Everybody'), 'from_day', o.from_day, 'to_day', o.to_day, 'reason', o.reason, 'can', o.staff_id = app.staff_now() or app.role_now() = 'admin') order by o.from_day), '[]'::jsonb) from app.call_off o left join who w on w.id = o.staff_id where o.to_day >= app.today_toronto() and (o.staff_id is null or w.id is not null)),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name), '[]'::jsonb) from who)) $$;
-- the part of a lead's page: the call, and the free times of the person who would take it (staff book with no notice)
create function app.call_of(l app.lead) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('next', case when n.id is not null then app.call_row(n) end, 'open', (select app.call_row(b) from app.call_booking b where b.lead_id = l.id and b.status = 'booked' and b.ends_at <= now() order by b.starts_at desc limit 1),
    'slots', (select coalesce(jsonb_agg(jsonb_build_object('value', s, 'label', app.call_when(s::timestamptz))), '[]'::jsonb) from jsonb_array_elements_text(app.call_slots(array[coalesce(n.staff_id, l.owner_id, app.staff_now())], n.id, now(), 0)) s),
    'with', (select name from app.staff where id = coalesce(n.staff_id, l.owner_id, app.staff_now())), 'token', l.token)
  from (select (app.call_next(l.id)).*) n $$;
select pg_temp.patch_fn('app.lead_get(jsonb)'::regprocedure, $o$jsonb_build_object('list', app.lead_list(l.id),$o$, $n$jsonb_build_object('list', app.lead_list(l.id), 'calls', app.call_of(l),$n$);
create function app.call_seen(p_lead uuid) returns app.lead language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead;
begin
  select * into l from app.lead where id = p_lead for update;
  if l.id is null or l.merged_into is not null or not app.lead_visible(l.owner_id, l.status) then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  return l;
end $$;
-- A person on the phone agrees any time, also outside the hours: only a second call at that time is refused.
create function app.call_staff_time(p jsonb) returns timestamptz language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v timestamptz := app.call_time(coalesce(nullif(p ->> 'at', ''), p ->> 'slot'));
begin
  if v <= now() then raise exception 'That time is over. Pick a later one.' using errcode = 'P0001'; end if;
  if v > now() + interval '90 days' then raise exception 'Choose a time within 90 days.' using errcode = 'P0001'; end if;
  return v;
end $$;
create function app.call_book(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead := app.call_seen((p ->> 'id')::uuid); b app.call_booking; v_at timestamptz := app.call_staff_time(p); v_who uuid;
begin
  if l.status in ('won', 'lost', 'spam') then raise exception 'This lead is closed. Open it again first.' using errcode = 'P0001'; end if;
  if l.hold_until > now() and l.hold_by is distinct from app.staff_now() then raise exception 'This lead is held for a colleague who is on a call with the seller.' using errcode = 'P0001'; end if;
  v_who := coalesce(l.owner_id, app.staff_now());
  if not app.call_person(v_who) then raise exception 'Give this lead to an active Sales or Admin member first.' using errcode = 'P0001'; end if;
  b := app.call_put(l.id, array[v_who], v_at, 'staff', p ->> 'note');
  return jsonb_build_object('ok', true, 'message', 'Booked for ' || app.call_when(b.starts_at) || '.' || case when l.email is null then ' There is no email address, so no invite goes out.' else ' The invite is on its way.' end);
end $$;
create function app.call_mine(p jsonb) returns app.call_booking language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.call_booking;
begin
  select * into b from app.call_booking where id = (p ->> 'id')::uuid and (staff_id = app.staff_now() or app.role_now() = 'admin');
  if b.id is null then raise exception 'That call was not found.' using errcode = 'P0001'; end if;
  perform 1 from app.lead where id = b.lead_id for update;
  select * into b from app.call_booking where id = b.id;
  if b.status <> 'booked' then raise exception 'This call is already closed.' using errcode = 'P0001'; end if;
  return b;
end $$;
create function app.call_move(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.call_booking := app.call_mine(p); v_at timestamptz := app.call_staff_time(p);
begin
  b := app.call_shift(b, v_at, 'staff');
  update app.todo set done_at = now() where source = 'call_result:' || b.id and done_at is null;
  return jsonb_build_object('ok', true, 'message', 'Moved to ' || app.call_when(b.starts_at) || '.');
end $$;
create function app.call_cancel(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.call_booking := app.call_mine(p);
begin
  if b.ends_at <= now() then raise exception 'This call is over. Say what came of it.' using errcode = 'P0001'; end if;
  perform app.call_end(b, 'staff', p ->> 'reason');
  return jsonb_build_object('ok', true);
end $$;
-- What came of it. The result of a call on the lead's page settles the booked call as well.
create function app.call_settle(p_lead uuid, p_talked boolean) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid;
begin
  for v in update app.call_booking set status = case when p_talked then 'done' else 'no_answer' end, closed_at = now(), closed_by = 'staff' where lead_id = p_lead and status = 'booked' and starts_at <= now() + interval '15 minutes' returning id loop
    update app.todo set done_at = now() where source = 'call_result:' || v and done_at is null;
  end loop;
end $$;
create function app.call_outcome(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.call_booking := app.call_mine(p); v_talked boolean := p ->> 'result' = 'reached'; l app.lead;
begin
  if p ->> 'result' not in ('reached', 'no_answer') or p ->> 'result' is null then raise exception 'Say what came of the call.' using errcode = 'P0001'; end if;
  if b.starts_at > now() + interval '15 minutes' then raise exception 'This call is still to come.' using errcode = 'P0001'; end if;
  select * into l from app.lead where id = b.lead_id;
  if l.status in ('new', 'contacted', 'qualified', 'quoted') then
    perform app.lead_outcome(jsonb_build_object('id', l.id, 'result', p ->> 'result', 'note', p ->> 'note', 'again', case when not v_talked then '120' end));
  else
    perform app.call_settle(l.id, v_talked);
    perform app.call_log(b, case when v_talked then 'We talked.' else 'No answer.' end || coalesce(' ' || nullif(btrim(p ->> 'note'), ''), ''));
  end if;
  perform app.live_bump(array['leads', 'todos']);
  return jsonb_build_object('ok', true);
end $$;
select pg_temp.patch_fn('app.lead_outcome(jsonb)'::regprocedure, $o$  perform app.lead_note_add($o$, $n$  perform app.call_settle(l.id, p ->> 'result' not in ('no_answer', 'left_message'));
  perform app.lead_note_add($n$);
select pg_temp.patch_fn('app.lead_note_add(jsonb)'::regprocedure, $o$  if v_kind in ('call', 'email', 'text') then$o$, $n$  if v_kind = 'call' then perform app.call_settle(l.id, true); end if;
  if v_kind in ('call', 'email', 'text') then$n$);
-- a logged contact does not hide a call that is still to come
select pg_temp.patch_fn('app.lead_note_add(jsonb)'::regprocedure, $o$next_step = 'Send the offer',$o$, $n$next_step = coalesce('Call on ' || app.call_when((app.call_next(l.id)).starts_at), 'Send the offer'),$n$);
create function app.call_link_send(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead := app.call_seen((p ->> 'id')::uuid); b app.call_booking := app.call_next(l.id); v_who uuid := coalesce(l.owner_id, app.staff_now());
begin
  if l.status in ('won', 'lost', 'spam') then raise exception 'This lead is closed. Open it again first.' using errcode = 'P0001'; end if;
  if b.id is not null then raise exception 'There is already a call on %. Move that one.', app.call_when(b.starts_at) using errcode = 'P0001'; end if;
  if l.email is null then raise exception 'This lead has no email address. Book the call for them by phone.' using errcode = 'P0001'; end if;
  if not app.email_may_send(l.email, 'transactional') then raise exception 'Email to this address does not arrive. Call this lead.' using errcode = 'P0001'; end if;
  if not app.setting_bool('call_booking_on', true) then raise exception 'Booking a call is switched off in Settings.' using errcode = 'P0001'; end if;
  if not exists (select 1 from app.call_free(array[v_who])) then raise exception 'There is no free time to pick. Set the call hours on the Calls page first.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.notification_outbox where code = 'call_link' and vars ->> 'lead_id' = l.id::text and created_at > now() - interval '10 minutes') then raise exception 'The link went out a few minutes ago. Give it ten minutes to arrive.' using errcode = 'P0001'; end if;
  perform app.lead_note_add(jsonb_build_object('id', l.id, 'kind', 'email', 'body', 'Sent the link to pick a time for a call.'));
  update app.lead set next_step = 'They pick a time for a call', follow_up_at = now() + interval '2 days' where id = l.id;
  perform app.notify('call_link', l.email, jsonb_build_object('first_name', app.first_name(l.name), 'lead_id', l.id, 'call_token', l.token, 'call_minutes', app.call_len()::text, 'call_with', app.first_name((select coalesce(nullif(greeting_name, ''), name) from app.staff where id = v_who))), 'call-link:' || l.id || ':' || extract(epoch from now())::bigint);
  return jsonb_build_object('ok', true);
end $$;
insert into app.door_route (route, fn, roles, refusal) select r, f, array['sales'], 'This is for Sales and administrators.' from (values ('staff_read:calls_list', 'app.calls_list'), ('staff_do:call_hours_add', 'app.call_hours_add'), ('staff_do:call_hours_remove', 'app.call_hours_remove'),
  ('staff_do:call_off_add', 'app.call_off_add'), ('staff_do:call_off_remove', 'app.call_off_remove'), ('staff_do:call_book', 'app.call_book'), ('staff_do:call_move', 'app.call_move'), ('staff_do:call_cancel', 'app.call_cancel'), ('staff_do:call_outcome', 'app.call_outcome'), ('staff_do:call_link_send', 'app.call_link_send')) x(r, f);
select pg_temp.patch_fn('app.today(jsonb)'::regprocedure, $o$    'ids_pending', (select$o$, $n$    'calls', case when app.role_now() in ('admin', 'sales') then (select coalesce(jsonb_agg(app.call_row(b) order by b.starts_at), '[]'::jsonb) from (select * from app.call_booking where status = 'booked' and (app.role_now() = 'admin' or staff_id = app.staff_now())
      and starts_at < (app.today_toronto() + 2)::timestamp at time zone 'America/Toronto' and starts_at > now() - interval '7 days' order by starts_at limit 50) b) else '[]'::jsonb end,
    'ids_pending', (select$n$);

-- 7. the call goes where the lead goes
create function app.call_follow_lead() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.call_booking := app.call_next(new.id);
begin
  if b.id is null or b.staff_id is not distinct from new.owner_id then return new; end if;
  if new.owner_id is null then
    if app.staff_now() is null then return new; end if;
    raise exception 'A call is booked with this lead. Cancel the call, or give the lead to a colleague.' using errcode = 'P0001';
  end if;
  begin update app.call_booking set staff_id = new.owner_id where id = b.id returning * into b;
  exception when exclusion_violation then raise exception '% already has a call at that time. Move the call of this lead first.', (select name from app.staff where id = new.owner_id) using errcode = 'P0001';
  end;
  perform app.call_tell(b, 'staff_call_booked', 'A call is yours now: ' || coalesce(nullif(btrim(new.name), ''), new.company, 'a lead') || ', ' || app.call_when(b.starts_at));
  return new;
end $$;
create trigger lead_call_follows after update of owner_id on app.lead for each row when (old.owner_id is distinct from new.owner_id) execute function app.call_follow_lead();
-- a lead that is closed as lost takes its call off the calendar, and the person hears it. Spam hears nothing.
create function app.call_lead_closed() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.call_booking := app.call_next(new.id);
begin
  if b.id is null or b.starts_at <= now() then return new; end if;
  if new.status = 'spam' then update app.call_booking set status = 'cancelled', closed_at = now(), closed_by = 'staff' where id = b.id; else perform app.call_end(b, 'staff', null); end if;
  return new;
end $$;
create trigger lead_call_closed after update of status on app.lead for each row when (new.status in ('lost', 'spam') and old.status is distinct from new.status) execute function app.call_lead_closed();
create function app.call_merge(k app.lead, d app.lead) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.call_booking := app.call_next(d.id);
begin
  if b.id is not null and (app.call_next(k.id)).id is not null then raise exception 'Both leads have a call booked. Cancel one of them first.' using errcode = 'P0001'; end if;
  update app.call_booking set lead_id = k.id where lead_id = d.id;
  if b.id is null then return; end if;
  if k.owner_id is null then update app.lead set owner_id = b.staff_id, claimed_at = coalesce(claimed_at, now()) where id = k.id;
  elsif k.owner_id <> b.staff_id then
    begin update app.call_booking set staff_id = k.owner_id where id = b.id returning * into b;
    exception when exclusion_violation then raise exception 'The person of the lead you keep already has a call at that time. Move the call first.' using errcode = 'P0001';
    end;
    perform app.call_tell(b, 'staff_call_booked', 'A call is yours now: ' || app.call_when(b.starts_at));
  end if;
  update app.lead set next_step = 'Call on ' || app.call_when(b.starts_at), first_reply_at = coalesce(first_reply_at, now()), status = case when status = 'new' then 'contacted' else status end where id = k.id;
end $$;
select pg_temp.patch_fn('app.lead_merge(jsonb)'::regprocedure, $o$  update app.lead_note set lead_id = k.id where lead_id = d.id;$o$, $n$  perform app.call_merge(k, d);
  update app.lead_note set lead_id = k.id where lead_id = d.id;$n$);

-- 8. the minute: a word before the call, never after it; a result for every call; nobody left alone when a person leaves
create function app.calls_tick() returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.call_booking; n_mail integer := 0; n_staff integer := 0; n_todo integer := 0; n_new integer := 0; v uuid; v_who text;
begin
  for b in select * from app.call_booking where status = 'booked' and starts_at > now() and starts_at <= now() + interval '24 hours' for update skip locked loop
    if not app.call_person(b.staff_id) then continue; end if;
    -- the day before, when it was booked well before that; and about an hour before
    if b.day_told_at is null and b.starts_at > now() + interval '3 hours' and b.timed_at < b.starts_at - interval '26 hours' then
      update app.call_booking set day_told_at = now() where id = b.id; perform app.call_mail(b, 'call_soon', ':day'); n_mail := n_mail + 1;
    elsif b.hour_told_at is null and b.starts_at <= now() + interval '1 hour' and b.timed_at < b.starts_at - interval '2 hours' then
      update app.call_booking set hour_told_at = now() where id = b.id; perform app.call_mail(b, 'call_soon', ':hour'); n_mail := n_mail + 1;
    end if;
    if b.staff_told_at is null and b.starts_at <= now() + interval '10 minutes' then
      update app.call_booking set staff_told_at = now() where id = b.id;
      insert into app.alert (staff_id, code, tier, title, url, grp) select b.staff_id, 'staff_call_soon', 'urgent', left('Call ' || coalesce(nullif(btrim(l.name), ''), l.company, 'your lead') || ' at ' || to_char(b.starts_at at time zone 'America/Toronto', 'FMHH12:MI am'), 200), '/staff/leads/' || l.id, 'call' from app.lead l where l.id = b.lead_id;
      n_staff := n_staff + 1;
    end if;
  end loop;
  for b in select * from app.call_booking c where status = 'booked' and ends_at < now() - interval '30 minutes' and ends_at > now() - interval '7 days' and app.call_person(staff_id) and not exists (select 1 from app.todo t where t.source = 'call_result:' || c.id) loop
    select coalesce(nullif(btrim(name), ''), company, 'a lead') into v_who from app.lead where id = b.lead_id;
    insert into app.todo (title, due, priority, source, url, assignee) values (left('Say what came of the call with ' || v_who, 160), app.today_toronto(), 2, 'call_result:' || b.id, '/staff/leads/' || b.lead_id, b.staff_id);
    n_todo := n_todo + 1;
  end loop;
  -- the person left or is suspended: somebody who is free at that time takes the lead and its call, otherwise an Admin does
  for b in select * from app.call_booking where status = 'booked' and starts_at > now() and not app.call_person(staff_id) for update skip locked loop
    select f.staff_id into v from app.call_free(app.call_people(null), b.id, now(), 0) f where f.starts_at = b.starts_at order by (select count(*) from app.call_booking x where x.staff_id = f.staff_id and x.status = 'booked' and x.ends_at > now()), f.staff_id limit 1;
    if v is not null then
      update app.lead set owner_id = v, claimed_at = now(), updated_at = now() where id = b.lead_id;
      if found then perform app.call_log(b, 'The lead and its call went to ' || (select name from app.staff where id = v) || ': the person who had them left.'); n_new := n_new + 1; end if;
    elsif not exists (select 1 from app.todo where source = 'call_nobody:' || b.id) then
      insert into app.todo (title, due, priority, source, url) values (left('A booked call has nobody: give the lead to a colleague. ' || app.call_when(b.starts_at), 160), app.today_toronto(), 1, 'call_nobody:' || b.id, '/staff/leads/' || b.lead_id);
      n_todo := n_todo + 1;
    end if;
  end loop;
  update app.todo t set done_at = now() from app.call_booking c where t.done_at is null and t.source = 'call_nobody:' || c.id and (c.status <> 'booked' or c.ends_at <= now() or app.call_person(c.staff_id));
  delete from app.call_off where to_day < app.today_toronto() - 30;
  if n_staff + n_todo + n_new > 0 then perform app.live_bump(array['alerts', 'todos', 'leads']); end if;
  return jsonb_build_object('mail', n_mail, 'staff', n_staff, 'todos', n_todo, 'given', n_new);
end $$;
-- an email about a call goes only while it is true and before the call
select pg_temp.patch_fn('app.outbox_drop_late()'::regprocedure, $o$     or exists (select 1 from app.sale s where$o$, $n$     or exists (select 1 from app.call_booking c where c.id = case when o.code like '%call\_%' and o.vars ->> 'call_id' ~ '^[0-9a-f-]{36}$' then (o.vars ->> 'call_id')::uuid end
         and (c.starts_at <= now() or c.seq::text is distinct from o.vars ->> 'call_seq'))
     or exists (select 1 from app.sale s where$n$);
-- the facts of the calendar invite travel with the email
select pg_temp.patch_fn('app.outbox_due(integer)'::regprocedure, $o$'replyTo', reply_to,$o$, $n$'replyTo', reply_to, 'invite', case when code in ('call_booked', 'call_moved', 'call_cancelled') then jsonb_build_object('cancel', code = 'call_cancelled', 'id', vars -> 'call_id', 'seq', vars -> 'call_seq', 'starts', vars -> 'call_starts', 'ends', vars -> 'call_ends', 'with', vars -> 'call_with', 'token', vars -> 'call_token') end,$n$);

-- 9. no rule writes to a person who has a call coming
select pg_temp.patch_fn('app.leads_tick()'::regprocedure, $o$        and not exists (select 1 from app.lead ld where ld.quote_id = qt.id)$o$, $n$        and not app.call_waits(qt.contact_email) and not exists (select 1 from app.lead ld where ld.quote_id = qt.id)$n$);
select pg_temp.patch_fn('app.lead_follow(timestamptz)'::regprocedure, $o$if app.lead_quiet(c.email, c.phone) or$o$, $n$if app.lead_quiet(c.email, c.phone) or app.call_waits(c.email, c.phone) or$n$);
select pg_temp.patch_fn('app._agent_follow_ok(app.lead)'::regprocedure, $o$and l.merged_into is null$o$, $n$and l.merged_into is null and not app.call_waits(l.email, l.phone)$n$);
select pg_temp.patch_fn('app.growth_tick()'::regprocedure, $o$      continue when q.to_email is null or not app.may_market_email(q.to_email);$o$, $n$      continue when q.to_email is null or not app.may_market_email(q.to_email) or app.call_waits(q.to_email);$n$);

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and (p.proname like 'call\_%' and p.proname <> 'call_scripts' or p.proname in ('calls_list', 'calls_tick')) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
grant execute on function app.call_page(text), app.call_act(jsonb), app.call_book_new(jsonb), app.calls_tick() to service_role;

update app.schema_marker set version = 176, applied_at = now();
