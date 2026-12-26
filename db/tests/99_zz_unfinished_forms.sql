-- A form left unfinished is a lead (REQ-112): a contact typed and not sent waits ten minutes, is one lead with one To do, is never written to by
-- the site, goes into the real request when that comes, and goes when the visitor asks for the least.
select test.suite('unfinished forms');
select test.mk_staff('uf_adm', 'admin'); select test.mk_staff('uf_sal', 'sales');
do $$
declare
  b1 constant uuid := gen_random_uuid(); b2 constant uuid := gen_random_uuid(); b3 constant uuid := gen_random_uuid(); b4 constant uuid := gen_random_uuid();
  l uuid; r jsonb; n bigint;
begin
  perform test.eq('no way to reach them: nothing is kept', app.lead_typed(jsonb_build_object('browser', b1, 'form', 'contact', 'name', 'Una Half')) ->> 'ok', 'false');
  perform app.lead_typed(jsonb_build_object('browser', b1, 'form', 'contact', 'name', 'Una Half', 'email', 'Una.Half@halfway.example.test', 'about', '/contact'));
  perform app.lead_typed(jsonb_build_object('browser', b1, 'form', 'contact', 'name', 'Una Half', 'email', 'una.half@halfway.example.test', 'phone', '+14165550171'));
  perform test.eq('one row for a browser and a form', (select count(*) from app.lead_capture where browser = b1), 1::bigint);
  perform app.lead_follow();
  perform test.eq('no lead while they may still be typing', (select count(*) from app.lead where email = 'una.half@halfway.example.test'), 0::bigint);
  n := app._agent_outbound();
  perform app.lead_follow(now() + interval '11 minutes');
  select id into l from app.lead where email = 'una.half@halfway.example.test';
  perform test.eq('after ten minutes it is a lead', (select source || ' ' || status from app.lead where id = l), 'unfinished_form new');
  perform test.eq('the site writes nothing to them', app._agent_outbound(), n);
  update app.lead set created_at = now() - interval '2 hours' where id = l;
  perform test.ok('it is not late in the list of who waits for an answer', not exists (select 1 from jsonb_array_elements(app.unanswered_list('{}') -> 'rows') x where coalesce(x ->> 'id', x ->> 'ref') = l::text));
  perform test.eq('no agent answers it', (select count(*) from app.agent_role a cross join lateral app._agent_work(a.role) w where w.ref like '%' || l || '%'), 0::bigint);
  perform app.lead_follow(now() + interval '45 minutes'); perform app.lead_follow(now() + interval '50 minutes');
  perform test.eq('one To do for the team', (select count(*) from app.todo where source = 'lead_again:' || l), 1::bigint);
  update app.lead set status = 'contacted', last_contact_at = now() where id = l;
  perform test.eq('contact closes it', (select count(*) from app.todo where source = 'lead_again:' || l and done_at is null), 0::bigint);
  -- the same browser types a different address: another person, and the first one's contact stays as it is
  perform app.lead_typed(jsonb_build_object('browser', b1, 'form', 'contact', 'name', 'Someone Else', 'email', 'someone.else@halfway.example.test'));
  perform test.eq('another person is another row', (select name || coalesce(phone, '') || coalesce(lead_id::text, '') from app.lead_capture where browser = b1 and sent_at is null), 'Someone Else');
  perform test.eq('and the first lead keeps its contact', (select name from app.lead where id = l), 'Una Half');

  -- the form comes in after all, days later
  perform app.lead_typed(jsonb_build_object('browser', b2, 'form', 'contact', 'name', 'Late Sender', 'email', 'late.sender@halfway.example.test'));
  perform app.lead_follow(now() + interval '11 minutes'); perform app.lead_follow(now() + interval '45 minutes');
  select id into l from app.lead where email = 'late.sender@halfway.example.test';
  update app.lead set created_at = now() - interval '3 days' where id = l;
  perform app.lead_capture('{"kind":"contact","name":"Late Sender","email":"late.sender@halfway.example.test","message":"Do you buy a cracked phone?"}');
  perform app.lead_form_done(jsonb_build_object('browser', b2, 'form', 'contact'));
  perform app.lead_follow(now() + interval '60 minutes');
  perform test.eq('one open lead: the request itself', (select string_agg(source, ',') from app.lead where email = 'late.sender@halfway.example.test' and status = 'new'), (select source from app.lead where email = 'late.sender@halfway.example.test' and source <> 'unfinished_form' limit 1));
  perform test.ok('and it is not marked as a repeat', not exists (select 1 from app.lead x where x.email = 'late.sender@halfway.example.test' and x.source <> 'unfinished_form' and to_jsonb(x) ->> 'duplicate_of' is not null));
  perform test.eq('the To do is over', (select count(*) from app.todo where source = 'lead_again:' || l and done_at is null), 0::bigint);

  -- only what is needed: what was typed goes, with its lead and its To do
  perform app.lead_typed(jsonb_build_object('browser', b3, 'form', 'contact', 'name', 'Gone Soon', 'email', 'gone.soon@halfway.example.test'));
  perform app.lead_follow(now() + interval '11 minutes'); perform app.lead_follow(now() + interval '45 minutes');
  select id into l from app.lead where email = 'gone.soon@halfway.example.test';
  perform app.lead_forget(jsonb_build_object('browser', b3));
  perform test.eq('forgotten: the row, the lead and the To do', (select count(*) from app.lead_capture where email = 'gone.soon@halfway.example.test') + (select count(*) from app.lead where id = l) + (select count(*) from app.todo where source = 'lead_again:' || l), 0::bigint);
  -- nothing is kept past 90 days
  perform app.lead_typed(jsonb_build_object('browser', b4, 'form', 'contact', 'name', 'Old Row', 'email', 'old.row@halfway.example.test'));
  perform app.lead_follow(now() + interval '11 minutes');
  update app.lead_capture set typed_at = now() - interval '91 days' where email = 'old.row@halfway.example.test'; update app.lead set created_at = now() - interval '91 days' where email = 'old.row@halfway.example.test';
  perform app.lead_follow();
  perform test.eq('nothing unsent is kept past its days', (select count(*) from app.lead_capture where email = 'old.row@halfway.example.test') + (select count(*) from app.lead where email = 'old.row@halfway.example.test'), 0::bigint);
  -- the switch
  update app.setting set value = '0' where key = 'unfinished_forms_on';
  perform test.eq('switched off, nothing is kept', app.lead_typed(jsonb_build_object('browser', b4, 'form', 'contact', 'email', 'off@halfway.example.test')) ->> 'ok', 'false');
  update app.setting set value = '1' where key = 'unfinished_forms_on';
