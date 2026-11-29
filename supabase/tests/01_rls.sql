-- RLS tests for 001_leads_admin_email.sql. Each block raises on failure.
\set ON_ERROR_STOP 1

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@example.test'),
  ('00000000-0000-0000-0000-0000000000b2', 'user@example.test');
insert into public.admin_users (user_id) values ('00000000-0000-0000-0000-0000000000a1');

-- The site's server (service role) creates a lead and its email log.
begin;
set local role service_role;
insert into public.leads (id, form, name, email, message)
  values ('00000000-0000-0000-0000-00000000c0c0', 'contact', 'Test Lead', 'lead@example.test', 'hello');
insert into public.email_log (lead_id, email_type, to_email, from_email, provider)
  values ('00000000-0000-0000-0000-00000000c0c0', 'confirmation', 'lead@example.test', 'noreply@example.test', 'ses');
commit;

-- 1. anon can neither read nor write leads.
do $$ begin
  set local role anon;
  begin
    perform 1 from public.leads;
    raise exception 'FAIL anon read leads';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.leads (form, email) values ('contact', 'x@example.test');
    raise exception 'FAIL anon inserted a lead';
  exception when insufficient_privilege then null; end;
  reset role;
end $$;

-- 2. a signed-in user who is not an Admin sees and changes nothing.
do $$ declare n int; begin
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b2', true);
  select count(*) into n from public.leads;
  if n <> 0 then raise exception 'FAIL non-admin sees % leads', n; end if;
  select count(*) into n from public.email_log;
  if n <> 0 then raise exception 'FAIL non-admin sees % email log rows', n; end if;
  update public.leads set status = 'closed_won';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL non-admin updated % leads', n; end if;
  begin
    insert into public.admin_users (user_id) values ('00000000-0000-0000-0000-0000000000b2');
    raise exception 'FAIL non-admin made itself an admin';
  exception when insufficient_privilege then null; end;
  reset role;
end $$;

-- 3. an Admin sees the lead and its email log, and updates status and notes only.
do $$ declare n int; s text; begin
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
  select count(*) into n from public.leads;
  if n <> 1 then raise exception 'FAIL admin sees % leads, expected 1', n; end if;
  select count(*) into n from public.email_log;
  if n <> 1 then raise exception 'FAIL admin sees % email log rows, expected 1', n; end if;
  update public.leads set status = 'quoted', notes = 'called' where id = '00000000-0000-0000-0000-00000000c0c0';
  select status into s from public.leads where id = '00000000-0000-0000-0000-00000000c0c0';
  if s <> 'quoted' then raise exception 'FAIL admin update did not apply: %', s; end if;
  begin
    update public.leads set email = 'changed@example.test';
    raise exception 'FAIL admin changed the lead email';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.leads;
    raise exception 'FAIL admin deleted a lead';
  exception when insufficient_privilege then null; end;
  begin
    update public.leads set status = 'bogus';
    raise exception 'FAIL bad status accepted';
  exception when check_violation then null; end;
  reset role;
end $$;

-- 4. every table in public has RLS on.
do $$ declare t text; begin
  select string_agg(relname, ', ') into t from pg_class c join pg_namespace ns on ns.oid = c.relnamespace
   where ns.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;
  if t is not null then raise exception 'FAIL tables without RLS: %', t; end if;
end $$;

select 'PASS rls: 4 groups' as result;
