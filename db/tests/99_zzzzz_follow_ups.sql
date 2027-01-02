-- 0164: every lead is followed up, up to four messages in all (platform REQ-145).
select test.suite('follow ups');
update app.lead set status = 'lost' where status in ('new', 'contacted', 'qualified', 'quoted');   -- the leads of the files before this one
select ((now() at time zone 'America/Toronto')::date + time '12:00') at time zone 'America/Toronto' as noon \gset
create function pg_temp.lead(p text, p_ago interval, p_status text default 'contacted') returns uuid language plpgsql as $$
declare v uuid; n timestamptz := ((now() at time zone 'America/Toronto')::date + time '12:00') at time zone 'America/Toronto'; begin
  insert into app.lead (name, email, message, kind, form) values ('Fay Follow', p || '@follow-up-check.example', 'Can you help me?', 'contact', 'contact') returning id into v;
  update app.lead set status = p_status, owner_id = null, created_at = n - interval '20 days', last_contact_at = n - p_ago where id = v;
  return v; end $$;
create function pg_temp.chat(p text, p_at timestamptz) returns void language sql as $$ with c as (insert into app.chat (status, email) values ('closed', p) returning id) insert into app.chat_message (chat_id, sender, body, at) select id, 'visitor', 'One more question.', p_at from c $$;
-- a message that the agent sent
create function pg_temp.sent(p_lead uuid, p_ago interval, p_state text default 'done') returns void language plpgsql as $$
declare v uuid; n timestamptz := ((now() at time zone 'America/Toronto')::date + time '12:00') at time zone 'America/Toronto'; begin
  insert into app.agent_item (role, source, source_ref, title, status, finished_at) values ('sales', 'staff', 'test:' || gen_random_uuid(), 'x', 'done', now()) returning id into v;
  insert into app.agent_call (item_id, tool, hash, target, state, at) values (v, 'lead_email', md5(random()::text), p_lead::text, p_state, n - p_ago); end $$;
create function pg_temp.says(p_lead uuid) returns text language sql as $$
  select coalesce((select sent || ' ' || case when due_at <= n then 'due' else 'later' end from app._agent_follow_ups(n) where lead_id = p_lead), 'none') from (select ((now() at time zone 'America/Toronto')::date + time '12:00') at time zone 'America/Toronto' as n) x $$;

select pg_temp.lead('one', '21 hours') as one, pg_temp.lead('early', '10 hours') as early, pg_temp.lead('two', '45 hours') as two, pg_temp.lead('three', '93 hours') as three, pg_temp.lead('four', '9 days') as four, pg_temp.lead('back', '2 days') as back,
  pg_temp.lead('said', '3 days') as said, pg_temp.lead('over', '3 days', 'lost') as over, pg_temp.lead('person', '30 hours') as person, pg_temp.lead('stuck', '3 days') as stuck \gset
select pg_temp.sent(:'two', '4 days'), pg_temp.sent(:'two', '45 hours'), pg_temp.sent(:'three', '9 days'), pg_temp.sent(:'three', '7 days'), pg_temp.sent(:'four', '15 days'), pg_temp.sent(:'four', '14 days'), pg_temp.sent(:'four', '12 days'),
  pg_temp.sent(:'back', '15 days'), pg_temp.sent(:'back', '14 days'), pg_temp.sent(:'back', '12 days'), pg_temp.sent(:'one', '3 days', 'preview');
insert into app.inbound_email (message_id, from_address, to_address, body, matched, lead_id, created_at) values
  ('<fu1@x.example>', 'back@follow-up-check.example', 'info@x.example', 'More.', 'lead', :'back', :'noon'::timestamptz - interval '3 days'), ('<fu2@x.example>', 'said@follow-up-check.example', 'info@x.example', 'More.', 'lead', :'said', :'noon'::timestamptz - interval '1 day');
insert into app.lead_email_sent (lead_id, subject, body_hash, sent_at) values (:'person', 'x', md5('fu'), :'noon'::timestamptz - interval '30 hours');

