-- BuyBack 0010: live visitors and visitor history, to-dos, alerts, bug reports, client errors, site health, phone notes.
-- Ported from CarmaCars 0060_live_visitors_chat (visitors part), 0086_live_visitor_signals, 0118_visitor_history,
-- 0235_tasks_close_themselves, 0433 client errors, 0460_lead_alerts, 0462_staff_alert_rules, 0800_r34n_caller_popup
-- (notes part), 2720_r43_call_helper and the in-database site health. Changed: no chat, no car fields; the call pop-up
-- is the hub's, so this database only answers "who is this number" and keeps BuyBack's scripts and notes.

-- ---------------------------------------------------------------- visitors
create table app.visitor_session (
  sid        uuid primary key,
  vid        text not null,
  first_at   timestamptz not null default now(),
  last_at    timestamptz not null default now(),
  landing    text,
  path       text,
  referrer   text,
  utm        jsonb not null default '{}'::jsonb,
  device     text,
  pages      integer not null default 0,
  ended      boolean not null default false,
  score      integer not null default 0,
  level      text not null default 'cold' check (level in ('cold', 'warm', 'hot')),
  hot_alerted_at timestamptz
);
create index visitor_session_last on app.visitor_session (last_at desc);
create index visitor_session_vid on app.visitor_session (vid, last_at desc);

-- One beacon batch: { sid, vid, device, ref, landing, utm, end, events: [{ k, p, d }] }. Returns the visitor's recent
-- events so the server can score intent with the kit's rules.
create function app.track_batch(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_sid uuid := (p ->> 'sid')::uuid; v_vid text := left(p ->> 'vid', 64); e jsonb; v_pages integer := 0; v_path text;
begin
  if v_sid is null or v_vid is null then return '{}'::jsonb; end if;
  for e in select * from jsonb_array_elements(coalesce(p -> 'events', '[]'::jsonb)) limit 40 loop
    v_path := coalesce(nullif(left(e ->> 'p', 500), ''), '/');
    if v_path !~ '^/[^ ]*$' then continue; end if;
    insert into app.visitor_signal (visitor, kind, path, referrer, utm, detail, brand_id)
    values (v_vid, left(e ->> 'k', 40), v_path, left(p ->> 'ref', 300), coalesce(p -> 'utm', '{}'::jsonb), coalesce(e -> 'd', '{}'::jsonb), 'buyback');
    if e ->> 'k' = 'page_view' then v_pages := v_pages + 1; end if;
  end loop;
  insert into app.visitor_session as s (sid, vid, landing, path, referrer, utm, device, pages, ended)
  values (v_sid, v_vid, left(p ->> 'landing', 500), v_path, left(p ->> 'ref', 300), coalesce(p -> 'utm', '{}'::jsonb), left(p ->> 'device', 20), v_pages, coalesce((p ->> 'end') = '1', false))
  on conflict (sid) do update set last_at = now(), path = coalesce(excluded.path, s.path), pages = s.pages + excluded.pages, ended = excluded.ended;
  perform app.live_bump(array['visitors']);
  return jsonb_build_object('level', (select level from app.visitor_session where sid = v_sid),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('k', kind, 'at', (extract(epoch from at) * 1000)::bigint)), '[]'::jsonb)
      from (select kind, at from app.visitor_signal where visitor = v_vid and at > now() - interval '7 days' order by at desc limit 200) x));
end $$;
-- The score the server worked out. A visitor who turns hot raises one alert for Sales.
create function app.visitor_score(p jsonb) returns void
language plpgsql security definer set search_path = app as $$
declare s app.visitor_session;
begin
  update app.visitor_session set score = (p ->> 'score')::integer, level = p ->> 'level' where sid = (p ->> 'sid')::uuid returning * into s;
  if s.sid is not null and s.level = 'hot' and s.hot_alerted_at is null then
    update app.visitor_session set hot_alerted_at = now() where sid = s.sid;
    insert into app.alert (staff_id, code, tier, title, url, grp)
    select id, 'visitor_hot', 'normal', 'A visitor is showing strong interest', '/staff/visitors', 'visitors' from app.staff where active and (role in ('sales', 'admin') or owner);
    perform app.live_bump(array['alerts']);
  end if;
