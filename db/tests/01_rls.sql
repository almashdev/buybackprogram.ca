-- Row-level security on every table; nothing for anon, authenticated or PUBLIC; the web role has no table access at all
-- (it reaches the database only through app.* functions).
select test.suite('rls');
select test.eq('every app table has row-level security', (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'app' and c.relkind = 'r' and not c.relrowsecurity), 0::bigint);
select test.eq('no policy names anon, authenticated or public', (select count(*) from pg_policies where schemaname = 'app' and roles && array['anon', 'authenticated', 'public']::name[]), 0::bigint);
select test.eq('anon and authenticated hold no table privilege', (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace, unnest(array['anon', 'authenticated']) r, unnest(array['select', 'insert', 'update', 'delete']) p
  where n.nspname = 'app' and c.relkind = 'r' and has_table_privilege(r, c.oid, p)), 0::bigint);
select test.eq('PUBLIC holds no table privilege', (select count(*) from information_schema.role_table_grants where table_schema = 'app' and grantee = 'PUBLIC'), 0::bigint);
select test.eq('the web role reads no business table directly', (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'app' and c.relkind = 'r' and c.relname not like 'gsc\_%' and has_table_privilege('service_role', c.oid, 'select')), 0::bigint);
select test.ok('anon cannot use the app schema', not has_schema_privilege('anon', 'app', 'usage'));
select test.eq('every foreign key has an index', (
  select count(*) from pg_constraint c join pg_namespace n on n.oid = c.connamespace
  where n.nspname = 'app' and c.contype = 'f' and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and (i.indkey::int2[])[0:array_length(c.conkey, 1) - 1] @> c.conkey)), 0::bigint);
