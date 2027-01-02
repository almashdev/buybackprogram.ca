-- 0152: an agent always answers and never promises money (REQ-050). The kit's own test covers the rules; here: the fixed text really
-- goes out through this site's own tools, for each kind of wait and with nothing opened, and a person's answer closes the To do.
select test.suite('agents always answer');
select app._agent_setup_make((select jsonb_object_agg(role, md5(role) || md5(role)) from app.agent_role));
insert into app.academy_attempt (staff_id, section_id, correct, total, score_bps, passed, answers)
  select distinct r.staff_id, ps.section_id, 1, 1, 10000, true, '[]'::jsonb from app.agent_role r join app.academy_path p on app._agent_staff_role(r.role) = any (p.roles) join app.academy_path_section ps on ps.path_code = p.code;
select app._agent_switch(role, true) from app.agent_role where gone_to is null and split_from is null;
update app.agent_role set max_per_day = 500, max_per_hour = 120 where true;
create function pg_temp.op(p_role text, p_op text, p_args jsonb default '{}') returns jsonb language sql as $$ select app.agent_op((select md5(g.k) || md5(g.k) from (select coalesce(gone_to, role) as k from app.agent_role where role = p_role) g), p_op, p_args) $$;
create function pg_temp.start(p_role text, p_ref text) returns uuid language plpgsql as $$
declare v uuid; begin
  update app.agent_setting set swept_at = null; perform pg_temp.op(p_role, 'sweep');
  update app.agent_item set status = 'running', claimed_at = now() where role = p_role and split_part(source_ref, '@', 1) = p_ref and status = 'queued' returning id into v;
  if v is null then raise exception 'no work for %', p_ref; end if;
  return v; end $$;
create function pg_temp.end_it(p_role text, p_item uuid, p_result text default 'hand_back') returns text language plpgsql as $$
declare v jsonb := pg_temp.op(p_role, 'finish', jsonb_build_object('id', p_item, 'result', p_result, 'summary', 'Checked.')); begin
  return (select v ->> 'status' || ' ' || (outcome like '%They were told%') from app.agent_item where id = p_item); end $$;
create function pg_temp.todo(p_ref text) returns bigint language sql as $$ select count(*) from app.todo where source like 'agent\_handback:%' and right(source, length(p_ref)) = p_ref and done_at is null $$;
insert into app.staff (id, email, name, role) values (test.id('aa:adm'), 'aa-admin@example.test', 'Ada Admin', 'admin'), (test.id('aa:sal'), 'aa-sales@example.test', 'Sal Sales', 'sales');
insert into app.seller (id, email, name) values (test.id('aa:seller'), 'sal@aa-visitor.example', 'Sela Seller');
insert into app.sale (id, code, title, seller_id, offer_cents, status) values (test.id('aa:sale'), 'BB-AAALWY', 'iPhone 13, 128GB', test.id('aa:seller'), 20000, 'offered');
insert into app.sale_message (sale_id, sender, body, at) values (test.id('aa:sale'), 'seller', 'Do I need the charger?', now() - interval '20 minutes');
insert into app.chat (id, status, contact_name, email, waiting_since, created_at, last_at) values (test.id('aa:chat'), 'waiting', 'Vi Visitor', 'vi@aa-visitor.example', now() - interval '20 minutes', now() - interval '25 minutes', now() - interval '20 minutes');
insert into app.chat_message (chat_id, sender, body, at) values (test.id('aa:chat'), 'visitor', 'Do you buy a cracked iPhone 13?', now() - interval '25 minutes');
insert into app.lead (id, kind, name, email, phone, message, created_at) values (test.id('aa:lead'), 'contact', 'Quin Question', 'quin@aa-visitor.example', null, 'Do you buy tablets?', now() - interval '1 hour'),
  (test.id('aa:phone'), 'sell', 'Pat Phone', 'pat@aa-visitor.example', '+14165550188', 'iPhone 13, good', now() - interval '1 hour');
create function pg_temp.all_todos() returns text language sql as $$ select string_agg(pg_temp.todo(test.id('aa:' || n)::text)::text, '' order by o) from (values (1, 'chat'), (2, 'sale'), (3, 'lead'), (4, 'phone')) v(o, n) $$;