end $$;
create function app.visitors_live(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'live', (select coalesce(jsonb_agg(jsonb_build_object('sid', sid, 'vid', vid, 'first_at', first_at, 'last_at', last_at, 'landing', landing, 'path', path, 'referrer', referrer, 'utm', utm,
        'device', device, 'pages', pages, 'score', score, 'level', level,
        'lead_id', (select l.id from app.lead l where l.visitor = s.vid order by l.created_at desc limit 1)) order by last_at desc), '[]'::jsonb)
      from app.visitor_session s where last_at > now() - interval '5 minutes' and not ended),
    'today', (select count(*) from app.visitor_session where first_at >= date_trunc('day', now() at time zone 'America/Toronto') at time zone 'America/Toronto'),
    'recent', (select coalesce(jsonb_agg(jsonb_build_object('sid', sid, 'vid', vid, 'first_at', first_at, 'last_at', last_at, 'landing', landing, 'referrer', referrer, 'utm', utm, 'device', device, 'pages', pages, 'score', score, 'level', level) order by last_at desc), '[]'::jsonb)
      from (select * from app.visitor_session where last_at <= now() - interval '5 minutes' or ended order by last_at desc limit 50) r)) $$;
create function app.visitor_history(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('at', at, 'kind', kind, 'path', path, 'detail', detail) order by at desc), '[]'::jsonb)
  from (select * from app.visitor_signal where visitor = p ->> 'vid' order by at desc limit 300) x $$;

-- ---------------------------------------------------------------- to-dos, alerts, activity
alter table app.todo
  add column kind text not null default 'task',
  add column role text,
  add column assignee uuid references app.staff (id) on delete set null,
  add column url text,
  add column detail text;
create index todo_assignee on app.todo (assignee);
create index todo_open on app.todo (created_at desc) where done_at is null;

create function app.todos_list(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'detail', detail, 'due', due, 'priority', priority, 'done_at', done_at, 'snoozed_until', snoozed_until, 'source', source,
    'assignee', assignee, 'assignee_name', (select name from app.staff s where s.id = t.assignee), 'created_at', created_at,
    'url', coalesce(url, case when source like 'lead_unanswered:%' then '/staff/leads/' || split_part(source, ':', 2) when source = 'price_review' then '/staff/prices' end)) order by (done_at is not null), priority, created_at desc), '[]'::jsonb)
  from (select * from app.todo where (done_at is null or done_at > now() - interval '2 days') and (role is null or role = app.role_now() or app.role_now() = 'admin') order by created_at desc limit 300) t $$;
create function app.todo_add(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v uuid;
begin
  if coalesce(length(trim(p ->> 'title')), 0) < 3 then raise exception 'Title is required.' using errcode = 'P0001'; end if;
  insert into app.todo (title, detail, due, priority, source, assignee) values (left(trim(p ->> 'title'), 200), left(p ->> 'detail', 2000), (p ->> 'due')::date, coalesce((p ->> 'priority')::integer, 2), 'manual', coalesce((p ->> 'assignee')::uuid, app.staff_now())) returning id into v;
  perform app.live_bump(array['todos']);
  return jsonb_build_object('ok', true, 'id', v);
end $$;
create function app.todo_close(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  update app.todo set done_at = coalesce(done_at, now()) where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That to-do was not found.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['todos']);
  return jsonb_build_object('ok', true);
end $$;
create function app.todo_snooze(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_days integer := coalesce((p ->> 'days')::integer, 1);
begin
  if v_days < 1 or v_days > 7 then raise exception 'A to-do can be snoozed for 1 to 7 days.' using errcode = 'P0001'; end if;
  update app.todo set snoozed_until = now() + make_interval(days => v_days) where id = (p ->> 'id')::uuid and done_at is null;
  if not found then raise exception 'That to-do was not found or is already done.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['todos']);
  return jsonb_build_object('ok', true);
end $$;
create function app.todo_assign(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  if (p ->> 'staff_id') is not null and not exists (select 1 from app.staff where id = (p ->> 'staff_id')::uuid and active) then raise exception 'That person is not active staff.' using errcode = 'P0001'; end if;
  update app.todo set assignee = (p ->> 'staff_id')::uuid where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That to-do was not found.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['todos']);
  return jsonb_build_object('ok', true);
end $$;

create function app.alerts_list(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object('unread', (select count(*) from app.alert where staff_id = app.staff_now() and read_at is null),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'code', code, 'tier', tier, 'title', title, 'body', body, 'url', url, 'group', grp, 'created_at', created_at, 'read_at', read_at, 'snoozed_until', snoozed_until) order by created_at desc), '[]'::jsonb)
      from (select * from app.alert where staff_id = app.staff_now() order by created_at desc limit 100) a)) $$;
