-- crawl watch (migration 0075, kit sql/crawl-watch.sql.tmpl): the agent's minutes are stored, bad input is skipped, problems open an
-- incident with the right fix, and Admin > Self-healing reads the crawlers. The kit's own test (20_crawl_watch.sql) covers the Admin read.
select test.suite('crawl watch');
select to_char(date_trunc('minute', now()) - interval '1 minute', 'YYYY-MM-DD"T"HH24:MI:00"Z"') as m1 \gset
select to_char(date_trunc('minute', now()) - interval '2 minutes', 'YYYY-MM-DD"T"HH24:MI:00"Z"') as m2 \gset
select to_char(date_trunc('minute', now()) - interval '3 minutes', 'YYYY-MM-DD"T"HH24:MI:00"Z"') as m3 \gset
select test.eq('a clean minute is stored with no problem', app.heal_agent_crawl(format('[{"m":"%s","e":"google","hits":40,"e5xx":0,"down":0,"app":0,"slow":0,"ms_sum":2000,"ms_max":120,"paths":[]}]', :'m1')::jsonb), '{"stored": 1, "problems": []}'::jsonb);
select test.eq('a bad minute, a bad engine and a bad count are skipped, never the batch',
  app.heal_agent_crawl(format('[{"m":"2026-13-45T25:00:00Z","e":"google","hits":1},{"m":"%s","e":"yahoo","hits":1},{"m":"%s","e":"bing","hits":"x"},{"m":"%s","e":"bing","hits":3,"e5xx":0,"ms_sum":30,"ms_max":20}]', :'m1', :'m1', :'m1')::jsonb) -> 'stored', '1'::jsonb);
select test.eq('a minute read again with fewer answers keeps the larger count', (app.heal_agent_crawl(format('[{"m":"%s","e":"google","hits":10,"ms_sum":10,"ms_max":5}]', :'m1')::jsonb) -> 'stored'), '1'::jsonb);
select test.eq('the count stayed', (select hits from app.crawler_minute where engine = 'google' and minute = :'m1'::timestamptz), 40);
select test.eq('3 answers while the app did not answer raise crawler_down',
  (select p ->> 'key' from jsonb_array_elements(app.heal_agent_crawl(format('[{"m":"%s","e":"google","hits":9,"e5xx":3,"down":3,"app":0,"slow":0,"ms_sum":900,"ms_max":300,"paths":[["/rentals/x",502,3]]}]', :'m2')::jsonb) -> 'problems') p), 'crawler_down');
select test.ok('the pages are named', (app.heal_agent_crawl('[]'::jsonb) -> 'problems' -> 0 ->> 'detail') like '%/rentals/x (502)%');
select test.eq('an app error is reported', (select p ->> 'key' from jsonb_array_elements(app.heal_agent_crawl(format('[{"m":"%s","e":"bing","hits":2,"e5xx":1,"down":0,"app":1,"ms_sum":50,"ms_max":40,"paths":[["/p",500,1]]}]', :'m2')::jsonb) -> 'problems') p where p ->> 'key' = 'crawler_app_error'), 'crawler_app_error');
select test.eq('slow answers are reported', (select count(*)::int from jsonb_array_elements(app.heal_agent_crawl(format('[{"m":"%s","e":"google","hits":12,"slow":6,"ms_sum":40000,"ms_max":9000}]', :'m3')::jsonb) -> 'problems') p where p ->> 'key' = 'crawler_slow'), 1);
-- the engine opens the incident from the agent's report and queues the fix
update app.heal_server_state set reported_at = now(), problems = (select jsonb_agg(p) from jsonb_array_elements(app.heal_agent_crawl('[]'::jsonb) -> 'problems') p where p ->> 'key' = 'crawler_down');
select test.eq('the engine opens the incident', (select (app.job_heal() ->> 'opened')::int), 1);
select test.eq('the restart is queued for the agent', (select count(*)::int from app.heal_request where action = 'restart_web' and status = 'pending'), 1);
select test.eq('a crawler problem is never money', (select money::text from app.heal_incident where key = 'crawler_down'), 'false');
select test.ok('the fixes are in the library', (select count(*) from app.heal_playbook where key in ('server.crawler-down', 'server.crawler-slow')) = 2);
select test.ok('the Admin status carries the crawlers', pg_get_functiondef('app.heal_status(uuid, jsonb)'::regprocedure) like '%app.heal_crawlers()%');
select test.ok('and the card reads the failing pages', (app.heal_crawlers() -> 'failing') @> '[{"path": "/rentals/x", "status": 502}]'::jsonb);
select test.eq('the table has row level security and no browser grant', (select relrowsecurity and not has_table_privilege('anon', 'app.crawler_minute', 'select') and not has_table_privilege('authenticated', 'app.crawler_minute', 'select') from pg_class where oid = 'app.crawler_minute'::regclass), true);
select test.eq('no browser role can call the agent''s function', has_function_privilege('anon', 'app.heal_agent_crawl(jsonb, timestamptz)', 'execute') or has_function_privilege('authenticated', 'app.heal_agent_crawl(jsonb, timestamptz)', 'execute'), false);