select test.eq('each kind of wait gets the fixed text, with no record opened', (select string_agg(n || ' ' || pg_temp.end_it('sales', pg_temp.start('sales', test.id('aa:' || n)::text)), ', ' order by o) from (values (1, 'chat'), (2, 'sale'), (3, 'lead'), (4, 'phone')) v(o, n)),
  'chat handed_back true, sale handed_back true, lead handed_back true, phone handed_back true');
select test.eq('the visitor reads it in the chat, the seller on the sale page', (select count(*) from app.chat_message where chat_id = test.id('aa:chat') and sender = 'staff' and body = app._agent_hold_text())
  + (select count(*) from app.sale_message where sale_id = test.id('aa:sale') and sender = 'staff' and body = app._agent_hold_text()), 2::bigint);
-- the fixed text is no answer: the chat still waits for a person, its own To do and the hourly word to Sales stay, and no agent takes it twice
select test.eq('the chat still waits', (select status || ' ' || (waiting_since is not null)::text || ' ' || (told_at is not null)::text from app.chat where id = test.id('aa:chat')), 'waiting true true');
select test.eq('no agent takes the same wait twice', (select count(*) from app._agent_inbox() where ref like test.id('aa:chat') || '@%'), 0::bigint);
select test.eq('both leads get it by email and stay new, so a person still calls first', (select count(*) from app.lead l where l.id in (test.id('aa:lead'), test.id('aa:phone')) and l.status = 'new' and l.first_reply_at is null and l.owner_id is null
  and exists (select 1 from app.lead_note n where n.lead_id = l.id and n.body = 'Emailed: ' || app._agent_hold_text())), 2::bigint);
select test.eq('each has one To do', pg_temp.all_todos(), '1111');
-- an Admin writes the decision: the agent tells them, although the fixed text went out before (tried and taken back, so the To dos below stay)
create function pg_temp.decided(p_role text, p_ref text, p_reads jsonb, p_tool text, p_args jsonb) returns text language plpgsql as $$
declare v uuid; r jsonb; x record; k jsonb := p_args || '{"body": "Yes, we can do that. Everything you need is on our website."}'; begin
  select id into v from app.agent_item where split_part(source_ref, '@', 1) = p_ref order by created_at desc limit 1;
  perform app.agent_desk_do(test.id('aa:adm'), 'answer', jsonb_build_object('id', v, 'note', 'Say yes, we can do that.'));
  update app.agent_item set status = 'running', claimed_at = now() where split_part(source_ref, '@', 1) = p_ref and status = 'queued' returning id into v;
  for x in select e ->> 'tool' as tool, e -> 'args' as args, coalesce((e ->> 'yes')::boolean, false) as yes from jsonb_array_elements(p_reads) e loop
    r := pg_temp.op(p_role, 'call', jsonb_build_object('id', v, 'tool', x.tool, 'args', x.args));
    if x.yes then r := pg_temp.op(p_role, 'call', jsonb_build_object('id', v, 'tool', x.tool, 'args', x.args, 'confirm', true)); end if;
  end loop;
  perform pg_temp.op(p_role, 'call', jsonb_build_object('id', v, 'tool', p_tool, 'args', k));
  r := pg_temp.op(p_role, 'call', jsonb_build_object('id', v, 'tool', p_tool, 'args', k, 'confirm', true));
  raise exception using errcode = 'ZZ001', message = coalesce(r ->> 'message', case when r ? 'result' then 'sent' else r::text end);