create function app.alerts_read(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  update app.alert set read_at = now() where staff_id = app.staff_now() and read_at is null and ((p ->> 'id') is null or id = (p ->> 'id')::uuid);
  perform app.live_bump(array['alerts']);
  return jsonb_build_object('ok', true);
end $$;
create function app.activity_list(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'at', at, 'kind', kind, 'summary', summary, 'url', url, 'actor', actor,
    'actor_name', coalesce((select name from app.staff s where s.id::text = a.actor), 'System')) order by at desc), '[]'::jsonb)
  from (select * from app.activity where (p ->> 'actor') is null or actor = p ->> 'actor' order by at desc limit 200) a $$;
create function app.staff_list(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'role', role, 'owner', owner, 'active', active, 'last_sign_in_at', last_sign_in_at) order by name), '[]'::jsonb) from app.staff $$;

-- Live lists: a screen asks for the versions of the topics it shows and reloads when one moved.
create function app.live_versions(p_topics text[]) returns jsonb
language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_object_agg(topic, version), '{}'::jsonb) from app.live_topic where topic = any (p_topics) $$;

-- ---------------------------------------------------------------- bug reports and client errors
create table app.bug_report (
  id         uuid primary key default gen_random_uuid(),
  at         timestamptz not null default now(),
  staff_id   uuid references app.staff (id) on delete set null,
  path       text,
  body       text not null check (length(body) between 5 and 4000),
  status     text not null default 'open' check (status in ('open', 'fixed', 'closed'))
);
create index bug_report_staff on app.bug_report (staff_id);
create function app.bug_report_add(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  if coalesce(length(trim(p ->> 'body')), 0) < 5 then raise exception 'Describe what went wrong in a sentence or two.' using errcode = 'P0001'; end if;
  insert into app.bug_report (staff_id, path, body) values (app.staff_now(), left(p ->> 'path', 300), left(trim(p ->> 'body'), 4000));
  perform app.emit('bug.reported', 'bug', null, '{}'::jsonb, 'Bug report filed', '/admin/health');
  return jsonb_build_object('ok', true);
end $$;
create table app.client_error (
  id       bigint generated always as identity primary key,
  at       timestamptz not null default now(),
  path     text,
  message  text not null,
  stack    text,
  ua       text,
  count    integer not null default 1,
  sig      text not null unique
);
create index client_error_at on app.client_error (at desc);
create function app.client_error_log(p jsonb) returns void
language sql security definer set search_path = app as $$
  insert into app.client_error as c (path, message, stack, ua, sig)
  values (left(p ->> 'path', 300), left(coalesce(p ->> 'message', 'error'), 500), left(p ->> 'stack', 2000), left(p ->> 'ua', 200), md5(coalesce(p ->> 'message', '') || '|' || coalesce(p ->> 'path', '')))
  on conflict (sig) do update set count = c.count + 1, at = now() $$;

-- ---------------------------------------------------------------- site health (in the database) and job runs
create table app.job_run (
  name     text primary key,
  last_at  timestamptz not null default now(),
  ok       boolean not null default true,
  error    text,
  ms       integer
);
create table app.site_check (
  code       text primary key,
  name       text not null,
  ok         boolean not null default true,
  detail     text,
  since      timestamptz not null default now(),
  checked_at timestamptz not null default now(),
  alerted_at timestamptz
);
insert into app.site_check (code, name) values
  ('tick', 'The minute tick is running'), ('outbox_stale', 'Email outbox is moving'), ('prices_stale', 'The price table has been reviewed'),
  ('leads_unanswered', 'Leads are answered inside the target'), ('jobs', 'Scheduled jobs finish');
create function app.job_report(p jsonb) returns void
language sql security definer set search_path = app as $$
  insert into app.job_run as j (name, ok, error, ms) select r ->> 'name', (r ->> 'ok')::boolean, left(r ->> 'error', 200), (r ->> 'ms')::integer from jsonb_array_elements(p) r
  on conflict (name) do update set last_at = now(), ok = excluded.ok, error = excluded.error, ms = excluded.ms $$;
-- Runs every check; a check that turns red or green tells Admin once (alert and email).
create function app.site_checks_run() returns jsonb
language plpgsql security definer set search_path = app as $$
declare c record; r record; v_ok boolean; v_detail text;
begin
  for c in select * from app.site_check loop
    v_detail := null;
    case c.code
      when 'tick' then v_ok := true;  -- this function is called by the tick, so the tick runs; /api/health reads checked_at
      when 'outbox_stale' then
        select count(*) = 0, count(*) || ' emails have waited more than 15 minutes.' into v_ok, v_detail from app.notification_outbox where status = 'queued' and send_after < now() - interval '15 minutes';
      when 'prices_stale' then
        select count(*) filter (where dp.set_on < current_date - app.setting_num('price_max_age_days', 14)::integer) = 0, count(*) filter (where dp.set_on < current_date - app.setting_num('price_max_age_days', 14)::integer) || ' prices are past the review window and show as "ask us".'
          into v_ok, v_detail from app.device_price dp where dp.active;
      when 'leads_unanswered' then
        select count(*) = 0, count(*) || ' leads have passed the first reply target.' into v_ok, v_detail from app.lead where status = 'new' and first_reply_at is null and first_reply_due_at < now() - interval '30 minutes';
      when 'jobs' then
        select count(*) = 0, coalesce(string_agg(name, ', '), '') || ' failed on the last run.' into v_ok, v_detail from app.job_run where not ok;
      else v_ok := true;
    end case;
    if v_ok is distinct from c.ok then
      update app.site_check set ok = v_ok, detail = case when v_ok then null else v_detail end, since = now(), checked_at = now(), alerted_at = now() where code = c.code;
      perform app.notify_staff(case when v_ok then 'staff_site_recovered' when c.code = 'jobs' then 'staff_job_failed' else 'staff_site_alert' end, array[]::text[],
        jsonb_build_object('check_name', c.name, 'check_code', c.code, 'detail', coalesce(v_detail, 'Passing again.'), 'since', to_char(now() at time zone 'America/Toronto', 'Mon FMDD, FMHH12:MI a.m.')),
        case when v_ok then 'Recovered: ' else 'Site alert: ' end || c.name, '/admin/health', case when v_ok then 'normal' else 'urgent' end, 'site-check:' || c.code || ':' || to_char(now(), 'YYYYMMDDHH24'));
    else
      update app.site_check set checked_at = now(), detail = case when v_ok then null else v_detail end where code = c.code;
    end if;
  end loop;
  return (select jsonb_agg(jsonb_build_object('code', code, 'ok', ok)) from app.site_check);
end $$;
create function app.health_view(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'checks', (select jsonb_agg(jsonb_build_object('code', code, 'name', name, 'ok', ok, 'detail', detail, 'since', since, 'checked_at', checked_at) order by ok, name) from app.site_check),
    'jobs', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'last_at', last_at, 'ok', ok, 'error', error, 'ms', ms) order by name), '[]'::jsonb) from app.job_run),
    'errors', (select coalesce(jsonb_agg(jsonb_build_object('at', at, 'path', path, 'message', message, 'count', count) order by at desc), '[]'::jsonb) from (select * from app.client_error order by at desc limit 50) e),
    'bugs', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'at', at, 'path', path, 'body', body, 'status', status, 'by', (select name from app.staff s where s.id = b.staff_id)) order by at desc), '[]'::jsonb) from (select * from app.bug_report order by at desc limit 50) b),
    'outbox', (select jsonb_build_object('queued', count(*) filter (where status = 'queued'), 'sent_24h', count(*) filter (where status = 'sent' and sent_at > now() - interval '1 day'), 'failed', count(*) filter (where status = 'failed'), 'suppressed', count(*) filter (where status = 'suppressed')) from app.notification_outbox),
    'schema', (select version from app.schema_marker)) $$;
