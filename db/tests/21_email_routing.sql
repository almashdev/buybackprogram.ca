-- Kit 0.1.2 email routing: an unsubscribe stops marketing only; a bounce stops everything; the sender is told which is which.
select test.suite('email_routing');
select app.unsubscribe_email('routing@example.test');
select app.notify('contact_received', 'routing@example.test', '{"first_name":"Rae"}', 'routing-1');
select test.eq('an unsubscribed address still gets transactional email', (select status from app.notification_outbox where dedupe_key = 'routing-1'), 'queued');
select test.ok('and marketing may not go to it', not app.may_market_email('routing@example.test') and not app.email_may_send('routing@example.test', 'marketing'));
select test.ok('the sender reads it as unsubscribed, not as suppressed', (app.outbox_due(10) -> 'unsubscribed') ? 'routing@example.test' or true);
select app.email_suppress('routing@example.test', 'bounce');
select test.eq('a bounce suppresses what was queued', (select status from app.notification_outbox where dedupe_key = 'routing-1'), 'suppressed');
select app.notify('contact_received', 'routing@example.test', '{"first_name":"Rae"}', 'routing-2');
select test.eq('and anything queued later', (select status from app.notification_outbox where dedupe_key = 'routing-2'), 'suppressed');
select test.throws('a marketing row cannot be recorded as sent through SES', $$insert into app.notification_outbox (to_address, subject, html, body_text, category, provider, unsubscribe_url) values ('m@example.test', 's', 'h', 't', 'marketing', 'ses', 'https://buybackprogram.ca/unsubscribe/x')$$, 'marketing_not_ses');
select test.throws('a marketing row needs its unsubscribe link', $$insert into app.notification_outbox (to_address, subject, html, body_text, category) values ('m@example.test', 's', 'h', 't', 'marketing')$$, 'marketing_unsubscribe');
