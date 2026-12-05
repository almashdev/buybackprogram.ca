-- Search Console sync (almash REQ-068).
-- from AdRunners 0017_seo_admin (CarmaCars 2640_r42_search_console): the daily sync gate, the sync result, the Admin connect.
-- BuyBack already sends IndexNow (indexnow_take, 0011); only the Search Console read is new here.
-- Rules held here: one sync a day, one attempt an hour; the pages inspected are this site's own sitemap paths, which the server
-- hands over; the rewrite queue only lists pages worth writing again for a person to act on.

insert into app.setting (key, value, label, grp, is_public) values
  ('gsc_sync_on',     'true', 'Read Google Search Console once a day', 'search', false),
  ('gsc_inspect_max', '40',   'Most pages inspected a day in Search Console', 'search', false);

-- p_pages: the paths of the sitemap, as the server builds it (fixed pages, areas, articles, gated search pages).
create function app.gsc_sync_begin(p_pages jsonb default '[]'::jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.gsc_link; v_today date := (now() at time zone 'America/Toronto')::date; v_ok boolean;
begin
  select * into l from app.gsc_link where id;
  if l.status is distinct from 'connected' or not app.setting_bool('gsc_sync_on', true) or l.last_sync_day = v_today then
    return jsonb_build_object('due', false, 'connected', coalesce(l.status = 'connected', false));
  end if;
  update app.gsc_link set last_attempt_at = now(), updated_at = now()
   where id and (last_attempt_at is null or last_attempt_at < now() - interval '1 hour') returning true into v_ok;
  if not coalesce(v_ok, false) then return jsonb_build_object('due', false, 'connected', true); end if;
  return jsonb_build_object('due', true, 'connected', true, 'refresh_token', app.gsc_token(), 'property', l.property,
    'inspect_max', app.setting_num('gsc_inspect_max', 40)::integer, 'rewrite_on', true,
    'pages', coalesce((select jsonb_agg(x.path order by x.seen nulls first, x.path) from (
        select s.path, u.inspected_at seen from (select distinct e ->> 'path' as path from jsonb_array_elements(case when jsonb_typeof(p_pages) = 'array' then p_pages else '[]'::jsonb end) e) s
        left join app.gsc_url_inspection u on u.path = s.path
        where s.path ~ '^/[a-z0-9/._-]*$' and (u.inspected_at is null or u.inspected_at < now() - interval '14 days')
        order by u.inspected_at nulls first, s.path limit 400) x), '[]'::jsonb));
end $$;

-- The job ends. p as the kit's runGscSync sends it: ok, and either error (and reconnect) or property, window_start,
-- window_end, totals, pages, rows, candidates, inspected, sitemap, warning.
create function app.gsc_sync_finish(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_start date; v_end date; v_pages integer := 0; v_rows integer := 0; v_inspected integer := 0; v_queued integer := 0; v_day date := (now() at time zone 'America/Toronto')::date;
begin
  if not coalesce((p ->> 'ok')::boolean, false) then
    update app.gsc_link set last_error = left(coalesce(nullif(p ->> 'error', ''), 'The Search Console sync failed'), 300), last_error_at = now(),
      status = case when coalesce((p ->> 'reconnect')::boolean, false) and status = 'connected' then 'error' else status end, updated_at = now() where id;
    if coalesce((p ->> 'reconnect')::boolean, false) then perform app.heal_alert_admins('gsc_reconnect', 'Google Search Console needs to be connected again', 'Open Search and press Connect.'); end if;
    return jsonb_build_object('ok', false);
  end if;
  if not exists (select 1 from app.gsc_link where status = 'connected') then return jsonb_build_object('ok', false, 'reason', 'not connected'); end if;
  v_start := nullif(p ->> 'window_start', '')::date; v_end := nullif(p ->> 'window_end', '')::date;
  if v_start is null or v_end is null or v_end < v_start then raise exception 'The sync names no date range.' using errcode = 'P0001'; end if;

  delete from app.gsc_page_totals where true;
  insert into app.gsc_page_totals (path, clicks, impressions, ctr, position, window_start, window_end)
  select x ->> 'path', greatest(coalesce((x ->> 'clicks')::numeric, 0), 0)::int, greatest(coalesce((x ->> 'impressions')::numeric, 0), 0)::int,
         nullif(x ->> 'ctr', '')::numeric, nullif(x ->> 'position', '')::numeric, v_start, v_end
    from jsonb_array_elements(case when jsonb_typeof(p -> 'pages') = 'array' then p -> 'pages' else '[]'::jsonb end) x
   where (x ->> 'path') ~ '^/[^ ]*$' and length(x ->> 'path') <= 500
  on conflict (path) do nothing;
  get diagnostics v_pages = row_count;

  delete from app.gsc_page_queries where true;
  insert into app.gsc_page_queries (page, query, clicks, impressions, ctr, position, window_start, window_end)
  select x ->> 'path', left(x ->> 'query', 300), greatest(coalesce((x ->> 'clicks')::numeric, 0), 0)::int, greatest(coalesce((x ->> 'impressions')::numeric, 0), 0)::int,
         nullif(x ->> 'ctr', '')::numeric, nullif(x ->> 'position', '')::numeric, v_start, v_end
    from jsonb_array_elements(case when jsonb_typeof(p -> 'rows') = 'array' then p -> 'rows' else '[]'::jsonb end) x
   where (x ->> 'path') ~ '^/[^ ]*$' and length(x ->> 'path') <= 500 and coalesce(x ->> 'query', '') <> ''
  on conflict (page, query) do nothing;
  get diagnostics v_rows = row_count;

  insert into app.gsc_url_inspection (path, state, bucket, sitemap, last_crawl, inspected_at)
  select x ->> 'path', left(coalesce(x ->> 'state', 'unknown'), 200), case when x ->> 'bucket' in ('indexed', 'crawled', 'discovered', 'unknown', 'other') then x ->> 'bucket' else 'other' end,
         left(x ->> 'sitemap', 300), nullif(x ->> 'last_crawl', '')::timestamptz, now()
    from jsonb_array_elements(case when jsonb_typeof(p -> 'inspected') = 'array' then p -> 'inspected' else '[]'::jsonb end) x where (x ->> 'path') ~ '^/[^ ]*$'
  on conflict (path) do update set state = excluded.state, bucket = excluded.bucket, sitemap = excluded.sitemap, last_crawl = excluded.last_crawl, inspected_at = now();
  get diagnostics v_inspected = row_count;

  -- pages worth writing again: listed for a person, once per 28 days
  update app.gsc_rewrite_queue set status = 'dropped', done_at = now() where status = 'queued' and queued_at < now() - interval '28 days';
  insert into app.gsc_rewrite_queue (ref, path, reason, clicks, impressions, ctr, position, queries, queued_day)
  select x ->> 'path', x ->> 'path', x ->> 'reason', greatest(coalesce((x ->> 'clicks')::numeric, 0), 0)::int, greatest(coalesce((x ->> 'impressions')::numeric, 0), 0)::int,
         nullif(x ->> 'ctr', '')::numeric, nullif(x ->> 'position', '')::numeric,
         coalesce((select jsonb_agg(jsonb_build_object('query', btrim(regexp_replace(left(lower(e ->> 'query'), 80), '[^[:alnum:] ''&.+-]', ' ', 'g')), 'impressions', (e ->> 'impressions')::numeric))
                   from jsonb_array_elements(case when jsonb_typeof(x -> 'queries') = 'array' then x -> 'queries' else '[]'::jsonb end) with ordinality u(e, n) where n <= 8), '[]'::jsonb), v_day
    from jsonb_array_elements(case when jsonb_typeof(p -> 'candidates') = 'array' then p -> 'candidates' else '[]'::jsonb end) with ordinality c(x, n)
   where n <= 50 and (x ->> 'reason') in ('position', 'low_ctr') and (x ->> 'path') ~ '^/[^ ]*$' and length(x ->> 'path') <= 200
     and not exists (select 1 from app.gsc_rewrite_queue q where q.path = x ->> 'path' and q.queued_at > now() - interval '28 days');
  get diagnostics v_queued = row_count;
  delete from app.gsc_rewrite_queue where queued_at < now() - interval '400 days';

  update app.gsc_link set property = left(nullif(p ->> 'property', ''), 300), last_sync_at = now(), last_sync_day = v_day, window_start = v_start, window_end = v_end,
    clicks = greatest(coalesce((p #>> '{totals,clicks}')::numeric, 0), 0)::bigint, impressions = greatest(coalesce((p #>> '{totals,impressions}')::numeric, 0), 0)::bigint,
    ctr = nullif(p #>> '{totals,ctr}', '')::numeric, position = nullif(p #>> '{totals,position}', '')::numeric,
    sitemap_path = left(nullif(p #>> '{sitemap,path}', ''), 300),
    sitemap_at = case when coalesce((p #>> '{sitemap,ok}')::boolean, false) then now() else sitemap_at end,
    sitemap_error = case when coalesce((p #>> '{sitemap,ok}')::boolean, false) then null else left(nullif(p #>> '{sitemap,error}', ''), 300) end,
    inspected_last = v_inspected, last_error = left(nullif(p ->> 'warning', ''), 300), last_error_at = case when nullif(p ->> 'warning', '') is null then null else now() end,
    updated_at = now() where id;
  perform app.live_bump(array['seo']);
  return jsonb_build_object('ok', true, 'pages', v_pages, 'rows', v_rows, 'queued', v_queued, 'inspected', v_inspected);
end $$;

-- An Admin finished Google's consent screen: the token goes to the vault, the link is marked connected.
create function app.gsc_connect(p_token text, p_email text, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from app.staff where id = p_staff and active and (role = 'admin' or owner)) then raise exception 'This is for administrators.' using errcode = '42501'; end if;
  if nullif(p_token, '') is null then raise exception 'Google sent no token. Connect again and allow access when Google asks.' using errcode = 'P0001'; end if;
  perform app.gsc_token_set(p_token);
  update app.gsc_link set status = 'connected', account_email = left(lower(p_email), 254), connected_at = now(), connected_by = p_staff, last_error = null, last_error_at = null,
    last_attempt_at = null, last_sync_day = null, updated_at = now() where id;
  insert into app.audit_log (actor, action, subject) values (p_staff::text, 'admin_do', 'gsc_connect');
  perform app.live_bump(array['seo']);
  return jsonb_build_object('ok', true);
end $$;


-- ---------------------------------------------------------------- the Search page (Admin reads; Admin connects)
create function app.gsc_view(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object(
    'link', (select jsonb_build_object('status', status, 'account_email', account_email, 'property', property, 'connected_at', connected_at, 'last_sync_at', last_sync_at,
               'last_error', last_error, 'last_error_at', last_error_at, 'window_start', window_start, 'window_end', window_end, 'clicks', clicks, 'impressions', impressions,
               'ctr', ctr, 'position', position, 'sitemap_at', sitemap_at, 'sitemap_error', sitemap_error, 'inspected_last', inspected_last) from app.gsc_link where id),
    'vault', to_regnamespace('vault') is not null,
    'pages', (select coalesce(jsonb_agg(x), '[]') from (select jsonb_build_object('path', path, 'clicks', clicks, 'impressions', impressions, 'ctr', ctr, 'position', position) x
               from app.gsc_page_totals order by clicks desc, impressions desc, path limit 50) q),
    'queries', (select coalesce(jsonb_agg(x), '[]') from (select jsonb_build_object('query', query, 'page', page, 'clicks', clicks, 'impressions', impressions, 'position', position) x
               from app.gsc_page_queries order by clicks desc, impressions desc, query limit 50) q),
    'coverage', (select coalesce(jsonb_object_agg(bucket, n), '{}') from (select bucket, count(*) n from app.gsc_url_inspection group by bucket) c),
    'not_indexed', (select coalesce(jsonb_agg(x), '[]') from (select jsonb_build_object('path', path, 'state', state, 'inspected_at', inspected_at) x
               from app.gsc_url_inspection where bucket <> 'indexed' order by inspected_at desc limit 50) q),
    'rewrite', (select coalesce(jsonb_agg(x), '[]') from (select jsonb_build_object('path', path, 'reason', reason, 'impressions', impressions, 'position', position, 'queries', queries, 'queued_at', queued_at) x
               from app.gsc_rewrite_queue where status = 'queued' order by impressions desc limit 30) q)) $$;

create function app.gsc_disconnect(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.gsc_token_set(null);
  update app.gsc_link set status = 'not_connected', account_email = null, property = null, connected_at = null, connected_by = null, last_error = null, last_error_at = null, updated_at = now() where id;
  perform app.live_bump(array['seo']);
  return jsonb_build_object('ok', true);
end $$;

insert into app.door_route (route, fn, roles, refusal) values
  ('admin_read:gsc_view', 'app.gsc_view', null, null),
  ('admin_do:gsc_disconnect', 'app.gsc_disconnect', null, null);
insert into app.hub_door_allow (call, name, area, label, path) values ('admin_read', 'gsc_view', 'content', 'Search Console view', '/admin/seo');

revoke all on function app.gsc_sync_begin(jsonb), app.gsc_sync_finish(jsonb), app.gsc_connect(text, text, uuid), app.gsc_view(jsonb), app.gsc_disconnect(jsonb) from public, anon, authenticated;
-- the site's own calls (the daily job and the Connect return); the two door functions are reached through app.door only
grant execute on function app.gsc_sync_begin(jsonb), app.gsc_sync_finish(jsonb), app.gsc_connect(text, text, uuid) to service_role;

update app.schema_marker set version = 73, applied_at = now();