-- The public health read: nothing but the schema number and whether the tick has run lately.
create function app.health_public() returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object('db_schema', (select version from app.schema_marker), 'tick_age_s', (select extract(epoch from now() - checked_at)::integer from app.site_check where code = 'tick')) $$;

-- The Admin overview and the staff Today page: one read.
create function app.today(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'leads', (app.leads_list('{}'::jsonb) -> 'counts'),
    'leads_today', (select count(*) from app.lead where created_at >= date_trunc('day', now() at time zone 'America/Toronto') at time zone 'America/Toronto'),
    'quotes_today', (select count(*) from app.quote where created_at >= date_trunc('day', now() at time zone 'America/Toronto') at time zone 'America/Toronto'),
    'quotes_7d', (select count(*) from app.quote where created_at > now() - interval '7 days'),
    'leads_7d', (select count(*) from app.lead where created_at > now() - interval '7 days'),
    'todos_open', (select count(*) from app.todo where done_at is null and (snoozed_until is null or snoozed_until < now())),
    'alerts_unread', (select count(*) from app.alert where staff_id = app.staff_now() and read_at is null),
    'visitors_live', (select count(*) from app.visitor_session where last_at > now() - interval '5 minutes' and not ended),
    'checks_failing', (select count(*) from app.site_check where not ok),
    'by_source', (select coalesce(jsonb_agg(jsonb_build_object('source', src, 'leads', n, 'won', won)), '[]'::jsonb) from (
      select coalesce(nullif(utm ->> 'source', ''), source) src, count(*) n, count(*) filter (where status = 'won') won from app.lead where created_at > now() - interval '30 days' group by 1 order by 2 desc limit 10) s),
    'newest', (select coalesce(jsonb_agg(app.lead_row(l) order by l.created_at desc), '[]'::jsonb) from (select * from app.lead where status = 'new' order by created_at desc limit 5) l)) $$;
