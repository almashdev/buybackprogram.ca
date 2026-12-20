-- social plan (migration 0090, on the kit since 0091: almash REQ-008, REQ-078): next month's Facebook posts are written as
-- drafts once; only an approved post is scheduled for the publisher, and the publisher never sees a draft.
select test.suite('social plan');
select test.mk_staff('sp_admin', 'admin'); select test.mk_staff('sp_intake', 'intake');
select app.social_generate('{"month": "2027-03-01"}') as sp \gset
select test.eq('a month of drafts is written', (:'sp'::jsonb ->> 'created')::integer, 12);
select test.ok('spread over the month, each with a pillar and a link on our site',
  (select count(*) = 12 and bool_and(status = 'draft' and channel = 'facebook' and path like 'https://buybackprogram.ca/%' and post_time = '18:00')
     and min(day) = '2027-03-01' and max(day) <= '2027-03-31' and count(distinct pillar) >= 4 from app.social_plan_post where month = '2027-03-01'));
select test.ok('an Admin gets a To-do and an alert', exists (select 1 from app.todo where source = 'social_plan:2027-03-01' and done_at is null)
  and exists (select 1 from app.alert where code = 'social_plan_ready' and staff_id = test.id('staff:sp_admin')));
select test.eq('a second run writes nothing', (app.social_generate('{"month": "2027-03-01"}') ->> 'created')::integer, 0);
select test.ok('the publisher never takes a draft', not exists (select 1 from app.social_post where plan_month = '2027-03-01'));
select id as d1 from app.social_plan_post where month = '2027-03-01' order by day limit 1 \gset
select test.eq('an Admin reads the plan', jsonb_array_length(app.door(test.id('staff:sp_admin'), 'aal2', 'admin_read', 'social_plan', '{"month": "2027-03-01"}') -> 'rows'), 12);
select test.throws('Intake does not', format($$select app.door(%L, 'aal2', 'admin_read', 'social_plan', '{}')$$, test.id('staff:sp_intake')));
select test.throws('an edit keeps the long dash rule', format($$select app.door(%L, 'aal2', 'admin_do', 'social_decide', jsonb_build_object('id', %L, 'do', 'save', 'caption', 'A post ' || chr(8212) || ' with a dash'))$$, test.id('staff:sp_admin'), :'d1'), 'long dash');
select test.throws('nothing is marked posted unapproved', format($$select app.door(%L, 'aal2', 'admin_do', 'social_decide', jsonb_build_object('id', %L, 'do', 'posted'))$$, test.id('staff:sp_admin'), :'d1'), 'Approve');
select app.door(test.id('staff:sp_admin'), 'aal2', 'admin_do', 'social_decide', jsonb_build_object('id', :'d1', 'do', 'approve'));
select test.eq('approving schedules one post for the publisher at its time',
  (select count(*)::int from app.social_post sp join app.social_plan_post s on s.id = sp.plan_post_id where s.id = :'d1' and sp.status = 'scheduled'
     and sp.publish_at = (s.day + s.post_time) at time zone 'America/Toronto' and sp.body = s.caption and sp.channels = array['facebook']), 1);
select app.door(test.id('staff:sp_admin'), 'aal2', 'admin_do', 'social_decide', jsonb_build_object('id', :'d1', 'do', 'reject'));
select test.eq('set aside again, the scheduled post is cancelled', (select status from app.social_post where plan_post_id = :'d1'), 'cancelled');
select app.door(test.id('staff:sp_admin'), 'aal2', 'admin_do', 'social_plan_decide', jsonb_build_object('id', :'d1', 'do', 'approve'));
select test.eq('the 0090 door name still approves, and the same row is scheduled again', (select string_agg(status, ',') from app.social_post where plan_post_id = :'d1'), 'scheduled');
update app.social_post set publish_at = now() - interval '1 minute' where plan_post_id = :'d1';
select app.social_result(jsonb_build_object('id', (select id from app.social_post where plan_post_id = :'d1'), 'ok', true));
select test.eq('once the publisher sends it, the plan post reads posted', (select status from app.social_plan_post where id = :'d1'), 'posted');
select app.social_generate('{"month": "2026-01-01"}');
select test.throws('a post whose time has passed is not approved', format($$select app.door(%L, 'aal2', 'admin_do', 'social_decide', jsonb_build_object('id', %L, 'do', 'approve'))$$,
  test.id('staff:sp_admin'), (select id from app.social_plan_post where month = '2026-01-01' limit 1)), 'time has passed');
select test.ok('the hub approvals feed lists the drafts', (select count(*) = 11 + 12 from jsonb_array_elements(app.internal_approvals()) x where x ->> 'kind' = 'social_post'));
select app.internal_approval_decide(test.id('staff:sp_admin'), 'social_post:' || (select id from app.social_plan_post where month = '2027-03-01' and status = 'draft' order by day limit 1), true, null);
select test.eq('an Admin approves from the hub', (select count(*)::int from app.social_plan_post where month = '2027-03-01' and status = 'approved'), 1);
select test.throws('Intake cannot decide from the hub', format($$select app.internal_approval_decide(%L, 'social_post:%s', false, 'not for us')$$, test.id('staff:sp_intake'),
  (select id from app.social_plan_post where month = '2027-03-01' and status = 'draft' limit 1)));
select app.door(test.id('staff:sp_admin'), 'aal2', 'admin_do', 'social_decide', jsonb_build_object('id', id, 'do', 'reject')) from app.social_plan_post where month = '2027-03-01' and status = 'draft';
select test.ok('when nothing waits the To-do closes', not exists (select 1 from app.todo where source = 'social_plan:2027-03-01' and done_at is null));
select test.eq('the Growth list shows the pillar', (select count(*)::int from jsonb_array_elements(app.social_list('{}') -> 'rows') r where r ? 'pillar'), (select count(*)::int from jsonb_array_elements(app.social_list('{}') -> 'rows')));
-- review fixes: staff cancel on Growth sets the plan post aside for good; approve all leaves a past draft as a draft
select app.social_generate('{"month": "2027-06-01"}');
select id as d6 from app.social_plan_post where month = '2027-06-01' order by day limit 1 \gset
select app.door(test.id('staff:sp_admin'), 'aal2', 'admin_do', 'social_decide', jsonb_build_object('id', :'d6', 'do', 'approve'));
select app.door(test.id('staff:sp_admin'), 'aal2', 'admin_do', 'social_cancel', jsonb_build_object('id', (select id from app.social_post where plan_post_id = :'d6')));
select test.eq('a post cancelled on Growth is set aside in the plan', (select status from app.social_plan_post where id = :'d6'), 'rejected');
select app.door(test.id('staff:sp_admin'), 'aal2', 'admin_do', 'social_decide', jsonb_build_object('id', (select id from app.social_plan_post where month = '2027-06-01' and status = 'draft' limit 1), 'do', 'approve'));
select test.eq('and a later decision does not schedule it again', (select status from app.social_post where plan_post_id = :'d6'), 'cancelled');
select app.door(test.id('staff:sp_admin'), 'aal2', 'admin_do', 'social_decide', jsonb_build_object('id', (select id from app.social_plan_post where month = '2026-01-01' limit 1), 'do', 'approve_all'));
select test.eq('approve all leaves past drafts as drafts', (select count(*)::int from app.social_plan_post where month = '2026-01-01' and status = 'draft'), 12);
