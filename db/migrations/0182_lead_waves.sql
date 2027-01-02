-- 0182_lead_waves: a new lead goes to Sales in turns, and one message to everybody who waits (platform REQ-150).
-- See docs/changes/2027-01-02-0182_lead_waves.md.
--   1. Turns: the Sales person whose turn it is, then everybody in Sales, then an Admin. Nobody takes or answers the lead of a colleague.
--   2. Everybody who waits: staff read who and what first, take people out, then send once. Who waits stays on the list until a real answer.
-- locks-ok: new nullable columns and columns with a constant default on app.lead.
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

insert into app.setting (key, value, label, grp, is_public) values
  ('lead_turn_minutes', '5', 'Minutes a new lead is offered to the Sales person whose turn it is, before everybody in Sales can take it (0: everybody at once)', 'leads', false),
  ('lead_working_minutes', '30', 'Minutes after their last step on the site or in the app that a Sales person still counts as working. Their call hours count too', 'leads', false),
  ('waits_write_max', '50', 'Write to everybody who waits: most people in one go', 'leads', false),
  ('waits_write_days', '30', 'Write to everybody who waits: nobody who wrote longer ago than this many days', 'leads', false),
  ('waits_write_subject', '"Your message to BuyBack Program"', 'Write to everybody who waits: subject', 'leads', false),
  ('waits_write_text', '"You wrote to us about {about}, and we have not answered yet. We are sorry for the wait. A person on our team reads what you sent and answers you. Do you want to add something? Reply to this email."',
    'Write to everybody who waits: the text after the greeting. {about} becomes what they wrote about', 'leads', false);
update app.setting set label = 'Minutes before an unclaimed lead raises an alert. With turns on they count from the moment everybody in Sales can take it, and the alert goes to the Admins' where key = 'lead_unassigned_minutes';
insert into app.notification_type (code, audience, category, label, notice_title, notice_body, notice_link) values
  ('lead_still_waiting', 'seller', 'transactional', 'To a person who waits for an answer, sent by staff', 'We have your message', 'We are sorry for the wait. A person on our team answers you.', '/account');
update app.notification_type set choice = 'reminders' where code = 'lead_still_waiting';

-- ------------------------------------------------------------------ 1. turns
-- wave 0: no turns (one person in Sales, nobody working, or switched off). 1: offered to one person. 2: open to everybody in Sales
alter table app.lead
  add column wave smallint not null default 0 check (wave between 0 and 2),
  add column offered_to uuid references app.staff (id) on delete set null,
  add column offered_at timestamptz,
  add column offered_until timestamptz,
  add column wave_at timestamptz;
create index lead_offered on app.lead (offered_to, offered_at desc) where offered_to is not null;
create index lead_wave_open on app.lead (offered_until) where wave = 1 and owner_id is null;

create function app.lead_sales() returns setof app.staff language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select s.* from app.staff s where s.active and s.suspended_at is null and s.role = 'sales' and not s.owner and not app.staff_is_agent(s.id) $$;
-- at work: not off today, and seen on the site or the app a short while ago, or inside their own call hours
create function app.lead_working(p_staff uuid, p_now timestamptz default now()) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select not exists (select 1 from app.staff_mode m where m.staff_id = p_staff and m.day = l.at::date and m.mode = 'off')
     and not exists (select 1 from app.call_off o where (o.staff_id = p_staff or o.staff_id is null) and l.at::date between o.from_day and o.to_day)
     and (exists (select 1 from app.staff s where s.id = p_staff and s.last_seen_at > p_now - make_interval(mins => app.setting_num('lead_working_minutes', 30)::integer))
       or exists (select 1 from app.call_hours h where h.staff_id = p_staff and h.weekday = extract(isodow from l.at) and extract(hour from l.at) * 60 + extract(minute from l.at) between h.from_min and h.to_min - 1))
    from (select p_now at time zone 'America/Toronto' as at) l $$;
-- whose turn: of the people at work, the one whose last turn is longest ago
create function app.lead_next_turn(p_now timestamptz default now()) returns uuid language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select s.id from app.lead_sales() s where app.lead_working(s.id, p_now)
   order by (select max(l.offered_at) from app.lead l where l.offered_to = s.id) nulls first, s.created_at, s.id limit 1 $$;