end $$;
select test.eq('no campaign goes to somebody who sent us nothing', (select count(*) from app.campaign_audience('all') where email like '%@halfway.example.test' and email <> 'late.sender@halfway.example.test'), 0::bigint);

-- the result of a call, in one tap
create function pg_temp.tap(p_who text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', 'staff_do', 'lead_outcome', p || jsonb_build_object('how', 'call')) $$;
insert into app.lead (name, email, phone, kind) values ('Cal Tapper', 'cal.tapper@halfway.example.test', '+14165550172', 'contact');
create temp table cal as select id from app.lead where email = 'cal.tapper@halfway.example.test';
select pg_temp.tap('uf_sal', jsonb_build_object('id', id, 'result', 'no_answer', 'again', '240', 'lost_why', '', 'note', 'Rang out')) from cal;
select test.eq('no answer: contacted, with a day to call again', (select status || ' ' || (last_contact_at is not null) || ' ' || (follow_up_at between now() + interval '239 minutes' and now() + interval '241 minutes') || ' ' || (owner_id = test.id('staff:uf_sal')) from app.lead join cal using (id)), 'contacted true true true');
select app.lead_follow(now() + interval '5 hours');
select test.eq('then a To do opens', (select count(*) from app.todo t, cal where t.done_at is null and t.source = 'lead_again:' || cal.id), 1::bigint);
select pg_temp.tap('uf_sal', jsonb_build_object('id', id, 'result', 'reached', 'again', '', 'lost_why', '', 'note', '')) from cal;
select test.eq('the next call closes it', (select count(*) from app.todo t, cal where t.done_at is null and t.source = 'lead_again:' || cal.id), 0::bigint);
select pg_temp.tap('uf_sal', jsonb_build_object('id', id, 'result', 'lost', 'again', '', 'lost_why', 'no_need', 'note', '')) from cal;
select test.eq('not interested closes the lead', (select status || ' ' || (follow_up_at is null) from app.lead join cal using (id)), 'lost true');
select test.throws('and a tap never opens it again', format($$select pg_temp.tap('uf_sal', '{"id":"%s","result":"reached"}')$$, id), '%closed%') from cal;
select test.throws('only an answer we know', format($$select pg_temp.tap('uf_adm', '{"id":"%s","result":"x"}')$$, (select id from app.lead where email = 'late.sender@halfway.example.test' and status = 'new')), '%came of the call%');

-- a chat answer goes by email only to a visitor who has gone, and once in ten minutes
do $$
declare v_chat uuid; v_token text;
begin
  insert into app.chat (visitor, email, status) values ('chat-away-1', 'left.chat@halfway.example.test', 'waiting') returning id, token into v_chat, v_token;
  insert into app.chat_message (chat_id, sender, body, at) values (v_chat, 'visitor', 'Do you buy a tablet with no box?', now() - interval '5 minutes');
  perform app.chat_view(v_token);
  perform app.chat_reply(jsonb_build_object('id', v_chat, 'body', 'Yes, with or without the box.'));
  perform test.eq('the visitor is still there: no email', (select count(*) from app.notification_outbox where code = 'chat_reply'), 0::bigint);
  update app.chat set visitor_at = now() - interval '3 minutes' where id = v_chat;
  perform app.chat_reply(jsonb_build_object('id', v_chat, 'body', 'You can post it to us for free.')); perform app.chat_reply(jsonb_build_object('id', v_chat, 'body', 'Ask me anything else.'));
  perform test.eq('gone: one email for two quick answers', (select string_agg(to_address || ' ' || (vars ->> 'message'), '; ') from app.notification_outbox where code = 'chat_reply'), 'left.chat@halfway.example.test You can post it to us for free.');
end $$;
