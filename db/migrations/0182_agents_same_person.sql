-- 0182: what the team asks an agent to send goes out, no agent writes in the evening, and a lead that left only a phone number is followed up
-- (platform REQ-150, REQ-145). See docs/changes/2027-01-02-0182_agents_same_person.md. No switch is turned on: the agents stay as they are.
-- locks-ok: a new table, a few settings, and functions.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ------------------------------------------------------------------ 1. what the team asks an agent to send
-- the item in hand was asked by a person of the team
create function app._agent_asked_by_team() returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((app._agent_now()).source = 'staff', false) $$;
-- and that person may work this lead themselves: an Admin any, a colleague the ones in the pool and their own
create function app._agent_asked_for(p_owner uuid) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.agent_item i join app.staff s on s.id = i.asked_by and s.active and s.suspended_at is null
    where i.id::text = current_setting('app.agent_item', true) and i.source = 'staff' and (s.role = 'admin' or p_owner is null or p_owner = s.id)) $$;
-- the agent opens the lead of the colleague who asks. The setting is looked at first, so a list of a person costs nothing more
select pg_temp.patch_fn('app.lead_visible(uuid,text)'::regprocedure, $o$or p_owner = app.staff_now() or$o$,
  $n$or p_owner = app.staff_now() or (nullif(current_setting('app.agent_item', true), '') is not null and app.staff_is_agent(app.staff_now()) and app._agent_asked_for(p_owner)) or$n$);
select pg_temp.patch_fn('app._agent_guard(uuid,text,jsonb)'::regprocedure, $o$if p_name <> 'lead_note_add' and l.owner_id is not null then$o$,
  $n$if p_name <> 'lead_note_add' and l.owner_id is not null and not (p_name = 'lead_email' and app._agent_asked_for(l.owner_id)) then$n$);
-- "a person calls first" and "four messages are the end" hold back what the agent starts by itself. STOP, an address that does not work, and
-- "only a person writes to this seller" still hold for everybody
select pg_temp.patch_fn('app._agent_call_first(app.lead)'::regprocedure, $o$select l.phone is not null and$o$, $n$select not app._agent_asked_by_team() and l.phone is not null and$n$);
select pg_temp.patch_fn('app._agent_own(uuid,text,jsonb)'::regprocedure, $o$if app._agent_follow_sent(l.id) >= 4 then$o$, $n$if not app._agent_asked_by_team() and app._agent_follow_sent(l.id) >= 4 then$n$);
-- the number of items an hour is for the agent's own work
select pg_temp.patch_fn('app.agent_op(text,text,jsonb)'::regprocedure, $o$if v_n >= r.max_per_hour then return$o$,
  $n$if v_n >= r.max_per_hour and not exists (select 1 from app.agent_item where role = r.role and status = 'queued' and source = 'staff') then return$n$);

-- ------------------------------------------------------------------ 2. no message that nobody asked for in the evening or at night
-- from 9 in the morning to 8 in the evening in Toronto: one place for the agents' follow-ups and for the steps below
create function app._agent_by_day(p_now timestamptz default now()) returns boolean language sql stable set search_path = pg_catalog, pg_temp as $$
  select extract(hour from p_now at time zone 'America/Toronto') between 9 and 19 $$;
-- an item that the clock made and that ends in a message to one person
create function app._agent_waits_for_day(e app.agent_item) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select e.source = 'routine' and (e.source_ref like '%@follow-%' or e.source_ref like 'sale:%') and not app._agent_by_day() $$;
select pg_temp.patch_fn('app._agent_follow_work(text,timestamptz)'::regprocedure, $o$extract(hour from p_now at time zone 'America/Toronto') between 9 and 19$o$, 'app._agent_by_day(p_now)');
select pg_temp.patch_fn('app._agent_follow_watch(timestamptz)'::regprocedure, $o$if extract(hour from p_now at time zone 'America/Toronto') not between 9 and 19 then$o$, $n$if not app._agent_by_day(p_now) then
    -- one that the evening stopped in the middle of its work sent nothing: the morning makes a new one
    update app.agent_item i set source_ref = i.source_ref || '@evening-' || to_char(p_now, 'YYYYMMDD')
     where i.source = 'routine' and i.status = 'done' and i.finished_at > p_now - interval '14 hours' and (i.source_ref like '%@follow-%' or i.source_ref like 'sale:%') and i.source_ref not like '%@evening-%'
       and exists (select 1 from app.agent_call c where c.item_id = i.id and c.state = 'refused' and c.answer like 'It is evening in Toronto.%')
       and not exists (select 1 from app.agent_call c where c.item_id = i.id and c.state = 'done' and c.sent);$n$);