create function app.lead_clock(p_at timestamptz) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$ select to_char(p_at at time zone 'America/Toronto', 'FMHH12:MI am') $$;
-- one alert (and with it the phone notification) and one email to one person, about this lead and nothing else
create function app.lead_tell_one(p_staff app.staff, p_code text, p_vars jsonb, p_title text, p_body text, p_url text, p_tier text, p_dedupe text) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  insert into app.alert (staff_id, code, tier, title, body, url, grp) values (p_staff.id, p_code, p_tier, left(p_title, 200), p_body, p_url, split_part(p_code, '_', 2));
  perform app.notify(p_code, p_staff.email, p_vars, p_dedupe || ':' || p_staff.id);
end $$;

-- a new lead with no owner: false when there is nobody to take turns with, and then everybody hears at once as before
create function app.lead_turn_start(p_code text, p_vars jsonb, p_title text, p_url text, p_tier text, p_dedupe text, p_now timestamptz default now()) returns boolean
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_mins integer := least(app.setting_num('lead_turn_minutes', 5)::integer, 240); v_lead uuid := nullif(p_vars ->> 'lead_id', '')::uuid; s app.staff; v_until timestamptz;
begin
  if v_mins <= 0 or v_lead is null or (select count(*) from app.lead_sales()) < 2 then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('lead_turn', 0));   -- two leads in the same second go to two people
  select * into s from app.staff where id = app.lead_next_turn(p_now);
  if s.id is null then return false; end if;
  v_until := p_now + make_interval(mins => v_mins);
  update app.lead set wave = 1, offered_to = s.id, offered_at = p_now, offered_until = v_until where id = v_lead and owner_id is null;
  if not found then return false; end if;
  perform app.lead_tell_one(s, p_code, p_vars, 'Your turn: ' || p_title, 'Yours to take until ' || app.lead_clock(v_until) || '. After that everybody in Sales can take it.', p_url, p_tier, p_dedupe);
  perform app.live_bump(array['alerts', 'leads']);
  return true;
end $$;
select pg_temp.patch_fn('app.lead_new_tell(uuid,text,text[],jsonb,text,text,text,text)'::regprocedure, $o$if p_owner is null then perform$o$,
  $n$if p_owner is null and app.lead_turn_start(p_code, p_vars, p_title, p_url, p_tier, p_dedupe) then return; end if;
  if p_owner is null then perform$n$);

create function app.lead_waiting_vars(l app.lead, p_now timestamptz default now()) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('lead_id', l.id, 'lead_summary', initcap(replace(l.kind, '_', ' ')) || ' lead', 'device_name', coalesce(l.device ->> 'model_name', ''), 'quote_price', coalesce(app.money(l.value_cents), ''),
    'company_name', coalesce(l.company, ''), 'device_count', coalesce(l.device ->> 'device_count', ''), 'intent_level', l.intent_level, 'source', l.source, 'first_reply_minutes', app.setting_num('first_reply_minutes', 120)::text,
    'waiting_minutes', (extract(epoch from p_now - l.created_at) / 60)::integer::text) $$;
-- a turn that is over (or given back): everybody else in Sales hears of it. Somebody on a call with the person keeps it closed
create function app.lead_turns_over(p_now timestamptz default now()) returns integer language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare l app.lead; s app.staff; n integer := 0;
begin
  for l in select x.* from app.lead x where x.wave = 1 and x.owner_id is null and x.offered_until <= p_now and x.status = 'new' and x.first_reply_at is null and x.merged_into is null
            and (x.hold_until is null or x.hold_until < p_now) order by x.created_at for update skip locked loop
    update app.lead set wave = 2, wave_at = p_now where id = l.id;
    for s in select * from app.lead_sales() x where x.id is distinct from l.offered_to loop
      perform app.lead_tell_one(s, 'staff_sell_request_waiting', app.lead_waiting_vars(l, p_now), 'Everybody in Sales can take a lead now', coalesce(nullif(l.device ->> 'model_name', ''), l.company), '/staff/leads/' || l.id, 'normal', 'lead-open:' || l.id);
    end loop;
    n := n + 1;
  end loop;
  if n > 0 then perform app.live_bump(array['alerts', 'leads']); end if;
  return n;
end $$;
select pg_temp.patch_fn('app.leads_tick()'::regprocedure, $o$  n_alert := app.leads_waiting_again();$o$, $n$  perform app.lead_turns_over();
  n_alert := app.leads_waiting_again();$n$);
