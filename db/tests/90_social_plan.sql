-- social plan (migration 0090, almash REQ-008): next month's Facebook posts are written as drafts once; only an
-- approved draft is scheduled, and the publisher never sees a draft.
select test.suite('social plan');
select test.mk_staff('sp_admin', 'admin');
select app.social_plan_make('{"month": "2027-03-01"}') as sp \gset
select test.eq('a month of drafts is written', (:'sp'::jsonb ->> 'created')::integer, 12);
select test.ok('spread over the month, each with a pillar and a link on our site',
  (select count(*) = 12 and bool_and(status = 'draft' and pillar is not null and link like 'https://buybackprogram.ca/%' and channels = array['facebook'])
     and min((publish_at at time zone 'America/Toronto')::date) = '2027-03-01' and max((publish_at at time zone 'America/Toronto')::date) <= '2027-03-31'
     and count(distinct pillar) >= 4 from app.social_post where plan_month = '2027-03-01'));
select test.ok('an Admin gets a To-do and an alert', exists (select 1 from app.todo where source = 'social_plan:2027-03-01' and done_at is null)
  and exists (select 1 from app.alert where code = 'social_plan_ready' and staff_id = test.id('staff:sp_admin')));
select test.eq('a second run writes nothing', (app.social_plan_make('{"month": "2027-03-01"}') ->> 'created')::integer, 0);
select test.ok('the publisher never takes a draft', not exists (select 1 from jsonb_array_elements(app.social_due()) d join app.social_post s on s.id = (d ->> 'id')::uuid where s.status = 'draft'));
select id as d1 from app.social_post where plan_month = '2027-03-01' order by publish_at limit 1 \gset
select test.throws('an edit keeps the long dash rule', format($$select app.door(%L, 'aal2', 'admin_do', 'social_plan_decide', jsonb_build_object('id', %L, 'do', 'save', 'body', 'A post ' || chr(8212) || ' with a dash'))$$, test.id('staff:sp_admin'), :'d1'), 'long dash');
select app.door(test.id('staff:sp_admin'), 'aal2', 'admin_do', 'social_plan_decide', jsonb_build_object('id', :'d1', 'do', 'approve'));
select test.eq('approving schedules it', (select status from app.social_post where id = :'d1'), 'scheduled');
select test.throws('a decided draft is not decided twice', format($$select app.door(%L, 'aal2', 'admin_do', 'social_plan_decide', jsonb_build_object('id', %L, 'do', 'reject'))$$, test.id('staff:sp_admin'), :'d1'), 'no longer waiting');
select app.door(test.id('staff:sp_admin'), 'aal2', 'admin_do', 'social_plan_decide', jsonb_build_object('id', id, 'do', 'reject')) from app.social_post where plan_month = '2027-03-01' and status = 'draft';
select test.ok('when nothing waits the To-do closes', not exists (select 1 from app.todo where source = 'social_plan:2027-03-01' and done_at is null));
select test.eq('the Growth list shows the pillar', (select count(*)::int from jsonb_array_elements(app.social_list('{}') -> 'rows') r where r ? 'pillar'), (select count(*)::int from jsonb_array_elements(app.social_list('{}') -> 'rows')));