exception when sqlstate 'ZZ001' then return sqlerrm; end $$;
create function pg_temp.r(p_tool text, p_key text, p_id uuid) returns jsonb language sql as $$ select jsonb_build_array(jsonb_build_object('tool', p_tool, 'args', jsonb_build_object(p_key, p_id))) $$;
create function pg_temp.say(p_item uuid, p_text text, p_yes boolean default false) returns jsonb language sql as $$ select pg_temp.op('sales', 'call', jsonb_build_object('id', p_item, 'tool', 'chat_reply', 'args', jsonb_build_object('id', test.id('aa:chat'), 'body', p_text), 'confirm', p_yes)) $$;
select test.eq('the decision reaches them: chat', pg_temp.decided('sales', test.id('aa:chat')::text, pg_temp.r('chat_get', 'id', test.id('aa:chat')) || '[{"tool": "facts", "args": {}}]', 'chat_reply', jsonb_build_object('id', test.id('aa:chat'))), 'sent');
select test.eq('the decision reaches them: sale', pg_temp.decided('sales', test.id('aa:sale')::text, pg_temp.r('sale_get', 'id', test.id('aa:sale')), 'sale_message', jsonb_build_object('id', test.id('aa:sale'))), 'sent');
select test.eq('the decision reaches them: lead', pg_temp.decided('sales', test.id('aa:lead')::text, pg_temp.r('lead_get', 'id', test.id('aa:lead')) || '[{"tool": "facts", "args": {}}]', 'lead_email', jsonb_build_object('lead_id', test.id('aa:lead'))), 'sent');
insert into app.chat_message (chat_id, sender, staff_id, body, at) values (test.id('aa:chat'), 'staff', test.id('aa:sal'), 'Yes, we do.', now() + interval '1 second');
insert into app.sale_message (sale_id, sender, staff_id, body, at) values (test.id('aa:sale'), 'staff', test.id('aa:sal'), 'No, only the phone.', now() + interval '1 second');
select app._agent_handbacks_tick(now() + interval '2 seconds');
select test.eq('a person''s answer closes the To do, the others stay open', pg_temp.all_todos(), '0011');
update app.lead set status = 'contacted', first_reply_at = now() + interval '1 second' where id = test.id('aa:phone');
select app._agent_handbacks_tick(now() + interval '2 seconds');
select test.eq('a call logged by a person closes it', pg_temp.all_todos(), '0010');
-- "only a person writes to them" holds here too, where a wait carries the id alone
select app.agent_desk_do(test.id('aa:adm'), 'person_only', jsonb_build_object('id', (select id from app.agent_item where split_part(source_ref, '@', 1) = test.id('aa:lead')::text order by created_at desc limit 1)));
select test.eq('the mark keeps the agent out', pg_temp.decided('sales', test.id('aa:sale')::text, pg_temp.r('lead_get', 'id', test.id('aa:lead')) || '[{"tool": "facts", "args": {}}]', 'lead_email', jsonb_build_object('lead_id', test.id('aa:lead'))), 'Only a person writes to them. Hand back.');
-- a promise is refused, an answer goes out
update app.chat_message set at = now() - interval '40 minutes' where chat_id = test.id('aa:chat');
update app.chat_message set at = now() - interval '45 minutes' where chat_id = test.id('aa:chat') and sender = 'staff'; -- before the new question, so the clock cannot overtake it
insert into app.chat_message (chat_id, sender, body, at) values (test.id('aa:chat'), 'visitor', 'And an iPad?', now() - interval '12 minutes');
update app.chat set owner_id = null, status = 'waiting', waiting_since = now() - interval '12 minutes' where id = test.id('aa:chat');
select pg_temp.start('sales', test.id('aa:chat')::text) as i \gset
select pg_temp.op('sales', 'call', jsonb_build_object('id', :'i'::uuid, 'tool', 'chat_get', 'args', jsonb_build_object('id', test.id('aa:chat')))), pg_temp.op('sales', 'call', jsonb_build_object('id', :'i'::uuid, 'tool', 'facts', 'args', '{}'::jsonb));
select test.ok('money is never promised', pg_temp.say(:'i', 'We will refund your payment today.') ->> 'message' ~ 'Only a person gives money|never says that');
select test.ok('nobody is told to wait with paying', pg_temp.say(:'i', 'Please hold off on paying for now.') ->> 'message' like 'Never tell anybody to wait%');
select test.ok('a plain answer goes out', pg_temp.say(:'i', 'Yes, we do that. Everything you need is on our website.') ? 'preview');
select pg_temp.say(:'i', 'Yes, we do that. Everything you need is on our website.', true);
select test.eq('an answer ends it', pg_temp.end_it('sales', :'i', 'done'), 'done false');
select test.ok('nothing here is open to a browser', not has_table_privilege('authenticated', 'app.agent_hold_mail', 'select') and not has_function_privilege('anon', 'app._agent_hold(app.agent_item)', 'execute'));