select pg_temp.patch_fn('app.leads_tick()'::regprocedure, $o$      and created_at < now() - make_interval$o$, $n$      and wave <> 1 and coalesce(wave_at, created_at) < now() - make_interval$n$);
-- the third step is for the Admins: Sales heard of it already
select pg_temp.patch_fn('app.leads_tick()'::regprocedure, $o$notify_staff('staff_sell_request_waiting', array['sales'],$o$, $n$notify_staff('staff_sell_request_waiting', case when l.wave = 2 then '{}'::text[] else array['sales'] end,$n$);

-- Whose lead is it: refused when a colleague has it, is on a call with the person, or has the turn. An Admin and an agent pass, as before.
-- The caller holds the row lock, so of two people who press in the same moment the second one is refused
create function app.lead_taken_check(l app.lead) returns void language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
begin
  if app.role_now() is distinct from 'sales' or l.owner_id = app.staff_now() or app.staff_is_agent(app.staff_now()) then return; end if;
  if l.owner_id is not null then raise exception '% has this lead.', coalesce((select name from app.staff where id = l.owner_id), 'A colleague') using errcode = 'P0001'; end if;
  if l.hold_until > now() and l.hold_by is distinct from app.staff_now() then raise exception 'This lead is held for a colleague who is on a call with the seller.' using errcode = 'P0001'; end if;
  if l.wave = 1 and l.offered_until > now() and l.offered_to is distinct from app.staff_now() and l.status = 'new' then
    raise exception 'This lead is offered to % until %. After that everybody in Sales can take it.', coalesce((select name from app.staff where id = l.offered_to), 'a colleague'), app.lead_clock(l.offered_until) using errcode = 'P0001';
  end if;
end $$;
select pg_temp.patch_fn('app.lead_claim(jsonb)'::regprocedure, $o$  update app.lead set owner_id = app.staff_now()$o$, $n$  perform app.lead_taken_check(l);
  update app.lead set owner_id = app.staff_now()$n$);
-- a logged call, email or text takes the lead, so it asks the same question. The lock makes the second of two answers wait and then stop
select pg_temp.patch_fn('app.lead_note_add(jsonb)'::regprocedure, $o$where id = (p ->> 'id')::uuid;$o$, $n$where id = (p ->> 'id')::uuid for update;$n$);
select pg_temp.patch_fn('app.lead_note_add(jsonb)'::regprocedure, $o$  if l.id is null or not app.lead_visible$o$, $n$  if l.id is not null and v_kind <> 'note' then perform app.lead_taken_check(l); end if;
  if l.id is null or not app.lead_visible$n$);
select pg_temp.patch_fn('app._lead_email_to(uuid,text)'::regprocedure, $o$  -- calls first,$o$, $n$  perform app.lead_taken_check(l);
  -- calls first,$n$);
select pg_temp.patch_fn('app._lead_to_answer(uuid,text,integer,text)'::regprocedure, $o$  if l.status not in ('new',$o$, $n$  perform app.lead_taken_check(l);
  if l.status not in ('new',$n$);
select pg_temp.patch_fn('app.offer_create(jsonb)'::regprocedure, $o$  perform app.lead_offer_again(l);$o$, $n$  perform app.lead_taken_check(l);
  perform app.lead_offer_again(l);$n$);
select pg_temp.patch_fn('app.bulk_deal_create(jsonb)'::regprocedure, $o$  perform app.lead_offer_again(l);$o$, $n$  perform app.lead_taken_check(l);
  perform app.lead_offer_again(l);$n$);
select pg_temp.patch_fn('app.lead_hold(jsonb)'::regprocedure, $o$begin
$o$, $n$declare l app.lead;
begin
  select * into l from app.lead where id = (p ->> 'id')::uuid for update;
  if l.id is not null and app.lead_visible(l.owner_id, l.status) then perform app.lead_taken_check(l); end if;
$n$);
-- the inbox answers and takes the leads of a conversation: one that waits for its first answer, or that a colleague took this minute, asks it too
create function app._inbox_taken(p_staff uuid, p_conv text) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare l app.lead;
begin
  for l in select x.* from app.lead x where x.id::text in (select substr(a.conv, 6) from app._inbox_thread(p_conv) a where a.conv like 'lead:%') order by x.id for update loop
    if l.status = 'new' and l.first_reply_at is null or l.claimed_at > now() - interval '1 minute' and not app._inbox_sees(p_staff, null, l.id::text) then perform app.lead_taken_check(l); end if;
  end loop;
end $$;
select pg_temp.patch_fn('app.inbox_do(uuid,jsonb)'::regprocedure, $o$  insert into app.inbox_state (conv) select unnest(v_convs) on conflict do nothing;
  case v_do$o$, $n$  if v_do in ('reply', 'take') then perform app._inbox_taken(p_staff, v_convs[1]); end if;
  insert into app.inbox_state (conv) select unnest(v_convs) on conflict do nothing;
  case v_do$n$);
select pg_temp.patch_fn('app.lead_email_send(uuid,jsonb)'::regprocedure, $o$  -- Send tapped twice is one email$o$, $n$  if v_id like 'inbox:%' then perform app._inbox_taken(p_staff, substr(v_id, 7)); end if;
  -- Send tapped twice is one email$n$);
-- given back during the turn: the turn is over, and the others hear of it in the next minute
-- a booked call answers the lead, so the same question is asked
select pg_temp.patch_fn('app.call_book(jsonb)'::regprocedure, $o$  v_who := coalesce(l.owner_id, app.staff_now());$o$, $n$  perform app.lead_taken_check(l);
  v_who := coalesce(l.owner_id, app.staff_now());$n$);
select pg_temp.patch_fn('app.lead_release(jsonb)'::regprocedure, $o$hold_by = null, updated_at$o$, $n$hold_by = null, offered_until = least(offered_until, now()), updated_at$n$);
select pg_temp.patch_fn('app.lead_row(app.lead)'::regprocedure, $o$    'outcome_reason', l.outcome_reason,$o$, $n$    'offered_until', case when l.wave = 1 and l.owner_id is null and l.status = 'new' and l.offered_until > now() then l.offered_until end,
    'offered_name', case when l.wave = 1 and l.owner_id is null and l.status = 'new' and l.offered_until > now() then (select name from app.staff s where s.id = l.offered_to) end, 'offered_mine', l.offered_to = app.staff_now(),
    'outcome_reason', l.outcome_reason,$n$);

-- ------------------------------------------------------------------ 2. everybody who waits
create function app._phone_end(p text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$ select nullif(right(regexp_replace(coalesce(p, ''), '\D', '', 'g'), 10), '') $$;
create function app._waits_about(l app.lead) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when l.kind = 'bulk' then 'the devices of ' || coalesce(nullif(btrim(l.company), ''), 'your company') when nullif(l.device ->> 'model_name', '') is null then 'your question'
    when l.kind = 'sell' then 'selling your ' || (l.device ->> 'model_name') when l.kind = 'buy' then 'the ' || (l.device ->> 'model_name') || ' in our shop' else 'your ' || (l.device ->> 'model_name') end $$;
create function app._waits_key(p_lead uuid, p_since timestamptz) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$ select 'lead-still-waiting:' || p_lead || ':' || floor(extract(epoch from p_since))::bigint $$;
-- One row a person: whoever wrote and has no answer, of the leads this staff member may see. `why` says why we do not write to them
create function app._waits_rows(p_now timestamptz default now()) returns table (lead_id uuid, leads uuid[], email text, name text, kind text, since timestamptz, about text, why text)
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  with day as (select date_trunc('day', p_now at time zone 'America/Toronto') at time zone 'America/Toronto' as from_at, (date_trunc('day', p_now at time zone 'America/Toronto') + interval '1 day') at time zone 'America/Toronto' as to_at),
  waits as materialized (
    select l.id, lower(btrim(l.email)) as email, app._phone_end(l.phone) as phone, l.created_at, case when l.status = 'new' and l.first_reply_at is null then l.created_at else m.at end as since
      from app.lead l left join app._lead_mail_waits() m on m.lead_id = l.id
     where l.status in ('new', 'contacted', 'qualified', 'quoted') and (l.status = 'new' and l.first_reply_at is null or m.at is not null) and l.merged_into is null and l.source is distinct from 'unfinished_form'
       and l.kind not in ('game', 'unfinished', 'call', 'callback', 'partner') and app.lead_visible(l.owner_id, l.status)),
  one as materialized (select distinct on (coalesce(nullif(w.email, ''), w.phone, w.id::text)) w.*, array_agg(w.id) over (partition by coalesce(nullif(w.email, ''), w.phone, w.id::text)) as ids
            from waits w where w.since > p_now - make_interval(days => app.setting_num('waits_write_days', 30)::integer) order by coalesce(nullif(w.email, ''), w.phone, w.id::text), w.created_at desc, w.id),
  due as materialized (select lower(l.email) as email from app._agent_follow_ups(p_now) f join app.lead l on l.id = f.lead_id, day where f.due_at < day.to_at),
  theirs as materialized (select o.id as one, x.* from one o join app.lead x on lower(btrim(x.email)) = o.email or x.phone is not null and app._phone_end(x.phone) = o.phone)
  select o.id, o.ids, nullif(o.email, ''), l.name, l.kind, o.since, app._waits_about(l), case
    when nullif(o.email, '') is null then 'No email address. Call them.'
    when app._agent_opted_out(o.email, l.phone) then 'They asked for no email.'
    when not app.email_may_send(o.email, 'transactional') then 'Email to them does not arrive. Call them.'
    when app.person_only(o.email) or exists (select 1 from app.agent_person_only x join theirs t on t.one = o.id and t.id::text = x.conv) then 'Only a person writes to them.'
    when exists (select 1 from app.inbound_email m join theirs t on t.one = o.id and t.id = m.lead_id where m.to_address ~* 'privacy@') then 'A privacy question: an Admin answers it.'
    when exists (select 1 from one b where b.phone = o.phone and (b.created_at, b.id) > (o.created_at, o.id)) then 'The same phone number as a newer request on this list. One message goes to them.'
    when app.call_waits(o.email, l.phone) then 'A call is booked.'
    when p.who is not null then p.who || ' works on it.'
    when app._agent_follow_last(o.email, l.created_at) = 'infinity' then 'They have an open sale.'
    when exists (select 1 from app.agent_item i join theirs t on t.one = o.id and position(t.id::text in i.source_ref) > 0 where i.status in ('queued', 'running')) then 'An agent is on it.'
    when exists (select 1 from app.todo d join theirs t on t.one = o.id and right(d.source, 36) = t.id::text where d.done_at is null and d.source like 'agent\_handback:%') then 'An agent handed it to a person.'
    when exists (select 1 from due where due.email = o.email) then 'An agent writes to them today.'
    when exists (select 1 from app.notification_outbox b, day where lower(btrim(b.to_address)) = o.email and b.status not in ('suppressed', 'failed') and coalesce(b.sent_at, b.created_at) >= day.from_at)
      or exists (select 1 from app.lead_note n join theirs t on t.one = o.id and t.id = n.lead_id, day where n.kind in ('call', 'email', 'text') and n.at >= day.from_at)
      or exists (select 1 from app.text_outbox b, day where app._phone_end(b.to_phone) = o.phone and b.status <> 'failed' and b.created_at >= day.from_at)
      or exists (select 1 from app.phone_thread h join app.phone_message m on m.thread_id = h.id, day where app._phone_end(h.phone) = o.phone and m.direction = 'out' and m.at >= day.from_at)
      or exists (select 1 from app.chat c join app.chat_message m on m.chat_id = c.id, day where lower(btrim(c.email)) = o.email and m.sender <> 'visitor' and m.at >= day.from_at) then 'We wrote to them today.'
    when o.since > p_now - make_interval(mins => app.setting_num('first_reply_minutes', 120)::integer) then 'They wrote a short while ago. There is time to answer.'
    when exists (select 1 from app.notification_outbox b where b.dedupe_key = app._waits_key(o.id, o.since)) then 'They have this message already.' end
    from one o join app.lead l on l.id = o.id
    left join lateral (select coalesce(s.name, 'A colleague') as who from (
        select case when t.hold_until > p_now then t.hold_by when t.owner_id is not null then t.owner_id when t.wave = 1 and t.status = 'new' and t.offered_until > p_now then t.offered_to end as staff from theirs t
          where t.one = o.id and t.status in ('new', 'contacted', 'qualified', 'quoted') and t.merged_into is null
        union all select c.owner_id from app.chat c where lower(btrim(c.email)) = o.email and c.status <> 'closed') w join app.staff s on s.id = w.staff where not app.staff_is_agent(s.id) limit 1) p on true $$;
create function app._waits_text(p_about text) returns text language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select app.fill(app.setting_text('waits_write_text', ''), jsonb_build_object('about', p_about)) $$;
-- what was read and what goes out are the same words
create function app._waits_version() returns text language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select md5(app.setting_text('waits_write_subject', '') || '|' || app.setting_text('waits_write_text', '')) $$;
create function app._waits_max() returns integer language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select least(greatest(app.setting_num('waits_write_max', 50)::integer, 1), 200) $$;

create function app.waits_write_look(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  with w as materialized (select * from app._waits_rows())
  select jsonb_build_object('subject', app.setting_text('waits_write_subject', ''), 'version', app._waits_version(), 'night', app.not_at_night() > now(), 'max', app._waits_max(), 'days', app.setting_num('waits_write_days', 30)::integer, 'count', (select count(*) from w where why is null),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', x.lead_id, 'name', x.name, 'email', case when app.role_now() = 'admin' then x.email else regexp_replace(x.email, '^(.).*(@.*)$', '\1•••\2') end, 'kind', x.kind, 'since', x.since,
        'text', 'Hello ' || app.first_name(x.name) || E',\n\n' || app._waits_text(x.about)) order by x.since), '[]'::jsonb) from (select * from w where why is null order by since limit app._waits_max()) x),
    'out', (select coalesce(jsonb_agg(jsonb_build_object('id', x.lead_id, 'name', x.name, 'kind', x.kind, 'since', x.since, 'why', x.why) order by x.since desc), '[]'::jsonb) from (select * from w where why is not null order by since desc limit 100) x)) $$;

create function app.waits_write(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r record; v_ids uuid[]; v_sent integer := 0; v_subject text := app.setting_text('waits_write_subject', ''); v_text text; v_lead uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('waits_write', 0));   -- Send pressed twice, or by two people, is one message
  if jsonb_typeof(p -> 'ids') is distinct from 'array' or exists (select 1 from jsonb_array_elements_text(p -> 'ids') x where x !~ '^[0-9a-f-]{36}$') then raise exception 'Choose who to write to.' using errcode = 'P0001'; end if;
  select array_agg(x::uuid) into v_ids from jsonb_array_elements_text(p -> 'ids') x;
  if coalesce(cardinality(v_ids), 0) = 0 then raise exception 'Nobody has a tick. Choose who to write to.' using errcode = 'P0001'; end if;
  if cardinality(v_ids) > app._waits_max() then raise exception 'Write to % people at most in one go.', app._waits_max() using errcode = 'P0001'; end if;
  if p ->> 'version' is distinct from app._waits_version() then raise exception 'The words changed since you opened this page. Read them again, then send.' using errcode = 'P0001'; end if;
  if app.not_at_night() > now() then raise exception 'It is night. Write to them from % in the morning.', app.lead_clock(app.not_at_night()) using errcode = 'P0001'; end if;
  perform 1 from app.lead where id = any (v_ids) order by id for update;   -- nobody takes one of them while we write
  for r in select * from app._waits_rows() w where w.lead_id = any (v_ids) and w.why is null order by w.since loop
    v_text := app._waits_text(r.about);
    continue when app.notify('lead_still_waiting', r.email, jsonb_build_object('lead_id', r.lead_id, 'subject', v_subject, 'first_name', app.first_name(r.name), 'words', v_text), app._waits_key(r.lead_id, r.since)) is null;
    -- a note, not an answer: the lead still waits, the timers run on and an agent may still answer it
    foreach v_lead in array r.leads loop
      insert into app.lead_note (lead_id, body, kind, author) values (v_lead, left('Emailed with everybody who waits: ' || v_subject || E'\n\n' || v_text, 2000), 'note', app.staff_now());
    end loop;
    v_sent := v_sent + 1;
  end loop;
  if v_sent > 0 then
    perform app.emit('lead.waits_written', 'lead', null, jsonb_build_object('sent', v_sent), 'Wrote to ' || v_sent || case when v_sent = 1 then ' person' else ' people' end || ' who waited for an answer', '/staff/inbox');
    perform app.live_bump(array['leads']);
  end if;
  return jsonb_build_object('ok', true, 'sent', v_sent, 'left', cardinality(v_ids) - v_sent);
end $$;
insert into app.door_route (route, fn, roles, refusal) values
  ('staff_read:waits_write_look', 'app.waits_write_look', array['sales'], 'This is for Sales and administrators.'),
  ('staff_do:waits_write', 'app.waits_write', array['sales'], 'This is for Sales and administrators.');

do $$ declare f record; begin
  for f in select oid::regprocedure as sig from pg_proc where pronamespace = 'app'::regnamespace and proname in ('lead_sales', 'lead_working', 'lead_next_turn', 'lead_clock', 'lead_tell_one', 'lead_turn_start', 'lead_waiting_vars', 'lead_turns_over', 'lead_taken_check',
    '_phone_end', '_waits_about', '_waits_rows', '_waits_key', '_waits_text', '_waits_version', '_waits_max', 'waits_write_look', 'waits_write', '_inbox_taken') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;
update app.schema_marker set version = 182, applied_at = now();
