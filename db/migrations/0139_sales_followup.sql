-- 0139 A form left unfinished is a lead, and the result of a call in one tap (almash REQ-112). See docs/changes/2026-12-26-0139_sales_followup.md.
-- locks-ok: the locks last milliseconds: new columns without a rewrite, and one new row of legal text.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;

-- ---------------------------------------------------------------- a form left unfinished
alter table app.lead add column follow_up_at timestamptz;
create index lead_follow_up on app.lead (follow_up_at) where follow_up_at is not null;
create table app.lead_capture (
  id         uuid primary key default gen_random_uuid(),
  browser    uuid not null,
  form       text not null check (form ~ '^[a-z][a-z0-9_]{1,39}$'),
  about      text check (length(about) <= 200),
  name       text check (length(name) <= 80),
  email      text check (email ~ '^[^@[:space:]]+@[^@[:space:]]+$' and length(email) <= 254),
  phone      text check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  visitor    text,                             -- the daily key of an address, for the limits only
  lead_id    uuid references app.lead (id) on delete cascade,
  made       boolean not null default false,   -- this row made that lead; another browser's contact only joined it
  retired    boolean not null default false,   -- closed because another person used the form or the lead was over: never sent
  created_at timestamptz not null default now(),
  typed_at   timestamptz not null default now(),
  sent_at    timestamptz,
  check (email is not null or phone is not null)
);
create unique index lead_capture_open on app.lead_capture (browser, form) where sent_at is null;
create index lead_capture_waiting on app.lead_capture (typed_at) where sent_at is null;
create index lead_capture_lead on app.lead_capture (lead_id);
alter table app.lead_capture enable row level security;
revoke all on app.lead_capture from public, anon, authenticated;

-- what staff read as the name of a form
create function app.lead_form_name(p_form text) returns text language sql immutable set search_path = app, pg_temp as $$
  select case p_form when 'sell' then 'sell form' when 'bulk' then 'business form' when 'contact' then 'contact form' when 'ask_us' then 'price question' when 'buy' then 'shop form' else 'form' end $$;
create function app.lead_say(p_lead uuid, p_text text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into app.lead_note (lead_id, body, kind) values (p_lead, left(p_text, 2000), 'status');
  perform app.live_bump(array['leads']);
end $$;
-- the one follow-up To do of a lead; no title closes it. The title may name the person, so it goes when the lead goes
create function app.lead_todo(p_lead uuid, p_title text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.todo set done_at = now() where source = 'lead_again:' || p_lead and done_at is null;
  if not exists (select 1 from app.lead where id = p_lead) then delete from app.todo where source = 'lead_again:' || p_lead; return; end if;
  if p_title is not null then insert into app.todo (title, kind, role, url, source, priority) values (p_title, 'lead', 'sales', '/staff/leads/' || p_lead, 'lead_again:' || p_lead, 2); end if;
end $$;
-- did this person write to us since, in any way?
create function app.lead_sent_since(p_email text, p_phone text, p_since timestamptz) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.lead l where l.source <> 'unfinished_form' and l.kind not in ('game', 'call') and l.created_at >= p_since and (lower(l.email) = lower(p_email) or (p_phone is not null and right(regexp_replace(coalesce(l.phone, ''), '\D', '', 'g'), 10) = right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10)))) $$;
-- somebody who told us to stop writing is never a lead of ours for an unsent form
create function app.lead_quiet(p_email text, p_phone text) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select app._agent_opted_out(p_email, p_phone) $$;
-- the open lead of this person gets a line; else a new lead, which staff see at once and which opens a To do after half an hour
create function app.lead_open(p app.lead_capture) returns uuid language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid; p_email text := p.email; p_phone text := p.phone;
begin
  select l.id into v from app.lead l where l.status in ('new', 'contacted', 'qualified', 'quoted') and l.kind not in ('game', 'call') and (lower(l.email) = lower(p_email) or (p_phone is not null and right(regexp_replace(coalesce(l.phone, ''), '\D', '', 'g'), 10) = right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10))) order by l.created_at desc limit 1;
  if v is not null then
    perform app.lead_say(v, 'Began the ' || app.lead_form_name(p.form) || ' and did not send it.');
    return v;
  end if;
  insert into app.lead (name, email, phone, source, path, kind, brand_id, unassigned_alerted_at, next_step, follow_up_at)
  values (p.name, p.email, p.phone, 'unfinished_form', p.about, 'unfinished', 'buyback', now(), 'Contact them once and offer to finish the form', now() + interval '30 minutes') returning id into v;
  perform app.lead_say(v, 'Left a contact in the ' || app.lead_form_name(p.form) || coalesce(' on ' || p.about, '') || ' and did not send it.');
  return v;
