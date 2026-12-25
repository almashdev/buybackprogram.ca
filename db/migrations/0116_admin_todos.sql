-- 0116: a To do that only an Admin can act on goes to Admins, and a link to a bug report shows only to those who may open it.
-- The kit writes bug, crash, self-healing, AI spend and social plan To dos without a role, so every staff member saw them (a staff bug
-- report's own words too) with a link that answered "not found".
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create function app.todo_admin_role() returns trigger language plpgsql set search_path = app, pg_temp as $$
begin
  new.role := 'admin';
  return new;
end $$;
revoke all on function app.todo_admin_role() from public, anon, authenticated, service_role;
create trigger todo_admin_role before insert on app.todo for each row
  when (new.role is null and split_part(new.source, ':', 1) in ('bug', 'crash', 'heal', 'heal_breaker', 'ai_spend_alert', 'ai_spend_stop', 'social', 'social_plan'))
  execute function app.todo_admin_role();
update app.todo set role = 'admin'
  where role is null and split_part(source, ':', 1) in ('bug', 'crash', 'heal', 'heal_breaker', 'ai_spend_alert', 'ai_spend_stop', 'social', 'social_plan');

-- the person an Admin gives such a To do to still sees it
select pg_temp.patch_fn('app.todos_list(jsonb)'::regprocedure, $o$(role is null or role = app.role_now() or app.role_now() = 'admin')$o$, $n$(role is null or role = app.role_now() or app.role_now() = 'admin' or assignee = app.staff_now())$n$);
select pg_temp.patch_fn('app.today(jsonb)'::regprocedure, $o$(role is null or role = app.role_now() or app.role_now() = 'admin')$o$, $n$(role is null or role = app.role_now() or app.role_now() = 'admin' or assignee = app.staff_now())$n$);

-- a link to a bug report: for an Admin and for the person who wrote it (the rule of app.bug_reports_read)
create function app.bug_link(p_url text) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select case when p_url not like '/staff/bug-reports/_%' or app.role_now() = 'admin'
    or exists (select 1 from app.bug_report b where b.id::text = split_part(p_url, '/', 4) and b.reporter_id = app.staff_now()) then p_url end $$;
revoke all on function app.bug_link(text) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.todos_list(jsonb)'::regprocedure, $o$then '/staff/bug-reports/' || split_part(source, ':', 2)$o$, $n$then app.bug_link('/staff/bug-reports/' || split_part(source, ':', 2))$n$);
select pg_temp.patch_fn('app.activity_list(jsonb)'::regprocedure, $o$'url', url,$o$, $n$'url', app.bug_link(url),$n$);

update app.schema_marker set version = 116, applied_at = now();