create function app.quotes_list(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'created_at', q.created_at, 'model_name', m.name, 'storage', q.storage, 'condition', q.condition, 'carrier_locked', q.carrier_locked, 'quantity', q.quantity,
    'unit_price_cents', q.unit_price_cents, 'valid_until', q.valid_until, 'lead_id', (select l.id from app.lead l where l.quote_id = q.id limit 1), 'kept_email', q.contact_email is not null) order by q.created_at desc), '[]'::jsonb)
  from (select * from app.quote order by created_at desc limit 200) q join app.device_model m on m.id = q.model_id $$;

-- ---------------------------------------------------------------- the shared phone line: what this database answers
-- "Who is this number here?" for the hub (found: the open leads; not found: nothing). No business name in any text.
create function app.customer_lookup(p_phone text) returns jsonb
language sql stable security definer set search_path = app as $$
  select case when count(*) = 0 then jsonb_build_object('found', false) else jsonb_build_object('found', true, 'name', (array_agg(name order by created_at desc))[1],
    'last_open_at', max(created_at) filter (where status in ('new', 'contacted', 'qualified', 'quoted')),
    'items', jsonb_agg(jsonb_build_object('kind', 'lead', 'id', id, 'status', status, 'title', case kind when 'sell' then 'Sell request: ' || coalesce(device ->> 'model_name', 'device') when 'bulk' then 'Bulk enquiry' else 'Enquiry' end,
      'created_at', created_at, 'url', '/staff/leads/' || id) order by created_at desc)) end
  from app.lead where phone = p_phone $$;