select test.eq('a day after our first answer the second message is due', pg_temp.says(:'one'), '1 due');
select test.eq('not before', pg_temp.says(:'early'), '1 later');
select test.eq('then after about two days', pg_temp.says(:'two'), '2 due');
select test.eq('then after about four', pg_temp.says(:'three'), '3 due');
select test.eq('four messages are the end', pg_temp.says(:'four'), 'none');
select test.eq('somebody who wrote since starts again', pg_temp.says(:'back'), '1 due');
select test.eq('somebody who waits for our answer is no follow-up', pg_temp.says(:'said'), 'none');
select test.eq('nor is a closed lead', pg_temp.says(:'over'), 'none');
select test.eq('after an email of a person of ours the agent waits two days', pg_temp.says(:'person'), '1 later');
select pg_temp.lead('two', '45 hours') as again \gset
update app.lead set created_at = created_at + interval '1 day' where id = :'again';
select test.eq('two leads of one person are followed up once, with what both got', pg_temp.says(:'two') || ' ' || pg_temp.says(:'again'), 'none 2 due');
-- another lead of the same person waits for a person of ours: this one waits too
insert into app.todo (title, source) values ('x', 'agent_handback:sales:' || :'two');
select test.eq('nobody is followed up while a person has another lead of theirs', (select count(*) from app._agent_follow_due(:'noon') where lead_id = :'again'), 0::bigint);
update app.todo set done_at = now() where source = 'agent_handback:sales:' || :'two';
select test.eq('and then again', (select count(*) from app._agent_follow_due(:'noon') where lead_id = :'again'), 1::bigint);
-- a game or a form that was never sent does not hide the real question
select pg_temp.lead('stuck', '1 day') as unsent \gset
update app.lead set source = 'unfinished_form', created_at = created_at + interval '2 days' where id = :'unsent';
select test.eq('a form that was never sent hides nothing', pg_temp.says(:'stuck'), '1 due');
select pg_temp.chat('stuck@follow-up-check.example', :'noon'::timestamptz - interval '1 hour');
select test.eq('somebody who wrote in the chat since is no follow-up', pg_temp.says(:'stuck'), 'none');
select test.ok('an agent that tries a fifth time is refused', exists (select 1 from pg_proc where proname in ('_agent_own', '_agent_own_run', '_agent_rule') and prosrc like '%app.\_agent\_follow\_sent(%) >= 4 then%'));
select test.eq('what the agents sent since their last word is counted', app._agent_follow_sent(:'four'), 3);
insert into app.staff (id, email, name, role, active) values (gen_random_uuid(), 'fu.person@example.test', 'Fu Person', 'sales', true) returning id as fu \gset
update app.lead set owner_id = :'fu' where id = :'one';
select test.eq('a lead that a person took is theirs', pg_temp.says(:'one'), 'none');
update app.lead set owner_id = null where id = :'one';

