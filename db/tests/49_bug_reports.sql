-- 0084: the kit's bug reports through the door; the one-box form still files a full report.
select test.suite('49 bug reports');
insert into app.staff (id, email, name, role) values (test.id('staff:br_adm'), 'br-adm@example.test', 'Ada Admin', 'admin'), (test.id('staff:br_sal'), 'br-sal@example.test', 'Sam Sales', 'sales'), (test.id('staff:br_sal2'), 'br-sal2@example.test', 'Sue Sales', 'sales') on conflict (id) do nothing;
select test.throws('a short description is refused in plain words', format($$select app.door(%L, 'aal2', 'staff_do', 'bug_report', '{"happened":"broken","severity":"annoying","page_path":"/staff"}')$$, test.id('staff:br_sal')), '%at least 30 characters%');
select test.throws('how bad it is must be chosen', format($$select app.door(%L, 'aal2', 'staff_do', 'bug_report', '{"happened":"The lead page shows an empty list after I claim a lead.","severity":"huge","page_path":"/staff"}')$$, test.id('staff:br_sal')), '%how bad%');
select app.door(test.id('staff:br_sal'), 'aal2', 'staff_do', 'bug_report', '{"happened":"The lead page shows an empty list after I claim a lead.","severity":"blocks_work","page_path":"/staff/leads?tab=mine","portal":"staff"}') ->> 'number' as num \gset
select test.ok('the report has a BR number and the query string is cut from its page', :'num' ~ '^BR-[0-9]+$' and exists (select 1 from app.bug_report where page_path = '/staff/leads'));
select test.ok('blocks my work makes an urgent To do', exists (select 1 from app.todo where priority = 1 and title like 'Bug BR-%'));
select app.door(test.id('staff:br_sal2'), 'aal2', 'staff_do', 'bug_report_add', '{"body":"The tasks page has a button that is cut off on my phone.","path":"/staff/todos"}');
select app.door(test.id('staff:br_sal2'), 'aal2', 'staff_do', 'bug_report_add', '{"body":"Cut off","path":"/staff/todos"}');
select test.ok('the old form pads a short body with a readable marker, not dots', exists (select 1 from app.bug_report where happened = 'Cut off (a short report from the old form)'));
select test.throws('the old form still refuses a body under 5 characters', format($$select app.door(%L, 'aal2', 'staff_do', 'bug_report_add', '{"body":"no","path":"/staff"}')$$, test.id('staff:br_sal2')), '%sentence or two%');
select test.eq('a reporter sees only their own reports', jsonb_array_length(app.door(test.id('staff:br_sal'), 'aal2', 'staff_read', 'bug_reports', '{}') -> 'reports'), 1);
select test.eq('an Admin sees every report', jsonb_array_length(app.door(test.id('staff:br_adm'), 'aal2', 'staff_read', 'bug_reports', '{}') -> 'reports'), 3);
select test.throws('another reporter cannot open a report', format($$select app.door(%L, 'aal2', 'staff_read', 'bug_reports', jsonb_build_object('id', %L))$$, test.id('staff:br_sal2'), (select id from app.bug_report where severity = 'blocks_work')), '%No such bug report%');
select test.throws('Sales cannot triage', format($$select app.door(%L, 'aal2', 'admin_do', 'bug_report_update', '{"status":"fixed"}')$$, test.id('staff:br_sal')), '%administrators%');
select app.door(test.id('staff:br_adm'), 'aal2', 'admin_do', 'bug_report_update', jsonb_build_object('id', (select id from app.bug_report where severity = 'blocks_work'), 'status', 'fixed', 'fixed_in', 'r84'));
select test.ok('fixing a report closes its urgent To do', not exists (select 1 from app.todo where title like 'Bug BR-%' and done_at is null));
select test.eq('a browser role cannot run the functions', has_function_privilege('anon', 'app.bug_report_create(uuid, jsonb)', 'execute') or has_function_privilege('authenticated', 'app.bug_reports_read(uuid, jsonb)', 'execute') or has_function_privilege('service_role', 'app.bug_report_update(uuid, jsonb)', 'execute'), false);
select test.eq('no role reads the table directly', has_table_privilege('anon', 'app.bug_report', 'select') or has_table_privilege('authenticated', 'app.bug_report', 'select') or has_table_privilege('service_role', 'app.bug_report', 'select'), false);
select test.eq('the old table is kept and no role reads it', exists (select 1 from pg_tables where schemaname = 'app' and tablename = 'bug_report_v1') and not has_table_privilege('service_role', 'app.bug_report_v1', 'select'), true);
