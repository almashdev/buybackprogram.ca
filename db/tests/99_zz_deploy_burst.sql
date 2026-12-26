-- Right after a deploy: one visitor's burst of broken requests never brings the older build back, a fault that goes on does (REQ-136).
select test.suite('errors after a deploy');
create temp table state_was as select * from app.heal_server_state;
delete from app.site_error where true;
update app.heal_server_state set deployed_at = now() - interval '12 minutes', web_tag = 'new', previous_tag = 'old' where true;
insert into app.site_error (kind, path, message, signature, at) select 'server', '/', 'Broken request', 'sig-request', date_trunc('minute', now()) - make_interval(mins => 2 + (n % 2) * 2) from generate_series(1, 27) n;
select test.eq('a burst in two minutes is no bad build', (select count(*)::int from app.heal_signals() where key = 'deploy_errors'), 0);
insert into app.site_error (kind, path, message, signature, at) select 'server', '/', 'Broken page', 'sig-page', date_trunc('minute', now()) - make_interval(mins => n) from generate_series(5, 7) n;
select test.eq('errors minute after minute are', (select count(*)::int from app.heal_signals() where key = 'deploy_errors'), 1);
delete from app.site_error where true;
update app.heal_server_state s set deployed_at = w.deployed_at, web_tag = w.web_tag, previous_tag = w.previous_tag from state_was w where true;