select pg_temp.patch_fn('app._agent_call(app.agent_role,app.agent_item,text,jsonb,boolean)'::regprocedure, $o$        case when t.tool not like '%\_note' and e.source <> 'staff'$o$,
  $n$        case when t.tool not like '%\_note' and app._agent_waits_for_day(e) then 'It is evening in Toronto. Send nothing and finish with done: this comes back in the morning.' end,
        case when t.tool not like '%\_note' and e.source <> 'staff'$n$);
select pg_temp.patch_fn('app.agent_op(text,text,jsonb)'::regprocedure, $o$select * into e from app.agent_item where role = r.role and status = 'queued'$o$,
  $n$select * into e from app.agent_item where role = r.role and status = 'queued' and (v_n < r.max_per_hour or source = 'staff') and not app._agent_waits_for_day(agent_item)$n$);

-- ------------------------------------------------------------------ 3. a lead that left only a phone number: four steps, the first is the call of the first reply
insert into app.setting (key, value, label, grp, is_public) values
  ('lead_phone_steps', '4', 'Times that we try to reach a lead who left only a phone number, the first call included (1 stops after the first call, 4 at most)', 'leads', false),
  ('lead_phone_text', to_jsonb('You wrote to us on our website. Do you still need our help? Reply here and a person answers. Reply STOP to get no more texts.'::text), 'The text to a lead who left only a phone number and did not answer (empty: Sales call each time; never name the business)', 'leads', false);
insert into app.todo_rule (src, role, one_person, ask) values ('lead_step', 'sales', false, false);

create table app.lead_step (
  id         uuid primary key default gen_random_uuid(),
  lead_id    uuid not null references app.lead (id) on delete cascade,
  step       integer not null check (step between 2 and 4),
  ref        text not null unique check (length(ref) <= 120),   -- the lead and the contact that this step follows: a step is made once
  way        text not null check (way in ('text', 'call')),
  text_id    uuid references app.text_outbox (id) on delete set null,
  todo_id    uuid references app.todo (id) on delete set null,
  due_at     timestamptz not null,
  made_at    timestamptz not null default now(),
  settled_at timestamptz                                        -- a text: when we knew whether it went
);
create index lead_step_lead on app.lead_step (lead_id, made_at);
create index lead_step_text on app.lead_step (text_id);
create index lead_step_todo on app.lead_step (todo_id);
create index lead_step_open on app.lead_step (made_at) where way = 'text' and settled_at is null;
alter table app.lead_step enable row level security;
revoke all on app.lead_step from public, anon, authenticated;

-- when they last wrote or called, on any lead of this number
create function app._lead_phone_theirs(l app.lead) returns timestamptz language sql stable security definer set search_path = app, pg_temp as $$
  select greatest(l.created_at,
    (select max(m.at) from app.phone_thread t join app.phone_message m on m.thread_id = t.id and m.direction = 'in' where t.phone = coalesce(app.phone_plus(l.phone), l.phone)),
    (select max(c.started_at) from app.phone_thread t join app.phone_call c on c.thread_id = t.id and c.direction = 'in' where t.phone = coalesce(app.phone_plus(l.phone), l.phone)),
    (select max(m.at) from app.lead x join app.chat c on c.lead_id = x.id join app.chat_message m on m.chat_id = c.id and m.sender = 'visitor' where x.phone = l.phone)) $$;
