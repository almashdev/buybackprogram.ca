-- 0067: site errors, self-healing and the Admin's quiet inbox, as the web role calls them. The kit's own tests
-- (node_modules/@almash/kit/src/sql/tests/16 to 18) cover each rule; this checks the wiring here.
select test.suite('44 self heal');
select test.mk_staff('heal-admin', 'admin'); select test.mk_staff('heal-sales', 'sales');
set role service_role;
select test.eq('a crash is logged', app.site_error_log('{"kind": "crash", "path": "/x?y=1", "message": "Minified React error #418"}'), 'ok');
select test.eq('the tick report hands back reruns', app.heal_tick_report('[{"name": "seo_drafts", "ok": false, "error": "timeout"}]'), '[]'::jsonb);
select test.ok('the engine runs', app.job_heal() ? 'ran');
select test.eq('the job is queued to run again', app.heal_tick_report('[]'), '["seo_drafts"]'::jsonb);
select test.ok('an Admin reads self-healing', jsonb_array_length(app.heal_status(test.id('staff:heal-admin')) -> 'playbooks') > 10);
select test.throws('Sales cannot', format($$select app.heal_status(%L)$$, test.id('staff:heal-sales')), 'Only an Admin');
select test.eq('the sweep runs', app.crash_todos_sweep(), 0);
select test.ok('an Admin reads the email rules', jsonb_typeof(app.admin_email_rules_read(test.id('staff:heal-admin'))) = 'array');
select test.eq('nothing waits for the daily email yet', app.admin_digest_list(), '[]'::jsonb);
select test.throws('the web role cannot reach the inner functions', $$select app.heal_is_money('tick', 'payouts', null)$$, 'permission denied');
select test.throws('the web role reads no new table', $$select count(*) from app.site_error$$, 'permission denied');
reset role;
insert into app.rate_limit_hits (key, window_start, window_length, hits) values ('heal:over', now() - interval '2 hours', interval '1 hour', 3), ('heal:open', now() - interval '2 days', interval '7 days', 3);
select test.ok('clearing old limits runs', app.heal_run_action('purge_expired', '{}', null, now()) ? 'rate_limit_hits');
select test.eq('it removes a limit whose time is over and keeps one that still counts', (select string_agg(key, ',') from app.rate_limit_hits where key like 'heal:%'), 'heal:open');
delete from app.rate_limit_hits where key like 'heal:%';
select test.ok('money is never fixed automatically: a payout job is money', app.heal_is_money('tick', 'payouts', null) and app.heal_is_money('tick', 'ledger', null));
select app.notify_staff('staff_offer_accepted', array['sales'], '{"sale_code": "BB-1"}', 'Offer accepted', '/staff/sales');
select test.eq('an Admin''s ordinary staff email waits for the daily email', (select status from app.notification_outbox where to_address = 'heal-admin@example.test' and code = 'staff_offer_accepted'), 'suppressed');
select test.eq('Sales still gets it at once', (select status from app.notification_outbox where to_address = 'heal-sales@example.test' and code = 'staff_offer_accepted'), 'queued');
select test.eq('as one line, named by the catalogue', (select subject from app.admin_digest_line where staff_id = test.id('staff:heal-admin') and template = 'staff_offer_accepted'), 'Offer accepted');
select app.notify_staff('staff_site_alert', array['admin'], '{}', 'A check fails', '/admin/health');
select test.eq('a site alert still goes at once', (select status from app.notification_outbox where to_address = 'heal-admin@example.test' and code = 'staff_site_alert'), 'queued');
select app.notify_staff('staff_payout_due', array['finance'], '{}', 'Payout due', '/staff/payouts');
select test.eq('a payout email always goes at once', (select status from app.notification_outbox where to_address = 'heal-admin@example.test' and code = 'staff_payout_due'), 'queued');
update app.admin_digest_line set created_at = now() - interval '2 days' where template = 'staff_offer_accepted' and staff_id = test.id('staff:heal-admin');
select jsonb_agg(id)::text as bb_ids from app.admin_digest_line where template = 'staff_offer_accepted' and staff_id = test.id('staff:heal-admin') \gset
set role service_role;
select test.eq('the tick reads the waiting lines as one list', (select e -> 'lines' -> 0 ->> 'subject' from jsonb_array_elements(app.admin_digest_list(date_trunc('day', now()) + interval '1 day 13 hours')) e
  where e ->> 'staff_id' = test.id('staff:heal-admin')::text), 'Offer accepted');
select test.eq('the daily email is queued in this brand''s template', app.admin_digest_queue(test.id('staff:heal-admin'), 'heal-admin@example.test',
  '{"first_name": "Heal", "count": "1", "items": [{"label": "Offer accepted", "count": "1", "url": "https://buybackprogram.ca/admin"}]}', (:'bb_ids')::jsonb), 1);
reset role;
select test.eq('and it is not held back', (select status from app.notification_outbox where code = 'admin_digest' and to_address = 'heal-admin@example.test'), 'queued');
select test.eq('the line is marked sent', (select count(*) from app.admin_digest_line where template = 'staff_offer_accepted' and staff_id = test.id('staff:heal-admin') and sent_at is null), 0::bigint);
delete from app.site_error; delete from app.admin_digest_line;
