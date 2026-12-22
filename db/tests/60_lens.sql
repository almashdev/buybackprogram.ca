-- REQ-112 Lens (0093, kit 0.46.0): Sales watches a live visitor, Intake may not, a signed-in seller keeps clicks only, browser roles reach nothing.
select test.suite('lens');
insert into app.staff (id, email, name, role) values
  ('00000000-0000-4000-8000-0000000001e1', 'lens-sales@example.test', 'Lena Sales', 'sales'),
  ('00000000-0000-4000-8000-0000000001e2', 'lens-intake@example.test', 'Omar Intake', 'intake');
set role service_role;
select app.lens_ingest('{"sid": "10000000-0000-4000-8000-0000000001e1", "pv": "20000000-0000-4000-8000-0000000001e1", "visitor": "vkey-lens-0001", "path": "/sell-iphone", "dev": "phone", "vw": 390, "vh": 800, "dh": 2400, "start": true, "channel": "perplexity", "grp": "ai", "clicks": [{"k": "d", "x": 300, "y": 900, "sel": "div.card"}]}');
select app.lens_ingest('{"sid": "10000000-0000-4000-8000-0000000001e2", "pv": "20000000-0000-4000-8000-0000000001e2", "visitor": "vkey-lens-0002", "signed_in": true, "path": "/sell-iphone", "dev": "phone", "z": "H4sIADBHJmsC/7PJKMnNsbNJyk+ptLMpsPPItNEvsLPRh/D1wZIAgWAo9CMAAAA="}');
select test.eq('Sales sees the AI visit in the overview', (select (x ->> 'sessions')::int from jsonb_array_elements(app.lens_read('00000000-0000-4000-8000-0000000001e1', 'aal2', 'lens_overview', '{}') -> 'channels') x where x ->> 'channel' = 'perplexity'), 1);
select test.eq('Sales may watch a live visitor', (app.lens_do('00000000-0000-4000-8000-0000000001e1', 'aal2', 'lens_watch', '{"session": "10000000-0000-4000-8000-0000000001e1"}') ->> 'ok')::boolean, true);
select test.throws('Intake has no Lens', $$select app.lens_read('00000000-0000-4000-8000-0000000001e2', 'aal2', 'lens_live', '{}')$$, 'You do not have access');
select test.throws('a signed-in seller is never watched', $$select app.lens_do('00000000-0000-4000-8000-0000000001e1', 'aal2', 'lens_watch', '{"session": "10000000-0000-4000-8000-0000000001e2"}')$$, 'signed in');
reset role;
select test.eq('a signed-in seller has no page copy', (select count(*) from app.lens_recording where session_id = '10000000-0000-4000-8000-0000000001e2'), 0::bigint);
select test.eq('the watch is in the audit log', (select count(*) from app.audit_log where action = 'lens_watch'), 1::bigint);
select test.eq('browser roles cannot call the recorder', has_function_privilege('anon', 'app.lens_ingest(jsonb)', 'execute'), false);
select test.throws('Sales without the second step has no Lens', $$select app.lens_read('00000000-0000-4000-8000-0000000001e1', 'aal1', 'lens_overview', '{}')$$, 'second step');
