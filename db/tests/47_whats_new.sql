-- 0074: "What's new" marks. Each staff member has their own list; the release name is checked.
select test.suite('47 whats new');
insert into app.staff (id, email, name, role) values (test.id('staff:wn_sal'), 'wn-sal@example.test', 'Sam Sales', 'sales'), (test.id('staff:wn_int'), 'wn-int@example.test', 'Ivy Intake', 'intake') on conflict (id) do nothing;
select test.eq('a new person has seen nothing', app.door(test.id('staff:wn_sal'), 'aal2', 'staff_read', 'release_seen', '{}') -> 'seen', '[]'::jsonb);
select app.door(test.id('staff:wn_sal'), 'aal2', 'staff_do', 'release_seen_mark', '{"release":"p2026-12-05"}');
select app.door(test.id('staff:wn_sal'), 'aal2', 'staff_do', 'release_seen_mark', '{"release":"p2026-12-05"}');
select test.eq('marking twice keeps one mark', app.door(test.id('staff:wn_sal'), 'aal2', 'staff_read', 'release_seen', '{}') -> 'seen', '["p2026-12-05"]'::jsonb);
select test.eq('another person is not marked', app.door(test.id('staff:wn_int'), 'aal2', 'staff_read', 'release_seen', '{}') -> 'seen', '[]'::jsonb);
select test.throws('a bad release name is refused', format($$select app.door(%L, 'aal2', 'staff_do', 'release_seen_mark', '{"release":"No Good!"}')$$, test.id('staff:wn_sal')), 'not valid');
select test.eq('a browser role cannot run the functions', has_function_privilege('anon', 'app.release_seen(jsonb)', 'execute') or has_function_privilege('authenticated', 'app.release_seen_mark(jsonb)', 'execute'), false);
select test.eq('no browser role can read the table', has_table_privilege('anon', 'app.staff_release_seen', 'select') or has_table_privilege('authenticated', 'app.staff_release_seen', 'select'), false);