select test.eq('the work list names the message and the lead', (select w.title || ' ' || (w.detail like '%' || :'one' || '%') from app._agent_follow_work('sales', :'noon') w where w.ref like 'lead:' || :'one' || '@%'), 'Follow-up: message 2 of 4 to a lead that did not answer true');
select test.eq('only for the role that writes to leads, and by day', (select count(*) from app._agent_follow_work('finance', :'noon')) + (select count(*) from app._agent_follow_work('sales', :'noon'::timestamptz + interval '9 hours')), 0::bigint);
select test.ok('the agents'' own list has the same work', pg_get_functiondef('app._agent_work(text)'::regprocedure) like '%app.\_agent\_follow\_work(p\_role)%');
-- a run that sent nothing ends the round
insert into app.agent_item (role, source, source_ref, title, status, finished_at) select 'sales', 'routine', ref, 'x', 'done', now() from app._agent_follow_due(:'noon') where lead_id = :'one';
select test.eq('a lead that was looked at is not listed again', (select count(*) from app._agent_follow_due(:'noon') where lead_id = :'one'), 0::bigint);
insert into app.todo (title, source) values ('x', 'agent_handback:sales:' || :'three');
select test.eq('nor one that waits for a person', (select count(*) from app._agent_follow_due(:'noon') where lead_id = :'three'), 0::bigint);
-- late ones are told, once, and the To do closes
select app._agent_follow_watch(:'noon'::timestamptz + interval '4 days'); select app._agent_follow_watch(:'noon'::timestamptz + interval '4 days');
select test.eq('late follow-ups make one To do', (select count(*) from app.todo where source = 'agent_handback:sales:follow_ups_late' and done_at is null), 1::bigint);
-- the round of the agents is silent: the site's own minute tick tells it (0173)
begin;
update app.todo set done_at = now() where source = 'agent_handback:sales:follow_ups_late' and done_at is null;
update app.agent_setting set swept_at = :'noon'::timestamptz + interval '4 days' - interval '5 minutes';
select app.reply_watch(:'noon'::timestamptz + interval '4 days');
select count(*) as tick_early from app.todo where source = 'agent_handback:sales:follow_ups_late' and done_at is null \gset
update app.agent_setting set swept_at = :'noon'::timestamptz + interval '4 days' - interval '1 hour';
select app.reply_watch(:'noon'::timestamptz + interval '4 days'); select app.reply_watch(:'noon'::timestamptz + interval '4 days');
select count(*) as tick_late from app.todo where source = 'agent_handback:sales:follow_ups_late' and done_at is null \gset
rollback;
select test.eq('the minute tick leaves it to the agents while they run, and makes one To do when they are silent', :'tick_early' || ' ' || :'tick_late', '0 1');
update app.lead set status = 'lost' where email like '%@follow-up-check.example';
select app._agent_follow_watch(:'noon'::timestamptz + interval '4 days');
select test.eq('which closes when none is late', (select count(*) from app.todo where source = 'agent_handback:sales:follow_ups_late' and done_at is null and not exists (select 1 from app._agent_follow_due(:'noon'::timestamptz + interval '4 days'))), 0::bigint);

-- an offer: its last day goes with the follow-up, a sale that went on ends them
select pg_temp.lead('sale', '21 hours') as sl \gset
insert into app.sale (code, title, status, lead_id, offer_cents, expires_at, contact, created_at) values ('BB-FUSALE', 'iPhone 13', 'offered', :'sl', 21000, :'noon'::timestamptz + interval '3 days', '{"email":"sale@follow-up-check.example"}', :'noon'::timestamptz - interval '2 days');
select test.ok('an open offer is followed up with its last day', pg_temp.says(:'sl') = '1 due' and app._agent_follow_about(:'sl') like 'Offer BB-FUSALE (sale id %) is open until %');
select test.ok('once: the daily check leaves it out', not exists (select 1 from app._agent_work('sales') w, app.sale s where s.code = 'BB-FUSALE' and w.ref like 'sale:' || s.id || '@%'));
update app.sale set status = 'accepted' where code = 'BB-FUSALE';
update app.sale set created_at = now() - interval '40 days' where code = 'BB-FUSALE';
select test.eq('a sale that goes on is no follow-up', pg_temp.says(:'sl'), 'none');

-- an email on a lead that is open waits for an answer
select staff_id as bot from app.agent_role where role = 'sales' \gset
update app.agent_role set enabled = true where role = 'sales';
insert into app.lead (name, email, message, kind, form, status, first_reply_at, created_at) values ('Mia Mail', 'mia@mail-check.example', 'Do you buy tablets?', 'contact', 'contact', 'contacted', now() - interval '3 days', now() - interval '4 days') returning id as mia \gset
insert into app.lead_note (lead_id, body, kind, author, at) values (:'mia', 'Emailed: Yes.', 'email', :'bot', now() - interval '3 days');
create function pg_temp.mail(p_id text, p_who text, p_ago interval) returns text language plpgsql as $$ declare v jsonb; begin
  v := app.inbound_email_take(jsonb_build_object('message_id', p_id, 'from', p_who || '@mail-check.example', 'to', 'info@mail-check.example', 'subject', 'Re: your message', 'text', 'Which storage do you need?'));
  update app.inbound_email set created_at = now() - p_ago where message_id = p_id; update app.lead_note set at = now() - p_ago where lead_id = (v ->> 'lead_id')::uuid and author is null and at = now(); return v ->> 'matched'; end $$;
