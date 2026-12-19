-- 0084 REQ-055: the kit's Report a bug (what happened, expected, steps, how bad, page, the browser's last errors, up to six
-- pictures) replaces the one-box report, so the button, its dialog and the What's new pop-up are the same parts as every
-- other business and fit a phone. From the kit's sql/bug-report.sql.tmpl, without the hub-inbox functions (this business
-- lists open reports on Site health and Admin > Bug reports). docs/changes/2026-12-19-0084_bug_reports.md.
-- The old table is kept, renamed app.bug_report_v1: nothing is dropped here. Its removal is a later release, after the
-- copied rows are checked on the live data. A short old report gets the marker " (a short report from the old form)"
-- after its own words (the new table needs 30 characters); the copy stops with an error if any old row would be skipped.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

alter table app.bug_report rename to bug_report_v1;
alter table app.bug_report_v1 rename constraint bug_report_pkey to bug_report_v1_pkey;
alter index app.bug_report_staff rename to bug_report_v1_staff;

-- Report a bug (kit bug-report; reference platform release 37, 2340, and r50 3900). After platform.sql.tmpl and
-- alerts.sql.tmpl (app.todo). A staff member or an Admin sends what happened (30 characters at least), what they
-- expected, the steps, how bad it is, the page (a path, never a query string), the browser's facts and its last 50
-- errors and failed calls (redacted in the browser and again on the server: kit bug-report/server.ts), and up to six
-- pictures (kit storage, private, bug-reports/<id>/). Staff read their own; an Admin reads and triages every one.
-- "Blocks my work" makes an urgent Admin To do at once. Nothing is ever posted anywhere else.
-- Placeholders (as learn.sql.tmpl):
--   app.staff   the staff table, with id uuid, name text and role text
--   s.active  a condition on alias s: the staff member may sign in
--   s.role = 'admin'   a condition on alias s: an administrator