-- each time we tried to reach them since then. A To do that somebody ticked off counts: they did it and did not log it
create function app._lead_phone_ours(l app.lead, p_since timestamptz) returns table (at timestamptz, talked boolean) language sql stable security definer set search_path = app, pg_temp as $$
  select n.at, n.kind = 'call' and n.body like 'We talked%' from app.lead x join app.lead_note n on n.lead_id = x.id where x.phone = l.phone and n.at > p_since and n.kind in ('call', 'email', 'text') and (n.author is not null or n.body like 'Texted: %')
  union all select m.at, false from app.phone_thread t join app.phone_message m on m.thread_id = t.id and m.direction = 'out' where t.phone = coalesce(app.phone_plus(l.phone), l.phone) and m.at > p_since
  union all select c.started_at, c.answered_at is not null from app.phone_thread t join app.phone_call c on c.thread_id = t.id and c.direction = 'out' where t.phone = coalesce(app.phone_plus(l.phone), l.phone) and c.started_at > p_since
  union all select d.done_at, false from app.lead x join app.lead_step s on s.lead_id = x.id join app.todo d on d.id = s.todo_id where x.phone = l.phone and d.done_at > p_since $$;
-- who went quiet, how often we tried and when the next step is due. The times between are the ones of the emails (0164)
create function app._lead_phone_due(p_now timestamptz default now()) returns table (lead_id uuid, sent integer, last_at timestamptz, due_at timestamptz) language sql stable security definer set search_path = app, pg_temp as $$
  with one as (   -- the newest lead of each number decides; one with an email address is followed up by email
    select distinct on (l.phone) l as row, l.id from app.lead l
     where l.phone is not null and l.created_at > p_now - interval '60 days' and l.kind not in ('game', 'unfinished', 'call', 'callback', 'partner') and l.source <> 'unfinished_form' and l.merged_into is null order by l.phone, l.created_at desc, l.id),
  open as (
    select o.row, o.id, app._lead_phone_theirs(o.row) as since from one o
     where (o.row).email is null and (o.row).status in ('new', 'contacted', 'qualified', 'quoted') and (o.row).last_contact_at is not null
       and (o.row).follow_up_at is null and not app.call_waits(null, (o.row).phone)   -- a person chose the day, or a call is booked
       and not exists (select 1 from app.todo t where t.source = 'lead_again:' || o.id and t.done_at is null)
       and not exists (select 1 from app.sale s where s.lead_id = o.id and s.status not in ('offered', 'expired'))),
  ours as (select o.id, w.at, w.talked, lag(w.at) over (partition by o.id order by w.at) as before from open o cross join lateral app._lead_phone_ours(o.row, o.since) w where o.since > p_now - interval '30 days' and w.at <= p_now),
  runs as (select x.id, count(*) filter (where x.before is null or x.at - x.before > interval '1 hour')::integer as sent, max(x.at) as last_at, bool_or(x.talked) as talked from ours x group by x.id)
  select r.id, r.sent, r.last_at, r.last_at + (array['20 hours', '44 hours', '92 hours'])[r.sent]::interval from runs r
   where not r.talked and r.sent < least(app.setting_num('lead_phone_steps', 4), 4) and r.last_at > p_now - interval '7 days'   -- who heard nothing for a week is left in peace
$$;
-- whether a text may go: the texts work, the number is in Canada or the United States, they agreed to texts or asked us something in the last six
-- months, they did not say STOP to any of us (and that list is fresh), nobody said that only a person writes to them, and they got no text today
create function app._lead_may_text(p_phone text) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(app.setting_bool('texts_enabled', true) and v.plus ~ '^\+1[0-9]{10}$' and app.text_allowed(v.plus) and app.text_allowed(p_phone)
      and length(v.words) between 10 and 400 and v.words !~* 'buyback' and app.text_stops_known() and not exists (select 1 from app.text_stop s where s.phone_key = app.text_stop_key(v.plus))
      and (select c.status = 'granted' and (c.basis = 'express' or c.at > now() - interval '6 months') from app.contact_consent c where c.phone in (v.plus, p_phone) and c.channel = 'text' order by c.at desc, c.id desc limit 1)
      and not exists (select 1 from app.seller y where y.phone in (v.plus, p_phone) and y.person_only and y.deleted_at is null)
      and not exists (select 1 from app.lead x join app.agent_person_only o on o.conv = x.id::text where x.phone = p_phone)
      and not exists (select 1 from app.text_line_state where paused_at is not null)
      and not exists (select 1 from app.text_outbox o where o.to_phone = v.plus and o.created_at > now() - interval '20 hours'), false)
    from (select app.phone_plus(p_phone) as plus, btrim(app.setting_text('lead_phone_text', '')) as words) v $$;