create function pg_temp.waits(p_lead uuid) returns text language sql as $$ select coalesce(string_agg(kind, ','), 'nobody') from app._agent_inbox() where ref like p_lead || '@%' $$;
select test.eq('their email is on the lead and an agent answers it', pg_temp.mail('<mc1@x>', 'mia', '30 minutes') || ' ' || pg_temp.waits(:'mia'), 'lead lead_email');
insert into app.lead_note (lead_id, body, kind, author) values (:'mia', 'Emailed: 128GB.', 'email', :'bot');
select test.eq('answered, nobody waits', pg_temp.waits(:'mia'), 'nobody');
update app.lead_note set at = now() - interval '3 days' where lead_id = :'mia' and author is not null;
update app.lead set owner_id = :'fu' where id = :'mia';
update app.inbound_email set created_at = now() - interval '50 minutes' where message_id = '<mc1@x>';
select app._lead_mail_turn();
select test.eq('within the hour it is the colleague''s', pg_temp.waits(:'mia') || ' ' || (select owner_id = :'fu' from app.lead where id = :'mia'), 'nobody true');
select app._lead_mail_turn();
select test.eq('and one To do on their own list says so', (select string_agg(assignee::text, ',') from app.todo where source = 'lead_mail:' || :'mia' and done_at is null), :'fu');
update app.inbound_email set created_at = now() - interval '61 minutes' where message_id = '<mc1@x>';
select test.eq('after an hour an agent takes it', app._lead_mail_turn() || ' ' || pg_temp.waits(:'mia'), '1 lead_email');
select app._lead_mail_turn();
select test.eq('and the next round leaves it there', pg_temp.waits(:'mia'), 'lead_email');
insert into app.agent_item (role, source, source_ref, title, status) select 'sales', 'inbox', ref, 'x', 'running' from app._agent_inbox() where ref like :'mia' || '@%' returning 1;
select app._lead_mail_turn();
select test.ok('while the agent works it stays open', (select owner_id is null from app.lead where id = :'mia'));
update app.agent_item set status = 'done', finished_at = now() where source_ref like :'mia' || '@%';
select app._lead_mail_turn();
select test.ok('the agent looked and had nothing to answer: the To do is done, and does not open again', not exists (select 1 from app.todo where source = 'lead_mail:' || :'mia' and done_at is null));
select test.ok('then the colleague has the lead again', (select owner_id = :'fu' from app.lead where id = :'mia') and app._lead_mail_turn() = 0);
-- the agent found nothing to answer: a later email is a new wait, and one that no agent takes goes back with a To do
update app.agent_item set created_at = now() - interval '55 minutes' where source_ref like :'mia' || '@%';
select pg_temp.mail('<mc2@x>', 'mia', '50 minutes') as mc2 \gset
update app.lead set owner_id = null where id = :'mia';
select test.eq('a later email waits again', (select count(*) from app._agent_inbox() i where i.ref like :'mia' || '@%' and not exists (select 1 from app.agent_item a where a.source_ref = i.ref)), 1::bigint);
update app.lead set owner_id = :'fu' where id = :'mia';
select app._lead_mail_turn(now() + interval '30 minutes'), app._lead_mail_turn(now() + interval '40 minutes');
select test.ok('taken for the agent, and kept there', (select owner_id is null from app.lead where id = :'mia'));
select app._lead_mail_turn(now() + interval '4 hours'), app._lead_mail_turn(now() + interval '5 hours');
select test.eq('no agent took it: the colleague has it, with one To do', (select owner_id = :'fu' from app.lead where id = :'mia')::text || (select count(*) from app.todo where source = 'lead_mail:' || :'mia' and done_at is null), 'true1');
-- an old one that writes again is answered, and one the agent wrote to is no longer called first
insert into app.lead (name, email, phone, message, kind, form, created_at) values ('Back Again', 'back@mail-check.example', '+15550100179', 'Hello?', 'contact', 'contact', now() - interval '9 days') returning id as bck \gset
select test.ok('a call first', (select app._agent_call_first(l) from app.lead l where l.id = :'bck'));
select pg_temp.mail('<mc8@x>', 'back', '20 minutes');
select test.ok('until they write again', (select not app._agent_call_first(l) from app.lead l where l.id = :'bck') and pg_temp.waits(:'bck') <> 'nobody');
-- their answer on another lead of the same person counts
insert into app.lead (name, email, message, kind, form, status, created_at) values ('Mia Mail', 'mia@mail-check.example', 'Older.', 'contact', 'contact', 'contacted', now() - interval '20 days') returning id as mio \gset
select test.ok('it waits', exists (select 1 from app._lead_mail_waits() where lead_id = :'mia'));
insert into app.lead_note (lead_id, body, kind, author) values (:'mio', 'Emailed: 64GB.', 'email', :'fu');
update app.todo set created_at = now() - interval '1 minute' where source = 'lead_mail:' || :'mia';
select app._lead_mail_turn();
select test.ok('a colleague answered on the older lead: nobody waits and the To do is done', not exists (select 1 from app._lead_mail_waits() where lead_id = :'mia') and not exists (select 1 from app.todo where source = 'lead_mail:' || :'mia' and done_at is null));
-- what waited for more than a week is for a person: the first round of the agents writes to nobody about it
insert into app.lead (name, email, phone, message, kind, form, created_at) values ('Old Query', 'old@mail-check.example', '+15550100178', 'Hello?', 'contact', 'contact', now() - interval '8 days') returning id as oldl \gset
select test.eq('an old question with a phone number', pg_temp.waits(:'oldl'), 'nobody');
select pg_temp.mail('<mc9@x>', 'old', '8 days');
select test.eq('and an old email', pg_temp.waits(:'oldl'), 'nobody');
-- a phone number: a person calls first, for three hours
insert into app.lead (name, email, phone, message, kind, form, created_at) values ('Cal Later', 'cal@mail-check.example', '+15550100177', 'Please call me.', 'contact', 'contact', now() - interval '2 hours') returning id as cal \gset
select test.eq('a person calls first', pg_temp.waits(:'cal'), 'nobody');
update app.lead set created_at = now() - interval '4 hours' where id = :'cal';
select test.eq('nobody called for three hours: the agent writes', pg_temp.waits(:'cal') || ' ' || (select detail like '%nobody called yet: answer by email%' from app._agent_inbox() where ref like :'cal' || '@%'), 'lead_contact true');
select set_config('app.staff_id', :'bot', false), set_config('app.staff_role', 'sales', false);
select test.eq('and its email is accepted', app.lead_email_to(:'bot', :'cal'), 'cal@mail-check.example');
insert into app.todo (title, source) values ('Call', 'lead_unanswered:' || :'cal');
select app.lead_email_done(:'bot', :'cal', 'Your message', 'Which device is it?');
select test.ok('the call stays open for a person', (select first_reply_at is null and status = 'contacted' and last_contact_at is not null from app.lead where id = :'cal') and exists (select 1 from app.todo where source = 'lead_unanswered:' || :'cal' and done_at is null));
select set_config('app.staff_id', :'fu', false);
select test.throws('a colleague still calls first', format('select app.lead_email_to(%L, %L)', :'fu', :'cal'));
select set_config('app.staff_id', '', false), set_config('app.staff_role', '', false);
select set_config('app.staff_id', :'fu', false), set_config('app.staff_role', 'sales', false);
select app.lead_note_add(jsonb_build_object('id', :'cal', 'kind', 'call', 'body', 'We spoke.'));
select test.ok('a call closes it', (select first_reply_at is not null from app.lead where id = :'cal') and not exists (select 1 from app.todo where source = 'lead_unanswered:' || :'cal' and done_at is null));
select test.ok('and no agent writes for two hours after it', app._agent_person_has(:'cal'));
select set_config('app.staff_id', '', false), set_config('app.staff_role', '', false);
update app.agent_role set enabled = false where role = 'sales';
update app.lead set status = 'lost' where email like '%@mail-check.example' or email like '%@follow-up-check.example';