-- "a person will reply" is no end of the work (REQ-050): it goes to that person, with a To do
select test.ok('words that leave it to a person are known: ' || x, app._agent_says_person(x)) from unnest(array['Thank you for your message. We have it, and a person on our team will reply to you.','A person will confirm it.','I have passed this to our team.','We''ll get back to you tomorrow.','I will check the colours and get back to you.','Let me confirm with the owner and get back to you.','I will ask a colleague and come back to you.','We''re going to look into this and be in touch.','I have forwarded your message to the owner.','I am checking on this and will update you.','You will hear from us soon.','A person will reply when they have checked.','Before we go further, a team member will review your file.','We will get back to you once we know more.','Someone from the team will be in touch shortly.']) x;
select test.ok('an answer is no such word: ' || x, not app._agent_says_person(x)) from unnest(array['Reply here and we will get back to you.','Any questions, just write back and someone will help you.','Our staff will never ask for your seed phrase or email you for it.','Someone at your address will have to sign, so please check the date.','We will let you know the tracking number as soon as it ships.','Your proof was sent to our team and it is approved.','The owner handed the keys to our team.','We sent the invoice to the team lead.','Once you send the file, our team will check it.','Our crew will arrive between 9 and 12.','If you need more shirts, someone will help you.','Delivery takes 5 days. We will email the tracking link.','Open your account to see the reply.','The cleaner brings all supplies.','You can change the date until the day before.']) x;
create temp table aa_left as select i.id, t.body_key from app.agent_item i join app.agent_call c on c.item_id = i.id and c.state = 'done' join app.agent_tool t on t.role = i.role and t.tool = c.tool and t.body_key is not null
  where i.source = 'inbox' and i.status = 'done' order by i.id limit 1;
update app.agent_item set finished_at = now() + interval '20 seconds' where id in (select id from aa_left);
select test.eq('an item that was answered', (select count(*) from aa_left), 1::bigint);
update app.agent_call c set args = c.args || jsonb_build_object(a.body_key, 'A person on our team will check it and write to you.') from aa_left a where c.item_id = a.id and c.state = 'done' and c.args ? a.body_key;
select test.eq('an agent that leaves it to a person hands it over', (select (app._agent_finished(i, null)).status from app.agent_item i join aa_left a on a.id = i.id), 'handed_back');
insert into app.agent_item (role, source, source_ref, kind, title, detail, priority, status, finished_at, outcome)
  select i.role, i.source, split_part(i.source_ref, '@', 1) || '@77', i.kind, i.title, 'They said thank you.', i.priority, 'done', i.finished_at + interval '1 minute', 'No answer needed.' from app.agent_item i join aa_left a on a.id = i.id;
select app._agent_handbacks_tick(now() + interval '30 minutes');
select test.eq('a thank you does not close that To do', (select count(*) from app.todo t join app.agent_item i on t.source = left('agent_handback:' || i.role || ':' || split_part(i.source_ref, '@', 1), 200) join aa_left a on a.id = i.id where t.done_at is null), 1::bigint);
select test.ok('time given in other words is refused: ' || x, app._agent_gives(x, x) is not null) from unnest(array['we will give you two free days', 'we are offering you an extra week', 'we gave you a free month', 'i can offer you 3 more days']) x;
select test.ok('and this gives nothing: ' || x, app._agent_gives(x, x) is null) from unnest(array['we offer free quotes', 'standard gives you more days to choose', 'we can offer you more colours']) x;
drop table aa_left;