-- the To do to call: it opens this lead, is due on the day of the step, and is on the list of the person who has the lead
create function app._lead_step_call(p_step uuid, p_now timestamptz) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.lead_step; l app.lead; v uuid; v_text timestamptz; v_all integer := least(app.setting_num('lead_phone_steps', 4), 4)::integer;
begin
  select * into k from app.lead_step where id = p_step for update;
  select * into l from app.lead where id = k.lead_id for update;
  select max(o.sent_at) into v_text from app.lead_step s join app.text_outbox o on o.id = s.text_id and o.status = 'sent' where s.lead_id = l.id;
  insert into app.todo (title, detail, due, kind, role, url, source, priority, created_at, assignee)
  values (left(format('Call this lead again, step %s of %s: %s', k.step, v_all, coalesce(nullif(btrim(l.name), ''), 'no name given')), 160),
    'They left a phone number and no email, and did not answer.' || coalesce(' We texted them on ' || app.day_text(v_text) || ': look for their answer on the shared line first.', '') || ' Open the lead, call, then press what came of it.' || case when k.step >= v_all then ' This is the last step.' else '' end,
    (k.due_at at time zone 'America/Toronto')::date, 'lead', 'sales', '/staff/leads/' || l.id, 'lead_step:' || l.id, 2, p_now,
    (select s.id from app.staff s where s.id = l.owner_id and s.active and s.suspended_at is null and not app.staff_is_agent(s.id))) returning id into v;
  update app.lead_step set way = 'call', todo_id = v, settled_at = coalesce(settled_at, p_now) where id = k.id;
  update app.lead set next_step = format('Call them again, step %s of %s', k.step, v_all) where id = l.id;
end $$;
create function app.lead_phone_follow(p_now timestamptz default now()) returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare r record; l app.lead; n integer := 0; v_id uuid; v_text uuid; v_sign text := coalesce(nullif(app.setting_text('notify_text_signer', ''), ''), 'Sales team');
begin
  -- a text that went is on the lead as a contact; one that did not go is a call for a person
  for r in select s.id, s.lead_id, o.status, o.sent_at, o.body from app.lead_step s left join app.text_outbox o on o.id = s.text_id where s.way = 'text' and s.settled_at is null and o.status is distinct from 'queued' for update of s skip locked loop
    if r.status = 'sent' then
      insert into app.lead_note (lead_id, body, kind, at) values (r.lead_id, 'Texted: ' || r.body, 'text', r.sent_at);
      update app.lead set last_contact_at = greatest(last_contact_at, r.sent_at), next_step = 'Wait for their answer to our text' where id = r.lead_id;
      update app.lead_step set settled_at = p_now where id = r.id;
    elsif exists (select 1 from app._lead_phone_due(p_now) d where d.lead_id = r.lead_id) then perform app._lead_step_call(r.id, p_now); n := n + 1;
    else update app.lead_step set settled_at = p_now where id = r.id;
    end if;
  end loop;
  -- closed, or they wrote since: nobody has to call, and that is no contact of ours (a contact closes it at once, in app.lead_todo)
  for r in select t.id from app.todo t join app.lead x on t.source = 'lead_step:' || x.id where t.done_at is null
     and (x.status not in ('new', 'contacted', 'qualified', 'quoted') or x.merged_into is not null or app._lead_phone_theirs(x) > t.created_at
       or exists (select 1 from app.lead y where y.phone = x.phone and y.id <> x.id and y.created_at > t.created_at)) loop
    update app.lead_step set todo_id = null where todo_id = r.id;
    update app.todo set done_at = p_now where id = r.id;
  end loop;
  if app._agent_by_day(p_now) then
    for r in select d.* from app._lead_phone_due(p_now) d where d.due_at <= p_now and not exists (select 1 from app.lead_step s where s.ref = d.lead_id || '@' || extract(epoch from d.last_at)::bigint)
              and not exists (select 1 from app.todo t where t.source = 'lead_step:' || d.lead_id and t.done_at is null)
              and not exists (select 1 from app.lead_step s where s.lead_id = d.lead_id and s.way = 'text' and s.settled_at is null) order by d.due_at, d.lead_id limit 100 loop
      select * into l from app.lead where id = r.lead_id for update;
      v_text := null;
      -- never two texts in a row: their answer lands on the shared line in the hub, which this site does not read, so a person looks there first
      if app._lead_may_text(l.phone) and coalesce((select s.way <> 'text' from app.lead_step s where s.lead_id = l.id and s.made_at > app._lead_phone_theirs(l) order by s.made_at desc limit 1), true) and app.rate_check('lead_phone_text', 100, '1 day') then
        insert into app.text_outbox (to_phone, body, staff_name) values (app.phone_plus(l.phone), btrim(app.setting_text('lead_phone_text', '')) || ' - ' || v_sign, v_sign) returning id into v_text;
      end if;
      insert into app.lead_step (lead_id, step, ref, way, text_id, due_at, made_at) values (l.id, r.sent + 1, l.id || '@' || extract(epoch from r.last_at)::bigint, case when v_text is null then 'call' else 'text' end, v_text, r.due_at, p_now) returning id into v_id;
      if v_text is null then perform app._lead_step_call(v_id, p_now); end if;
      n := n + 1;
    end loop;
  end if;
  -- a day late: it goes to the top and says so, the first call too
  update app.todo t set priority = 1, title = left('Late: ' || t.title, 200) where t.done_at is null and t.title not like 'Late: %' and coalesce(t.snoozed_until <= p_now, true) and t.created_at < p_now - interval '1 day'
     and (t.source like 'lead\_step:%' or t.source like 'lead\_unanswered:%' and exists (select 1 from app.lead x where t.source = 'lead_unanswered:' || x.id and x.email is null and x.phone is not null));
  if found or n > 0 then perform app.live_bump(array['leads', 'todos']); end if;
  return n;