end $$;
-- they sent it after all, or wrote another way: the unfinished lead goes into the newer one, unless somebody works on it already
create function app.lead_form_sent(p_lead uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare o app.lead; v_into uuid; p_email text; p_phone text;
begin
  select * into o from app.lead where id = p_lead for update;
  if o.source is distinct from 'unfinished_form' then return; end if;
  p_email := o.email; p_phone := o.phone;
  select l.id into v_into from app.lead l where l.id <> o.id and l.source <> 'unfinished_form' and l.kind not in ('game', 'call') and l.status in ('new', 'contacted', 'qualified', 'quoted') and (lower(l.email) = lower(p_email) or (p_phone is not null and right(regexp_replace(coalesce(l.phone, ''), '\D', '', 'g'), 10) = right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10))) order by l.created_at desc limit 1;
  perform app.lead_say(o.id, 'They wrote to us after all.');
  if o.status <> 'new' or o.last_contact_at is not null then return; end if;
  update app.lead set duplicate_of = null where id = v_into and duplicate_of = o.id;
  update app.lead set status = 'lost', merged_into = v_into, duplicate_of = null, outcome_reason = 'They sent the form after all', closed_at = now(), updated_at = now() where id = o.id;
  perform app.lead_todo(o.id, null);
end $$;

-- what a person left in a form, as soon as they leave the field. One open row for each browser and form.
create function app.lead_typed(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare
  v_browser uuid := (p ->> 'browser')::uuid; c app.lead_capture; o app.lead_capture; v_other boolean := false; v_over boolean := false; v_saved boolean := false;
  v_name text := left(nullif(p ->> 'name', ''), 80); v_email text := lower(nullif(p ->> 'email', '')); v_phone text := nullif(p ->> 'phone', '');
begin
  if app.setting_num('unfinished_forms_on', 1) <> 1 then return jsonb_build_object('ok', false); end if;
  if v_email !~ '^[ -~]+$' then v_email := null; end if;   -- an address no mail server of ours can use
  if v_email is null and v_phone is null then return jsonb_build_object('ok', false); end if;
  -- another email, or another phone with no email that matches: another person, whose contact never mixes with the one before.
  -- The first one's row stands with its lead. A lead that is over is not opened again either: a new row starts.
  select * into o from app.lead_capture where browser = v_browser and form = p ->> 'form' and sent_at is null for update;
  if o.id is not null then
    v_other := case when v_email is not null and o.email is not null then v_email <> o.email else coalesce(v_phone <> o.phone, false) end;
    v_over := exists (select 1 from app.lead l where l.id = o.lead_id and l.status not in ('new', 'contacted', 'qualified', 'quoted'));
    if o.lead_id is not null and (v_other or v_over) then update app.lead_capture set sent_at = now(), retired = true where id = o.id; o := null; v_other := false; end if;
  end if;
  -- a new row: at most ten a day from one address and 300 a day in all, so nobody fills the list of leads
  if o.id is null and not ((nullif(p ->> 'visitor', '') is null or app.rate_check('lead_new:' || (p ->> 'visitor'), 10, '1 day')) and app.rate_check('lead_new', 300, '1 day')) then
    return jsonb_build_object('ok', false);
  end if;
  insert into app.lead_capture as t (browser, form, about, name, email, phone, visitor) values (v_browser, p ->> 'form', left(p ->> 'about', 200), v_name, v_email, v_phone, p ->> 'visitor')
  on conflict (browser, form) where sent_at is null do update set about = coalesce(excluded.about, t.about),
    name = case when v_other then excluded.name else coalesce(excluded.name, t.name) end, email = case when v_other then excluded.email else coalesce(excluded.email, t.email) end,
    phone = case when v_other then excluded.phone else coalesce(excluded.phone, t.phone) end, created_at = case when v_other then now() else t.created_at end, typed_at = now()
  returning * into c;
  -- already a lead: a corrected or added contact goes on it only when this browser alone made it and nobody has used the old one.
  -- Else it is a note: anyone can type the number or address of somebody else.
  if c.lead_id is not null then
    if c.made and not exists (select 1 from app.lead_capture x where x.lead_id = c.lead_id and x.browser <> v_browser) then
      update app.lead ld set name = coalesce(c.name, ld.name), email = coalesce(c.email, ld.email), phone = coalesce(c.phone, ld.phone) where ld.id = c.lead_id and ld.source = 'unfinished_form' and ld.status = 'new' and not (ld.last_contact_at is not null);
      v_saved := found;
    end if;
    if not v_saved and (c.email, c.phone) is distinct from (o.email, o.phone) then perform app.lead_say(c.lead_id, 'Typed in the ' || app.lead_form_name(c.form) || ' since, and not checked: ' || concat_ws(', ', c.name, c.email, c.phone) || '.'); end if;
  end if;
  return jsonb_build_object('ok', true);
end $$;
-- the form went through: nobody follows up on it any more. A lead that another browser made, or left a contact on, stands.
create function app.lead_form_done(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.lead_capture;
begin
  update app.lead_capture set sent_at = now() where browser = (p ->> 'browser')::uuid and form = p ->> 'form' and sent_at is null returning * into c;
  if c.made and not exists (select 1 from app.lead_capture y where y.lead_id = c.lead_id and y.browser <> c.browser and y.sent_at is null) then perform app.lead_form_sent(c.lead_id); end if;
  return jsonb_build_object('ok', c.id is not null);
end $$;
-- the visitor chose the least: what this browser typed and did not send is deleted, and the lead that it alone made and nobody contacted
create function app.lead_forget(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_leads uuid[]; v_lead uuid;
begin
  with gone as (delete from app.lead_capture where browser = (p ->> 'browser')::uuid and (sent_at is null or retired) returning lead_id, made) select array_agg(distinct lead_id) into v_leads from gone where made;
  for v_lead in delete from app.lead o where o.id = any(v_leads) and o.source = 'unfinished_form' and o.status = 'new' and not o.last_contact_at is not null and not exists (select 1 from app.lead_capture y where y.lead_id = o.id and not y.retired and (y.sent_at is null or y.made or y.browser = (p ->> 'browser')::uuid)) returning o.id loop
    perform app.lead_todo(v_lead, null);
  end loop;
  return jsonb_build_object('ok', true);
end $$;
-- a person's data is erased: what they typed and never sent goes too, with the leads made of it
create function app.lead_erase(p_email text, p_phone text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v_lead uuid;
begin
  if length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) < 10 then p_phone := null; end if;   -- half a number would match everybody without one
  delete from app.lead_capture l where (lower(l.email) = lower(p_email) or (p_phone is not null and right(regexp_replace(coalesce(l.phone, ''), '\D', '', 'g'), 10) = right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10)));
  for v_lead in delete from app.lead l where l.source = 'unfinished_form' and (lower(l.email) = lower(p_email) or (p_phone is not null and right(regexp_replace(coalesce(l.phone, ''), '\D', '', 'g'), 10) = right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10))) returning l.id loop
    perform app.lead_todo(v_lead, null);
  end loop;
end $$;
-- The job, every five minutes. It sends nothing: a person writes or calls.
create function app.lead_follow(p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.lead_capture; r record; v uuid; n_new integer := 0; n_todo integer := 0;
begin
  perform pg_advisory_xact_lock(hashtextextended('app.lead_follow', 0));
  -- 1. typed, left alone for ten minutes and not sent: a lead, unless the person wrote another way (a late save after "sent" counts)
  for c in select * from app.lead_capture where sent_at is null and lead_id is null and typed_at < p_now - interval '10 minutes' order by typed_at limit 200 for update skip locked loop
    begin   -- one row the rules refuse never stops the others
      if app.lead_quiet(c.email, c.phone) or app.lead_sent_since(c.email, c.phone, c.created_at - interval '10 minutes') then update app.lead_capture set sent_at = p_now where id = c.id; continue; end if;
      v := app.lead_open(c);
      update app.lead_capture t set lead_id = v, made = exists (select 1 from app.lead l where l.id = v and l.source = 'unfinished_form' and l.created_at = now()) and not exists (select 1 from app.lead_capture x where x.lead_id = v and x.made) where t.id = c.id; n_new := n_new + 1;
    exception when others then
      raise warning 'lead_follow: a typed form was left out (%)', sqlstate;
      update app.lead_capture set sent_at = p_now where id = c.id;
    end;
  end loop;
  -- 2. an unfinished form of a person who wrote another way since goes into the newer lead
  for r in select o.id from app.lead o where o.source = 'unfinished_form' and o.status = 'new' and not o.last_contact_at is not null and app.lead_sent_since(o.email, o.phone, o.created_at) loop perform app.lead_form_sent(r.id); end loop;
  -- 3. the follow-up is due: one open To do
  for r in update app.lead o set follow_up_at = null where o.follow_up_at <= p_now and o.status in ('new', 'contacted', 'qualified', 'quoted') returning o.id, o.source, coalesce(o.name, o.phone, o.email::text, 'no name') as who, o.last_contact_at is not null as again loop
    perform app.lead_todo(r.id, left(case when r.again then 'Contact this lead again: ' else 'Help them finish the form: ' end || r.who, 160)); n_todo := n_todo + 1;
  end loop;
  -- 4. nothing typed is kept longer than 90 days, nor a lead made of it that nobody contacted
  delete from app.lead_capture where typed_at < p_now - interval '90 days';
  for r in delete from app.lead o where o.source = 'unfinished_form' and o.created_at < p_now - interval '90 days' and not o.last_contact_at is not null and o.status not in ('contacted', 'qualified', 'quoted', 'won') and not exists (select 1 from app.lead_capture y where y.lead_id = o.id) returning o.id loop perform app.lead_todo(r.id, null); end loop;
  return jsonb_build_object('new', n_new, 'todos', n_todo);
end $$;
-- the To do is done when somebody made contact, or the lead is over
create function app.lead_todo_over() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if app._agent_undoing('app.lead', new.id::text) then return new; end if;   -- an Admin puts a change back: its day and its To do come back with it
  new.follow_up_at := null; perform app.lead_todo(new.id, null); return new;
end $$;
create trigger lead_todo_over before update of status, last_contact_at on app.lead for each row when (new.status is distinct from old.status or new.last_contact_at is distinct from old.last_contact_at) execute function app.lead_todo_over();
-- an undo of what an agent did is a line on the lead's history
create or replace function app._agent_undone(p_staff uuid, p_table text, p_id text, p_text text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if p_table = 'app.lead' then
    perform app.lead_say(p_id::uuid, p_text);
  end if;
end $$;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('lead_form_name', 'lead_say', 'lead_todo', 'lead_sent_since', 'lead_open', 'lead_form_sent', 'lead_typed', 'lead_form_done', 'lead_forget', 'lead_follow', 'lead_todo_over', 'lead_quiet', 'lead_erase') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
  grant execute on function app.lead_typed(jsonb), app.lead_form_done(jsonb), app.lead_forget(jsonb), app.lead_follow(timestamptz) to service_role;
end $$;

-- ---------------------------------------------------------------- what the rest of the site does with it
alter table app.lead drop constraint lead_kind_check;
alter table app.lead add constraint lead_kind_check check (kind in ('sell', 'bulk', 'contact', 'ask_us', 'call', 'buy', 'game', 'chat', 'partner', 'callback', 'unfinished'));
insert into app.setting (key, value, label, grp) values ('unfinished_forms_on', '1', 'Keep the contact a visitor typed in a form they did not send, as a lead (1 on, 0 off)', 'leads');
-- nobody asked us anything yet: no answer is late, no marketing email goes out and no other system gets the contact
select pg_temp.patch_fn('app.unanswered_list(jsonb)'::regprocedure, $o$from app.lead l where l.status = 'new' and l.first_reply_at is null$o$, $n$from app.lead l where l.status = 'new' and l.first_reply_at is null and l.source <> 'unfinished_form'$n$);
select pg_temp.patch_fn('app.campaign_audience(text)'::regprocedure, $o$from app.lead l where l.email is not null$o$, $n$from app.lead l where l.source <> 'unfinished_form' and l.email is not null$n$);
select pg_temp.patch_fn('app.crm_take(integer)'::regprocedure, $o$and l.status <> 'spam'$o$, $n$and l.status <> 'spam' and l.source <> 'unfinished_form'$n$);
select pg_temp.patch_fn('app.lead_extras(jsonb)'::regprocedure, $o$select jsonb_build_object('watching',$o$, $n$select jsonb_build_object('follow_up_at', l.follow_up_at, 'hot', nullif(regexp_replace(app.hot_reasons(l.visitor, 0), '^Score 0(: )?', ''), ''), 'watching',$n$);

-- ---------------------------------------------------------------- the result of a call, in one tap
create function app.lead_outcome(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead; v_said text := case p ->> 'result' when 'reached' then 'We talked' when 'no_answer' then 'No answer' when 'left_message' then 'Left a message' when 'later' then 'They asked us to call later' when 'lost' then 'Not interested' end;
  v_again integer := nullif(p ->> 'again', '')::integer;
begin
  select * into l from app.lead where id = (p ->> 'id')::uuid for update;
  if l.id is null or not app.lead_visible(l.owner_id, l.status) then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  if l.status not in ('new', 'contacted', 'qualified', 'quoted') then raise exception 'This lead is closed. Open it again first.' using errcode = 'P0001'; end if;
  if v_said is null then raise exception 'Say what came of the call.' using errcode = 'P0001'; end if;
  if v_again is not null and v_again not between 5 and 129600 then raise exception 'Choose a time within 90 days.' using errcode = 'P0001'; end if;
  perform app.lead_note_add(jsonb_build_object('id', l.id, 'kind', 'call', 'body', left(v_said || '.' || coalesce(E'\n' || nullif(btrim(p ->> 'note'), ''), ''), 2000)));
  if p ->> 'result' = 'lost' then perform app.lead_set_status(jsonb_build_object('id', l.id, 'status', 'lost', 'reason', 'Not interested'));
  elsif v_again is not null then update app.lead set follow_up_at = now() + make_interval(mins => v_again), next_step = 'Call them again' where id = l.id; end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function app.lead_outcome(jsonb) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$when 'staff_do:lead_note_add' then$o$, $n$when 'staff_do:lead_outcome' then return app.lead_outcome(p);
    when 'staff_do:lead_note_add' then$n$);

-- ---------------------------------------------------------------- the privacy policy says it: a new version, earlier ones stay on record (an Admin approves it in Settings)
do $$
declare v app.legal_text;
begin
  select * into v from app.legal_text where code = 'privacy' order by version desc limit 1;
  if v.code is null or position($o$and any message or photos you add to a form.$o$ in v.body_md) = 0 then raise exception 'the privacy policy is not the text this migration changes'; end if;
  insert into app.legal_text (code, version, title, body_md) values (v.code, v.version + 1, v.title, replace(v.body_md, $o$and any message or photos you add to a form.$o$, $n$and any message or photos you add to a form.
- **What you typed and did not send.** If you leave your email address or phone number in one of our forms and go without sending it, we keep your name, that contact, the name of the form and its page for up to 90 days, so a person can offer to help you finish. We keep nothing else you typed, and it adds you to no mailing list. We do not do this if you chose only what is needed in the cookie notice, or if your browser sends Global Privacy Control. Ask us and we delete it.$n$));
end $$;
-- while the page shows an earlier version, nothing unsent is kept
create function app.unsent_told() returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(app.public_legal('privacy')->>'body_md' like '%What you typed and did not send%', false) $$;
revoke all on function app.unsent_told() from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.lead_typed(jsonb)'::regprocedure, 'if app.setting_num(''unfinished_forms_on'', 1) <> 1 then', 'if app.setting_num(''unfinished_forms_on'', 1) <> 1 or not app.unsent_told() then');

-- ---------------------------------------------------------------- a later chat answer goes by email to a visitor who left
alter table app.chat add column visitor_at timestamptz;   -- the chat was last on their screen
insert into app.notification_type (code, audience, category, label, notice_title, notice_body, notice_link) values ('chat_reply', 'seller', 'transactional', 'A reply to your chat', 'We answered your chat', 'The answer is in your email.', '/account');
create or replace function app.chat_view(p_token text) returns jsonb language plpgsql volatile security definer set search_path = app, pg_temp as $$
declare c app.chat;
begin
  if length(p_token) < 32 then return null; end if;
  select * into c from app.chat where token = p_token;
  if c.id is null then return null; end if;
  if coalesce(c.visitor_at, '-infinity') < now() - interval '20 seconds' then update app.chat set visitor_at = now() where id = c.id; end if;
  return jsonb_build_object('status', c.status, 'has_email', c.email is not null, 'messages', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'sender', m.sender, 'body', m.body, 'at', m.at, 'name', case when m.sender = 'staff' then app.first_name((select name from app.staff where id = m.staff_id)) end) order by m.id), '[]'::jsonb)
    from app.chat_message m where m.chat_id = c.id));
end $$;
-- each answer goes once; it waits in the chat as before
select pg_temp.patch_fn('app.chat_reply(jsonb)'::regprocedure, $o$  update app.chat set status = 'open', owner_id$o$, $n$  if c.channel = 'site' and c.email is not null and greatest(c.visitor_at, (select max(m.at) from app.chat_message m where m.chat_id = c.id and m.sender = 'visitor')) < now() - interval '1 minute' then
    perform app.notify('chat_reply', c.email, jsonb_build_object('message', left(trim(p ->> 'body'), 2000)), 'chat_reply:' || (select max(m.id) from app.chat_message m where m.chat_id = c.id and m.sender = 'staff'));
  end if;
  update app.chat set status = 'open', owner_id$n$);

-- ---------------------------------------------------------------- an erased person's unfinished forms go too
select pg_temp.patch_fn('app.seller_delete(uuid)'::regprocedure, $o$  delete from app.seller_session where seller_id = p_seller;$o$, $n$  perform app.lead_erase(x, s.phone) from unnest(array_append(app.seller_emails(p_seller), s.email::text)) x;
  delete from app.seller_session where seller_id = p_seller;$n$);

update app.schema_marker set version = 139, applied_at = now();