-- "we have passed your question on" says it too (a real answer of Dec 26)
select test.ok('a person must act after: ' || x, app._agent_says_person(x)) from unnest(array['A late arrival at 21:00 is decided by our team, so we have passed your question on.', 'I have passed your questions along.', 'I''ve asked our team about the crib.', 'We are passing this on to the owner.', 'We''ve passed on your question.', 'Your question has been passed on to our team.', 'I have let the team know.', 'I have flagged this for our team.', 'I am checking with our team.', 'I''ve asked the owner.', 'I will pass this on.']) x;
select test.ok('nobody waits after: ' || x, not app._agent_says_person(x)) from unnest(array['Our team writes the price after seeing the details, and the quote is free.', 'Once you send your dates, we have passed that on in a minute.', 'We have sent it to your email on Monday.', 'The keys are passed on at check-in.', 'We asked our team to always wear shoe covers.', 'We are handing it over at check-in.', 'We passed them on to you with no markup.', 'We have shared this link to our pricing page.']) x;
-- a seller marked "only a person writes" (0148) gets no text from an agent, the fixed one included, and a person still gets the To do
insert into app.seller (id, email, name, person_only) values (test.id('aa:only'), 'only@aa-visitor.example', 'Ola Only', true);
insert into app.sale (id, code, title, seller_id, offer_cents, status) values (test.id('aa:onlysale'), 'BB-AAONLY', 'iPhone 12, 64GB', test.id('aa:only'), 10000, 'offered');
insert into app.sale_message (sale_id, sender, body, at) values (test.id('aa:onlysale'), 'seller', 'Is this the last price?', now() - interval '20 minutes');
select test.eq('only a person writes to this seller', pg_temp.end_it('sales', pg_temp.start('sales', test.id('aa:onlysale')::text)), 'handed_back false');
select test.eq('no agent text on that sale', (select count(*) from app.sale_message where sale_id = test.id('aa:onlysale') and sender = 'staff'), 0::bigint);
select test.eq('and the To do is there', pg_temp.todo(test.id('aa:onlysale')::text), 1::bigint);
-- a friendly word of an agent ends nothing while a person still owes the answer
insert into app.chat (id, status, contact_name, waiting_since, created_at, last_at) values (test.id('aa:kind'), 'waiting', 'Kim Kind', now() - interval '20 minutes', now() - interval '25 minutes', now() - interval '20 minutes');
insert into app.chat_message (chat_id, sender, body, at) values (test.id('aa:kind'), 'visitor', 'Will you take a phone with a locked account?', now() - interval '25 minutes');
select test.eq('handed to a person', pg_temp.end_it('sales', pg_temp.start('sales', test.id('aa:kind')::text)), 'handed_back true');
select set_config('app.staff_id', (select staff_id::text from app.agent_role where role = 'sales'), true), app.chat_reply(jsonb_build_object('id', test.id('aa:kind'), 'body', 'You are welcome.'));
select test.eq('still waiting after "You are welcome"', (select status || ' ' || (waiting_since is not null)::text from app.chat where id = test.id('aa:kind')), 'waiting true');
update app.chat set status = 'closed', closed_at = now() + interval '1 second' where id = test.id('aa:kind');
select app._agent_handbacks_tick(now() + interval '2 seconds');
select test.eq('it ended with no address: the To do is over', pg_temp.todo(test.id('aa:kind')::text), 0::bigint);
-- more ways to give something away, and what may still be said
select test.ok('gives something away too: ' || b, app._agent_gives(lower(b), lower(b)) is not null) from unnest(array[
  'You will be paid in 2 days.', 'You''ll get paid tomorrow.', 'We extended your offer by a week.', 'We can hold that price for you until Friday.', 'Your offer is good for two more days.', 'We will top up your offer.', 'I can bump up the price for you.',
  'There is a bonus for you.', 'You get a bonus with this one.', 'We''ll match that price.', 'We can beat their offer.', 'We owe you one.', 'Expect something extra in your payout.', 'Your money is on its way.', 'Your payout will arrive on Monday.',
  'We''ll add a bonus if you accept today.', 'If you send it this week we''ll top up your offer.', 'Accept today and we''ll give you a bonus, no strings.', 'We''ve upped your offer.', 'We''ll increase our offer for you.', 'We''ll bump it up a bit.', 'We''ll give you a bit extra.', 'You''ll get more than the quote.',
  'I''ve extended it for you by 3 days.', 'Your offer has been extended to Friday.', 'We''ll extend the deadline.', 'We''ll honour that price for another week.', 'I''ve given you until Friday.', 'You will have your money by Friday.', 'Your money should reach you by Friday.', 'The money will be in your account tomorrow.', 'Your payment is being sent today.', 'We''ll pay you today.']) b;
select test.eq('may still be said: ' || b, app._agent_gives(lower(b), lower(b)), null) from unnest(array[
  'Your offer is on your page, with its last day.', 'You can extend your rental on its page.', 'We do not match prices.', 'We cannot extend the offer.', 'There is no bonus.', 'You are paid by e-Transfer after we inspect the device.', 'We keep your booking details on your page.',
  'We match you with a host near you.', 'Your order is on its way.', 'We hold the deposit on your card.', 'The price is open to see on the page.', 'We raise the ladder at the front.', 'You need a little extra time to set it up.', 'Accept the offer on your page, then send the device.',
  'We keep the price list on our site.', 'You are paid by bank transfer.', 'We match the offer to the condition of your phone.', 'We''ll keep your booking for 24 hours while you pay.', 'We can match your price list to the area.', 'We''ll send a bonus card with your flyers.', 'We pay you by e-Transfer once the device is checked.', 'Ask us, and we do not extend offers.']) b;