end $$;
select pg_temp.patch_fn('app.lead_follow(timestamptz)'::regprocedure, $o$jsonb_build_object('new', n_new,$o$, $n$jsonb_build_object('phone_steps', app.lead_phone_follow(p_now), 'new', n_new,$n$);
select pg_temp.patch_fn('app.lead_todo(uuid,text)'::regprocedure, $o$where source = 'lead_again:' || p_lead and done_at is null$o$, $n$where source in ('lead_again:' || p_lead, 'lead_step:' || p_lead) and done_at is null$n$);
select pg_temp.patch_fn('app.todo_about(text)'::regprocedure, $o$in ('lead_unanswered', 'sitecall')$o$, $n$in ('lead_unanswered', 'lead_step', 'sitecall')$n$);
-- somebody who leaves only a number and asks us something agrees to an answer by text for six months, as the email beside it. A STOP stays a STOP
select pg_temp.patch_fn('app.lead_capture(jsonb)'::regprocedure, $o$  v_first := coalesce(split_part(v_name, ' ', 1), 'there');$o$, $n$  if v_email is null and app.text_allowed(app.phone_plus(v_phone)) and not exists (select 1 from app.text_stop s where s.phone_key = app.text_stop_key(v_phone)) then
    insert into app.contact_consent (phone, brand_id, channel, status, basis) values (app.phone_plus(v_phone), 'buyback', 'text', 'granted', 'implied');
  end if;

  v_first := coalesce(split_part(v_name, ' ', 1), 'there');$n$);

do $$ declare f regprocedure; begin
  foreach f in array array['app._agent_asked_by_team()', 'app._agent_asked_for(uuid)', 'app._agent_by_day(timestamptz)', 'app._agent_waits_for_day(app.agent_item)', 'app._lead_phone_theirs(app.lead)', 'app._lead_phone_ours(app.lead,timestamptz)',
      'app._lead_phone_due(timestamptz)', 'app._lead_may_text(text)', 'app._lead_step_call(uuid,timestamptz)', 'app.lead_phone_follow(timestamptz)']::regprocedure[] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
update app.schema_marker set version = 182, applied_at = now();