create table app.bug_report (
  id                uuid primary key default gen_random_uuid(),
  number            bigint generated always as identity unique,
  reporter_id       uuid not null references app.staff (id) on delete cascade,
  portal            text not null default 'staff' check (portal ~ '^[a-z][a-z_-]{1,19}$'),
  happened          text not null check (char_length(btrim(happened)) between 30 and 4000),
  expected          text check (char_length(expected) <= 2000),
  steps             text check (char_length(steps) <= 4000),
  severity          text not null check (severity in ('blocks_work', 'annoying', 'cosmetic')),
  page_path         text not null check (char_length(page_path) between 1 and 500 and page_path !~ '[?#]'),
  context           jsonb not null default '{}'::jsonb check (jsonb_typeof(context) = 'object' and pg_column_size(context) <= 16384),
  client_logs       jsonb not null default '[]'::jsonb check (jsonb_typeof(client_logs) = 'array' and jsonb_array_length(client_logs) <= 50 and pg_column_size(client_logs) <= 65536),
  screenshots       jsonb not null default '[]'::jsonb check (jsonb_typeof(screenshots) = 'array' and jsonb_array_length(screenshots) <= 6),
  status            text not null default 'new' check (status in ('new', 'triaged', 'fixed', 'wont_fix')),
  admin_notes       text check (char_length(admin_notes) <= 8000),
  fixed_in          text check (char_length(fixed_in) <= 40),
  status_changed_at timestamptz,
  status_changed_by uuid references app.staff (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index bug_report_status_idx on app.bug_report (status, created_at desc);
create index bug_report_reporter_idx on app.bug_report (reporter_id, created_at desc);
create index bug_report_changed_by_idx on app.bug_report (status_changed_by);
alter table app.bug_report enable row level security;
revoke all on app.bug_report from public, anon, authenticated;
grant select on app.bug_report to service_role;

create function app.bug_report_staff(p_by uuid) returns table (ok boolean, admin boolean, name text)
language sql stable security definer set search_path = app, pg_temp as $$
  select true, coalesce(s.role = 'admin', false), s.name::text from app.staff s where s.id = p_by and s.active
$$;

create function app.bug_report_row(b app.bug_report, p_full boolean) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('id', b.id, 'number', 'BR-' || b.number, 'status', b.status, 'severity', b.severity, 'portal', b.portal, 'page_path', b.page_path,
      'happened', case when p_full then b.happened else left(b.happened, 200) end, 'created_at', b.created_at, 'updated_at', b.updated_at,
      'fixed_in', b.fixed_in, 'status_changed_at', b.status_changed_at, 'screenshot_count', jsonb_array_length(b.screenshots),
      'reporter', (select jsonb_build_object('id', s.id, 'name', s.name) from app.staff s where s.id = b.reporter_id))
    || case when p_full then jsonb_build_object('expected', b.expected, 'steps', b.steps, 'context', b.context, 'client_logs', b.client_logs,
           'screenshots', b.screenshots, 'admin_notes', b.admin_notes) else '{}'::jsonb end
$$;

-- p: id (one report: its reporter or an Admin), or a list: an Admin sees every report (status, since, mine), anyone else their own
create function app.bug_reports_read(p_by uuid, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
declare
  b app.bug_report; w record;
  v_status text := nullif(p ->> 'status', '');
  v_since timestamptz := nullif(p ->> 'since', '')::timestamptz;
  v_mine boolean;
begin
  select * into w from app.bug_report_staff(p_by);
  if not coalesce(w.ok, false) then raise exception 'Bug reports are for staff' using errcode = '42501'; end if;
  v_mine := coalesce((p ->> 'mine')::boolean, false) or not w.admin;
  if v_status is not null and v_status not in ('new', 'triaged', 'fixed', 'wont_fix', 'open') then raise exception 'status: new, triaged, fixed, wont_fix or open' using errcode = '22023'; end if;
  if nullif(p ->> 'id', '') is not null then
    select * into b from app.bug_report where id::text = p ->> 'id' or 'BR-' || number = upper(btrim(p ->> 'id'));
    if b.id is null or (not w.admin and b.reporter_id <> p_by) then raise exception 'No such bug report' using errcode = 'P0002'; end if;
    return app.bug_report_row(b, true);
  end if;
  return jsonb_build_object('reports', coalesce((select jsonb_agg(app.bug_report_row(q.r, false) order by (q.r).created_at desc)
      from (select x as r from app.bug_report x
             where (not v_mine or x.reporter_id = p_by)
               and (v_status is null or (v_status = 'open' and x.status in ('new', 'triaged')) or x.status = v_status)
               and (v_since is null or x.created_at >= v_since)
             order by x.created_at desc limit least(greatest(coalesce((p ->> 'limit')::int, 100), 1), 200)) q), '[]'::jsonb),
    'counts', (select jsonb_build_object('new', count(*) filter (where status = 'new'), 'triaged', count(*) filter (where status = 'triaged'),
                 'fixed', count(*) filter (where status = 'fixed'), 'wont_fix', count(*) filter (where status = 'wont_fix'))
                 from app.bug_report x where not v_mine or x.reporter_id = p_by));
end $$;

-- p: id (made by the server, which stored the pictures under bug-reports/<id>/), happened, expected, steps, severity,
-- page_path, portal, context, client_logs, screenshots [{path, mime, bytes, kind}]
create function app.bug_report_create(p_by uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  b app.bug_report; w record;
  v_id uuid := coalesce(nullif(p ->> 'id', '')::uuid, gen_random_uuid());
  v_shots jsonb := coalesce(p -> 'screenshots', '[]'::jsonb);
  v_logs jsonb := coalesce(p -> 'client_logs', '[]'::jsonb);
  v_sev text := coalesce(p ->> 'severity', '');
  s jsonb;
begin
  select * into w from app.bug_report_staff(p_by);
  if not coalesce(w.ok, false) then raise exception 'Bug reports are for staff' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p ->> 'happened', ''))) < 30 then raise exception 'Describe what happened in at least 30 characters' using errcode = '22023'; end if;
  if v_sev not in ('blocks_work', 'annoying', 'cosmetic') then raise exception 'Choose how bad it is: blocks work, annoying or cosmetic' using errcode = '22023'; end if;
  if jsonb_typeof(v_shots) <> 'array' or jsonb_typeof(v_logs) <> 'array' then raise exception 'screenshots and client_logs are lists' using errcode = '22023'; end if;
  for s in select * from jsonb_array_elements(v_shots) loop
    if coalesce(s ->> 'path', '') !~ ('^bug-reports/' || v_id || '/[0-9a-f-]{36}\.(png|jpg|webp)$') then raise exception 'A picture is not in this report''s folder' using errcode = '22023'; end if;
    if coalesce(s ->> 'mime', '') not in ('image/png', 'image/jpeg', 'image/webp') or coalesce((s ->> 'bytes')::bigint, 0) not between 1 and 5 * 1024 * 1024 then
      raise exception 'Pictures are PNG, JPEG or WebP images under 5 MB' using errcode = '22023';
    end if;
  end loop;
  -- at most 20 a day each: a loop in a browser cannot flood the Admins
  if (select count(*) from app.bug_report where reporter_id = p_by and created_at > now() - interval '1 day') >= 20 then
    raise exception 'That is 20 bug reports today: an Admin will look at them first' using errcode = '54000';
  end if;
  insert into app.bug_report (id, reporter_id, portal, happened, expected, steps, severity, page_path, context, client_logs, screenshots)
  values (v_id, p_by, case when coalesce(p ->> 'portal', '') ~ '^[a-z][a-z_-]{1,19}$' then p ->> 'portal' else 'staff' end,
          btrim(p ->> 'happened'), nullif(left(btrim(coalesce(p ->> 'expected', '')), 2000), ''), nullif(left(btrim(coalesce(p ->> 'steps', '')), 4000), ''), v_sev,
          coalesce(nullif(left(split_part(split_part(coalesce(p ->> 'page_path', ''), '?', 1), '#', 1), 500), ''), '/'),
          (case when jsonb_typeof(p -> 'context') = 'object' then p -> 'context' else '{}'::jsonb end) || jsonb_build_object('role', (select s2.role from app.staff s2 where s2.id = p_by)),
          (select coalesce(jsonb_agg(x), '[]'::jsonb) from (select x from jsonb_array_elements(v_logs) x limit 50) q), v_shots)
  returning * into b;
  if b.severity = 'blocks_work' then
    insert into app.todo (title, due, priority, source)
    values (left(format('Bug BR-%s blocks %s''s work: %s', b.number, coalesce(w.name, 'a staff member'), b.happened), 200), current_date, 1, 'bug:' || b.id::text);
  end if;
  return jsonb_build_object('id', b.id, 'number', 'BR-' || b.number);
end $$;

-- An Admin triages: p {id, status?, note?, fixed_in?}
create function app.bug_report_update(p_by uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.bug_report; w record; v_status text := nullif(p ->> 'status', '');
begin
  select * into w from app.bug_report_staff(p_by);
  if not coalesce(w.admin, false) then raise exception 'Only an Admin triages bug reports' using errcode = '42501'; end if;
  if v_status is not null and v_status not in ('new', 'triaged', 'fixed', 'wont_fix') then raise exception 'status: new, triaged, fixed or wont_fix' using errcode = '22023'; end if;
  select * into b from app.bug_report where id::text = p ->> 'id' or 'BR-' || number = upper(btrim(coalesce(p ->> 'id', ''))) for update;
  if b.id is null then raise exception 'No such bug report' using errcode = 'P0002'; end if;
  update app.bug_report set
    status = coalesce(v_status, status),
    admin_notes = case when p ? 'note' then nullif(left(btrim(coalesce(p ->> 'note', '')), 8000), '') else admin_notes end,
    fixed_in = case when p ? 'fixed_in' then nullif(left(btrim(coalesce(p ->> 'fixed_in', '')), 40), '') else fixed_in end,
    status_changed_at = case when v_status is distinct from null and v_status <> b.status then now() else status_changed_at end,
    status_changed_by = case when v_status is distinct from null and v_status <> b.status then p_by else status_changed_by end,
    updated_at = now()
  where id = b.id returning * into b;
  -- a report that is no longer new or triaged closes its urgent To do
  if b.status in ('fixed', 'wont_fix') then update app.todo set done_at = now() where source = 'bug:' || b.id::text and done_at is null; end if;
  return app.bug_report_row(b, true);
end $$;

do $$ declare f text; begin
  foreach f in array array['app.bug_report_staff(uuid)', 'app.bug_report_row(app.bug_report, boolean)', 'app.bug_reports_read(uuid, jsonb)', 'app.bug_report_create(uuid, jsonb)',
                           'app.bug_report_update(uuid, jsonb)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

select pg_temp.patch_fn('app.bug_report_create(uuid, jsonb)'::regprocedure,
  $o$  return jsonb_build_object('id', b.id, 'number', 'BR-' || b.number);$o$,
  $n$  perform app.emit('bug.reported', 'bug', null, '{}'::jsonb, 'Bug report filed', '/staff/bug-reports/' || b.id);
  return jsonb_build_object('id', b.id, 'number', 'BR-' || b.number);$n$);

-- the old one-box form (web Activity page and the phone app) keeps working: it files a full report. The new table needs
-- 30 characters, so a short body gets the same readable marker the copy of the old rows uses.
create or replace function app.bug_report_add(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_body text := btrim(coalesce(p ->> 'body', ''));
begin
  if char_length(v_body) < 5 then raise exception 'Describe what went wrong in a sentence or two.' using errcode = 'P0001'; end if;
  if char_length(v_body) < 30 then v_body := v_body || ' (a short report from the old form)'; end if;
  return jsonb_build_object('ok', true) || app.bug_report_create(app.staff_now(), jsonb_build_object('happened', left(v_body, 4000), 'severity', 'annoying',
    'page_path', coalesce(nullif(left(p ->> 'path', 300), ''), '/staff'), 'portal', 'staff'));
end $$;

-- the old rows: a report by someone who has since left keeps the first Admin as its reporter. If an old row has no
-- reporter and there is no Admin, the migration stops: no old report is lost.
do $$ begin
  if exists (select 1 from app.bug_report_v1 where staff_id is null) and not exists (select 1 from app.staff where role = 'admin') then
    raise exception 'old bug reports have no reporter and there is no Admin to take them: nothing was copied';
  end if;
end $$;
insert into app.bug_report (reporter_id, portal, happened, page_path, severity, status, created_at, updated_at, context)
select coalesce(v.staff_id, (select id from app.staff where role = 'admin' order by created_at limit 1)), 'staff',
       case when char_length(btrim(v.body)) < 30 then btrim(v.body) || ' (a short report from the old form)' else btrim(v.body) end,
       coalesce(nullif(split_part(split_part(coalesce(v.path, ''), '?', 1), '#', 1), ''), '/'), 'annoying',
       case when v.status = 'open' then 'new' else 'fixed' end, v.at, v.at, jsonb_build_object('from', 'release 1 report')
  from app.bug_report_v1 v;
do $$ begin
  if (select count(*) from app.bug_report where context ->> 'from' = 'release 1 report') <> (select count(*) from app.bug_report_v1) then
    raise exception 'not every old bug report was copied';
  end if;
end $$;

-- every access goes through the door; the service role holds no table grant and no direct call
revoke all on app.bug_report from service_role;
revoke all on app.bug_report_v1 from public, anon, authenticated, service_role;
do $$ declare f text; begin
  foreach f in array array['app.bug_report_staff(uuid)', 'app.bug_report_row(app.bug_report, boolean)', 'app.bug_reports_read(uuid, jsonb)', 'app.bug_report_create(uuid, jsonb)', 'app.bug_report_update(uuid, jsonb)'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$    when 'staff_do:bug_report_add' then return app.bug_report_add(p);$o$,
  $n$    when 'staff_do:bug_report_add' then return app.bug_report_add(p);
    when 'staff_do:bug_report' then return app.bug_report_create(p_staff, p);
    when 'staff_read:bug_reports' then return app.bug_reports_read(p_staff, p);
    when 'admin_do:bug_report_update' then return app.bug_report_update(p_staff, p);$n$);

select pg_temp.patch_fn('app.health_view(jsonb)'::regprocedure,
  $o$'bugs', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'at', at, 'path', path, 'body', body, 'status', status, 'by', (select name from app.staff s where s.id = b.staff_id)) order by at desc), '[]'::jsonb) from (select * from app.bug_report order by at desc limit 50) b),$o$,
  $n$'bugs', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'number', 'BR-' || b.number, 'at', b.created_at, 'path', b.page_path, 'body', left(b.happened, 300), 'status', b.status, 'severity', b.severity, 'by', (select name from app.staff s where s.id = b.reporter_id)) order by b.created_at desc), '[]'::jsonb) from (select * from app.bug_report where status in ('new', 'triaged') order by created_at desc limit 50) b),$n$);

update app.schema_marker set version = 84, applied_at = now();