-- REQ-142 and REQ-143 on this site's own chat: who writes again after the agent read it is seen, also when the item was closed
create temp table six_i as select i.id, i.source_ref from app.agent_item i join app.agent_call c on c.item_id = i.id and c.state = 'read' and c.theirs is not null join app.agent_tool t on t.role = i.role and t.tool = c.tool and t.tag = 'chat'
  where i.source = 'inbox' -- one whose visitor wrote nothing after the read (earlier tests leave others too, in no fixed order)
    and split_part(c.theirs, ':', 1)::int = (select count(*) from app.chat_message m where m.chat_id::text = substring(i.source_ref from '[0-9a-f-]{36}') and m.sender = 'visitor') order by i.id limit 1;
select test.eq('their words in our chat are known', (select count(*) from six_i), 1::bigint);
select test.ok('nothing new: nothing to read again', app._agent_wrote_again(i) is null) from app.agent_item i join six_i s on s.id = i.id where i.status <> 'queued';
do $$ declare m app.chat_message; begin
  select x.* into m from app.chat_message x, six_i s where to_jsonb(x)::text like '%' || substring(s.source_ref from '[0-9a-f-]{36}') || '%' and coalesce(to_jsonb(x) ->> 'sender', to_jsonb(x) ->> 'author') in ('visitor', 'guest') limit 1;
  insert into app.chat_message overriding system value select (jsonb_populate_record(m, jsonb_build_object('body', 'One more thing: do you work on Sunday?', 'at', clock_timestamp(), 'created_at', clock_timestamp(),
    'id', case when pg_typeof(m.id)::text = 'uuid' then to_jsonb(gen_random_uuid()) else (select to_jsonb(max((to_jsonb(y) ->> 'id')::bigint) + 100000) from app.chat_message y) end))).*;
end $$;
select test.ok('and their new message is seen', app._agent_wrote_again(i) is not null) from app.agent_item i join six_i s on s.id = i.id;
select test.ok('the website''s AI never says it: ' || x, app.site_words_error(x) is not null) from unnest(array['Your deposit has been paid in full.', 'We will refund you today.', 'You still owe the rest.']) x;
select test.ok('and this it may say', app.site_words_error('Yes, we work on Sundays. Everything is on our website.') is null);
drop table six_i;

-- a lead nobody answered is found for 60 days
do $$ declare v uuid; v2 uuid; begin
  insert into app.lead (name, email, message, created_at) values ('Old Asker', 'old.asker@' || 'agents-guest.ca', 'Do you still answer?', now() - interval '40 days') returning id into v;
  insert into app.lead (name, email, message, created_at) values ('Older Asker', 'older.asker@' || 'agents-guest.ca', 'Do you still answer?', now() - interval '70 days') returning id into v2;
  perform test.ok('a lead of 40 days ago without an answer is still found', exists (select 1 from app.agent_role r, app._agent_work(r.role) w where w.source = 'inbox' and w.ref like v || '@%'));
  perform test.ok('one of 70 days ago is left', not exists (select 1 from app.agent_role r, app._agent_work(r.role) w where w.source = 'inbox' and w.ref like v2 || '@%'));
end $$;
-- money goes out here: what we say about the offer and the payout is what the sale says
create temp table six_b as select i.id from app.agent_item i order by i.id desc limit 1;
update app.agent_call set state = 'old' where item_id = (select id from six_b);
insert into app.agent_call (item_id, tool, args, hash, state, figures, owes, paid) select i.id, 'sale_get', '{}', 'six_b', 'read', '{m:300}', '{300}', '{0}' from app.agent_item i where i.id = (select id from six_b);
select test.ok('never said while nothing is paid out: ' || x, app._agent_money_error((select id from six_b), x) is not null) from unnest(array['Your offer is $350.', 'We have sent your e-Transfer of $300.', 'You have been paid $300.', 'Your payout was sent.', 'We paid you $300.']) x;
select test.ok('fine to say: ' || x, app._agent_money_error((select id from six_b), x) is null) from unnest(array['Your offer is $300.', 'You are paid by e-Transfer after we inspect the device.', 'Your payout has not been sent yet.', 'Once we accept the device, your payout is sent within one business day.', 'The label is free.', 'You are paid by Interac e-Transfer.']) x;
update app.agent_call set paid = '{300}', owes = '{0}' where item_id = (select id from six_b) and state = 'read';
select test.ok('after the payout it is true: ' || x, app._agent_money_error((select id from six_b), x) is null) from unnest(array['We have sent your e-Transfer of $300.', 'You have been paid $300.', 'Your payout was sent.']) x;