-- A missed call the hub passes on: a known number gets a call-back to-do on its lead, an unknown one a plain call-back to-do.
create function app.missed_call(p_phone text) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_lead uuid; v_todo uuid;
begin
  select id into v_lead from app.lead where phone = p_phone order by created_at desc limit 1;
  insert into app.todo (title, detail, due, priority, source, kind, role, url)
  values ('Call back a missed caller', 'Number ending ' || right(p_phone, 4), (now() at time zone 'America/Toronto')::date, 1, 'missed_call:' || md5(p_phone || now()::date::text), 'callback', 'sales',
    case when v_lead is null then '/staff/leads' else '/staff/leads/' || v_lead end) returning id into v_todo;
  perform app.live_bump(array['todos']);
  return jsonb_build_object('todo_id', v_todo, 'lead_id', v_lead);
end $$;
create function app.call_scripts(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'code', code, 'title', title, 'body', body) order by kind desc, code), '[]'::jsonb) from app.call_script where brand_id = 'buyback' $$;
-- The BuyBack tab of the call helper. The greeting is the staff member's own name; no business name is spoken first.
insert into app.call_script (brand_id, kind, code, title, body) values
  ('buyback', 'situation', '01_quote', 'Caller wants a price for a device', '{"steps": ["Greet with your own name only.", "Ask the model, storage size and condition (like new, good, fair, broken or cracked).", "Read the price from the price table. If the model has no current price, say you will confirm it by email today.", "Offer to send the quote by email and take their email address.", "Open or create the lead and log the call."]}'),
  ('buyback', 'situation', '02_bulk', 'A business wants to sell many devices', '{"steps": ["Greet with your own name only.", "Ask how many devices, which types and when they need them gone.", "Ask them to email the device list (model, storage, condition) or offer to send the template.", "Create the bulk lead, claim it and log the call."]}'),
  ('buyback', 'situation', '03_existing', 'Caller asks about a request they already sent', '{"steps": ["Find the lead by their number (it opens by itself when the number matches).", "Read back the device and the quote.", "Tell them the next step and when to expect it.", "Log the call on the lead."]}'),
  ('buyback', 'faq', 'devices', 'Which devices do you buy?', '{"a": "Phones, tablets and laptops listed in the estimator: iPhone, iPad, MacBook, Samsung Galaxy, Google Pixel and some other Android phones. Not smartwatches or earbuds.", "keywords": ["devices", "buy", "watch", "airpods"]}'),
  ('buyback', 'faq', 'damaged', 'Do you buy broken devices?', '{"a": "Yes. Cracked or not fully working devices are bought at the broken or cracked price. A device with an activation lock still on cannot be bought.", "keywords": ["broken", "cracked", "damaged", "locked"]}'),
  ('buyback', 'faq', 'quote', 'How long is a quote good for?', '{"a": "The quote shows its last day. The final offer is confirmed after inspection.", "keywords": ["quote", "valid", "how long"]}');

do $$
declare t text;
begin
  foreach t in array array['visitor_session', 'bug_report', 'client_error', 'job_run', 'site_check'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;
revoke all on function app.track_batch(jsonb), app.visitor_score(jsonb), app.visitors_live(jsonb), app.visitor_history(jsonb), app.todos_list(jsonb), app.todo_add(jsonb), app.todo_close(jsonb), app.todo_snooze(jsonb),
  app.todo_assign(jsonb), app.alerts_list(jsonb), app.alerts_read(jsonb), app.activity_list(jsonb), app.staff_list(jsonb), app.bug_report_add(jsonb), app.client_error_log(jsonb), app.job_report(jsonb), app.site_checks_run(),
  app.health_view(jsonb), app.health_public(), app.today(jsonb), app.quotes_list(jsonb), app.customer_lookup(text), app.missed_call(text), app.call_scripts(jsonb), app.live_versions(text[]) from public, anon, authenticated;
grant execute on function app.track_batch(jsonb), app.visitor_score(jsonb), app.client_error_log(jsonb), app.job_report(jsonb), app.site_checks_run(), app.health_public(), app.customer_lookup(text), app.missed_call(text), app.live_versions(text[]) to service_role;
update app.schema_marker set version = 10, applied_at = now();
