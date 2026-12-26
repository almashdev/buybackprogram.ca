-- 0148: who writes to us, who waits, and what goes out at night (almash REQ-135)
--   1. Email that no seller writes (codes, receipts, bank notices, newsletters, sales pitches) no longer becomes a lead with an alert and an
--      automatic answer. It is set aside with its reason, where Sales can turn it into a lead. Anything unclear is still a lead.
--   2. A chat that waits for a person tells Sales again every hour of the day, and tells the visitor once that we still have the question,
--      by email too when we have the address.
--   3. No text or phone alert to a seller between 10 pm and 8 am, Toronto time. The two hours after which a text is dropped count from the morning.
--   4. A job says what it did: how many, "not set up", and when it last did something.
--   5. A failed write by the language model is tried three times, then rests for 30 days.
--   6. "Only a person writes": one switch on a seller that stops reminders, marketing, texts, phone alerts and the agents.
--   7. The signed-in seller gets their saved name, address and payout choice in the accept form.
--   8. The "emails have waited" alert names the reason.
-- Backward compatible: columns and functions are added, and what changes keeps its name and answer.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, grp, is_public) values
  ('text_quiet_from_hour', '22', 'Texts and phone alerts to sellers stop at this hour (0 to 23, Toronto time)', 'texts', false),
  ('text_quiet_until_hour', '8', 'Texts and phone alerts to sellers start again at this hour (the same hour as above: no quiet time)', 'texts', false),
  ('chat_again_minutes', '60', 'Minutes until Sales are told again about a chat that waits for a person', 'chat', false),
  ('chat_tell_minutes', '30', 'Minutes a visitor waits for a person before the chat says we still have the question', 'chat', false);

-- ------------------------------------------------------------------ 1. email nobody selling writes
alter table app.inbound_email drop constraint inbound_email_matched_check,
  add constraint inbound_email_matched_check check (matched in ('sale', 'lead', 'new_lead', 'ignored', 'set_aside')),
  add column from_name text, add column why text;
create index inbound_email_set_aside on app.inbound_email (created_at desc) where matched = 'set_aside';

select pg_temp.patch_fn('app.inbound_email_take(jsonb)'::regprocedure, $o$ or coalesce((p ->> 'auto')::boolean, false) then return$o$, $n$ then return$n$);
-- a machine never writes to a sale or a lead; for the rest the person we know comes first, whatever the words say
select pg_temp.patch_fn('app.inbound_email_take(jsonb)'::regprocedure, $o$  v_seller := app.seller_for_email(v_from);
$o$, $n$  if v_why = 'automatic' then return app._inbound_set_aside(p, v_from, v_why); end if;
  v_seller := app.seller_for_email(v_from);
$n$);
-- mail without a message id: each is its own (a second one was taken for a repeat)
select pg_temp.patch_fn('app.inbound_email_take(jsonb)'::regprocedure, $o$begin
$o$, $n$begin
  if p ->> 'message_id' = '' then p := p - 'message_id'; end if;
$n$);
select pg_temp.patch_fn('app.inbound_email_take(jsonb)'::regprocedure, $o$v_seller uuid; s app.sale;$o$,
  $n$v_why text := case when coalesce((p ->> 'auto')::boolean, false) then 'automatic' else nullif(p ->> 'why', '') end; v_seller uuid; s app.sale;$n$);
select pg_temp.patch_fn('app.inbound_email_take(jsonb)'::regprocedure, $o$  v_lead := app.lead_capture(jsonb_build_object('kind', 'contact'$o$, $n$  -- a person who sold or wrote to us before is never set aside for the words they use
  if v_seller is not null or exists (select 1 from app.lead where lower(email) = v_from and status <> 'spam') then v_why := null;
  elsif v_why is null and exists (select 1 from app.lead where lower(email) = v_from and status = 'spam') then v_why := 'spam'; end if;
  if v_why is not null then return app._inbound_set_aside(p, v_from, v_why); end if;
  v_lead := app.lead_capture(jsonb_build_object('kind', 'contact'$n$);
-- The words of a sign-in code are never kept.
create function app._inbound_set_aside(p jsonb, p_from text, p_why text) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if p_why not in ('automatic', 'code', 'receipt', 'bank', 'job', 'pitch', 'spam') then raise exception 'Unknown reason %', p_why; end if;
  insert into app.inbound_email (message_id, from_address, from_name, to_address, subject, body, matched, why)
  values (nullif(p ->> 'message_id', ''), p_from, nullif(left(trim(p ->> 'name'), 120), ''), p ->> 'to', case when p_why = 'code' then 'A sign-in code' else left(trim(coalesce(p ->> 'subject', '')), 200) end,
    case when p_why = 'code' then '(not kept)' else left(trim(coalesce(p ->> 'text', '')), 3800) end, 'set_aside', p_why);
  delete from app.inbound_email where matched = 'set_aside' and created_at < now() - interval '90 days';
  return jsonb_build_object('matched', 'set_aside', 'why', p_why);
end $$;
create function app.emails_set_aside(p jsonb) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'at', e.created_at, 'from', e.from_address, 'name', e.from_name, 'subject', e.subject, 'text', left(e.body, 600), 'why', e.why) order by e.created_at desc), '[]'::jsonb)
    from (select * from app.inbound_email where matched = 'set_aside' order by created_at desc limit 200) e $$;
-- "This is a customer": the email becomes the lead it would have been, with the same answer to the person.
create function app.email_to_lead(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare e app.inbound_email; v jsonb;
begin
  select * into e from app.inbound_email where id = (p ->> 'id')::uuid for update;
  if e.id is null then raise exception 'That email was not found.' using errcode = 'P0001'; end if;
  if e.matched <> 'set_aside' then raise exception 'That email is on a lead already.' using errcode = 'P0001'; end if;
  if e.why = 'code' then raise exception 'That email held a sign-in code. Nobody can be answered there.' using errcode = 'P0001'; end if;
  v := app.lead_capture(jsonb_build_object('kind', 'contact', 'form', 'contact', 'name', e.from_name, 'email', e.from_address, 'source', 'email',
    'message', left(case when e.subject <> '' then e.subject || E'\n\n' else '' end || e.body, 2000), 'dedupe_key', 'inbound:' || coalesce(e.message_id, e.id::text)));
  update app.inbound_email set matched = 'new_lead', lead_id = (v ->> 'id')::uuid where id = e.id;
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.staff_now()::text, 'system'), 'email_to_lead', v ->> 'id', jsonb_build_object('email', e.id, 'why', e.why));
  return jsonb_build_object('ok', true, 'id', v ->> 'id');
end $$;
insert into app.door_route (route, fn, roles, refusal) values
  ('staff_read:emails_set_aside', 'app.emails_set_aside', '{sales}', 'This is for Sales and administrators.'),
  ('staff_do:email_to_lead', 'app.email_to_lead', '{sales}', 'This is for Sales and administrators.');

-- ------------------------------------------------------------------ 2. a chat that waits
alter table app.chat add column again_at timestamptz, add column told_at timestamptz;
-- a chat that waited since before today gets no late "Sorry for the wait"
-- locks-ok: only chats that wait now, a handful of rows
update app.chat set told_at = now() where status = 'waiting' and waiting_since < now() - interval '1 day';
insert into app.notification_type (code, audience, category, label, notice_title, notice_body, notice_link) values ('chat_still_waiting', 'seller', 'transactional', 'Chat: we still have your question', 'We still have your question', 'A person answers your chat by email.', '/account');
-- each wait is its own alert: a second ask in the same chat used to raise none
select pg_temp.patch_fn('app.chat_handoff(text, text)'::regprocedure, $o$'chat-waiting:' || c.id)$o$, $n$'chat-waiting:' || c.id || ':' || extract(epoch from now())::bigint)$n$);
select pg_temp.patch_fn('app.chat_handoff(text, text)'::regprocedure, $o$set status = 'waiting', waiting_since = now(), last_at = now() where$o$, $n$set status = 'waiting', waiting_since = now(), again_at = null, told_at = null, last_at = now() where$n$);
create function app.chats_waiting_tick(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.chat; n integer := 0; v_h integer := extract(hour from p_now at time zone 'America/Toronto')::integer; v_soon text := app.setting_text('reply_time_text', 'soon');
begin
  for c in select * from app.chat where status = 'waiting' and channel = 'site' and told_at is null
            and waiting_since < p_now - make_interval(mins => greatest(app.setting_num('chat_tell_minutes', 30)::integer, 5)) for update skip locked loop
    insert into app.chat_message (chat_id, sender, body, source) values (c.id, 'bot', case when c.email is null
      then 'Sorry for the wait. We still have your question. Leave your email address here and a person replies ' || v_soon || ', even if you close this page.'
      else 'Sorry for the wait. We still have your question. A person replies to your email address ' || v_soon || '.' end, 'rule');
    if c.email is not null then
      perform app.notify('chat_still_waiting', c.email, jsonb_build_object('question', left((select body from app.chat_message where chat_id = c.id and sender = 'visitor' order by id limit 1), 500), 'reply_time', v_soon),
        'chat-still-waiting:' || c.id || ':' || extract(epoch from c.waiting_since)::bigint);
    end if;
    update app.chat set told_at = p_now where id = c.id;
    n := n + 1;
  end loop;
  -- Sales are told again through the day, until somebody answers or closes it
  if v_h between 8 and 21 then
    for c in select * from app.chat where status = 'waiting' and coalesce(again_at, waiting_since) < p_now - make_interval(mins => greatest(app.setting_num('chat_again_minutes', 60)::integer, 15)) for update skip locked loop
      perform app.notify_staff('staff_chat_waiting', array['sales'], jsonb_build_object('chat_id', c.id, 'first_line', left((select body from app.chat_message where chat_id = c.id and sender = 'visitor' order by id limit 1), 200),
        'why', 'waiting since ' || to_char(c.waiting_since at time zone 'America/Toronto', 'FMMonth FMDD, FMHH12:MI am')), 'A chat still waits for a person', '/staff/chats/' || c.id, 'urgent', 'chat-waiting:' || c.id || ':' || extract(epoch from p_now)::bigint);
      update app.chat set again_at = p_now where id = c.id;
      n := n + 1;
    end loop;
  end if;
  -- a visitor of the site who left no address and never came back cannot be answered: three days, then the chat closes
  for c in select * from app.chat where status = 'waiting' and channel = 'site' and email is null and greatest(waiting_since, coalesce(visitor_at, waiting_since)) < p_now - interval '3 days' limit 100 loop
    perform app.chat_close_one(c.id); n := n + 1;
  end loop;
  if n > 0 then perform app.live_bump(array['chats', 'todos']); end if;
  return n;
end $$;
select pg_temp.patch_fn('app.chats_tick()'::regprocedure, E'begin\n', E'begin\n  n := app.chats_waiting_tick();\n');

-- ------------------------------------------------------------------ 3. nights
-- When a text or phone alert may go: now, or the morning when now is in the quiet hours.
create function app.not_at_night(p_at timestamptz default now()) returns timestamptz
language sql stable set search_path = app, pg_temp as $$
  select case when f = u then p_at
              when f > u and h >= f then (date_trunc('day', l) + interval '1 day' + make_interval(hours => u)) at time zone 'America/Toronto'
              when (f > u and h < u) or (f < u and h >= f and h < u) then (date_trunc('day', l) + make_interval(hours => u)) at time zone 'America/Toronto'
              else p_at end
    from (select l, extract(hour from l)::integer as h, least(greatest(app.setting_num('text_quiet_from_hour', 22)::integer, 0), 23) as f, least(greatest(app.setting_num('text_quiet_until_hour', 8)::integer, 0), 23) as u
            from (select p_at at time zone 'America/Toronto' as l) a) b $$;
alter table app.text_outbox add column send_after timestamptz; -- null: at once
select pg_temp.patch_fn('app.notify(text, text, jsonb, text)'::regprocedure, $o$sale_id, code)
      values (v_phone, left(app.fill(v_type.text_body, v_vars), 300) || ' - ' || v_sign, v_sale.owner_id, v_sign, v_sale.id, p_code);$o$,
  $n$sale_id, code, send_after)
      values (v_phone, left(app.fill(v_type.text_body, v_vars), 300) || ' - ' || v_sign, v_sale.owner_id, v_sign, v_sale.id, p_code, app.not_at_night());$n$);
select pg_temp.patch_fn('app.texts_tidy()'::regprocedure, $o$and created_at < now() - make_interval$o$, $n$and greatest(created_at, send_after) < now() - make_interval$n$);
select pg_temp.patch_fn('app.texts_due(integer)'::regprocedure, $o$where status = 'queued' order by created_at limit 1$o$, $n$where status = 'queued' and coalesce(send_after <= now(), true) order by created_at limit 1$n$);
select pg_temp.patch_fn('app.texts_due(integer)'::regprocedure, $o$where status = 'queued' order by created_at loop$o$, $n$where status = 'queued' and coalesce(send_after <= now(), true) order by created_at loop$n$);
select pg_temp.patch_fn('app.texts_due(integer)'::regprocedure, $o$and attempts < 5 order by$o$, $n$and attempts < 5 and coalesce(send_after <= now(), true) order by$n$);
select pg_temp.patch_fn('app.site_checks_run()'::regprocedure, $o$(status = 'queued' and created_at < now() - interval '15 minutes')$o$, $n$(status = 'queued' and greatest(created_at, send_after) < now() - interval '15 minutes')$n$);

-- phone alerts to a seller wait for the morning too, except an answer to what they wrote; one about an offer that was answered in the night is dropped
alter table app.push_outbox drop constraint push_outbox_status_check, add constraint push_outbox_status_check check (status in ('queued', 'sent', 'failed', 'dropped'));
select pg_temp.patch_fn('app.push_notify(uuid, uuid, text, text, text, text, text, boolean)'::regprocedure, $o$(device_id, topic, urgent, payload)$o$, $n$(device_id, topic, urgent, send_after, payload)$n$);
select pg_temp.patch_fn('app.push_notify(uuid, uuid, text, text, text, text, text, boolean)'::regprocedure, $o$select d.id, p_topic, p_urgent, $o$, $n$select d.id, p_topic, p_urgent, case when p_seller is null or p_topic = 'messages' then now() else app.not_at_night() end, $n$);
create function app.push_tidy() returns integer
language sql security definer set search_path = app, pg_temp as $$
  with x as (update app.push_outbox o set status = 'dropped', error = 'the sale moved on' from app.sale s
    where o.status = 'queued' and o.payload ->> 'tag' in ('offer_ready', 'offer_reminder', 'final_offer_ready', 'final_offer_reminder') and o.payload ->> 'url' = '/account/sales/' || s.id
      and s.status <> case when o.payload ->> 'tag' like 'final%' then 'final_offer_sent' else 'offered' end returning 1)
  select count(*)::integer from x $$;
select pg_temp.patch_fn('app.push_due(jsonb)'::regprocedure, $o$  with due as ($o$, $n$  select app.push_tidy();
  with due as ($n$);

-- ------------------------------------------------------------------ 4. what a job did
alter table app.job_run add column done integer, add column note text, add column idle boolean not null default false, add column last_work_at timestamptz;
create or replace function app.job_report(p jsonb) returns void
language sql security definer set search_path = app, pg_temp as $$
  insert into app.job_run as j (name, ok, error, ms, done, note, idle, last_work_at)
  select r ->> 'name', (r ->> 'ok')::boolean, left(r ->> 'error', 200), (r ->> 'ms')::integer, (r ->> 'done')::integer, left(r ->> 'note', 200), coalesce((r ->> 'idle')::boolean, false), case when (r ->> 'done')::integer > 0 then now() end
    from jsonb_array_elements(p) r
  on conflict (name) do update set last_at = now(), ok = excluded.ok, error = excluded.error, ms = excluded.ms, done = excluded.done, note = excluded.note, idle = excluded.idle, last_work_at = coalesce(excluded.last_work_at, j.last_work_at) $$;
select pg_temp.patch_fn('app.health_view(jsonb)'::regprocedure, $o$'error', error, 'ms', ms)$o$, $n$'error', error, 'ms', ms, 'done', done, 'note', note, 'idle', idle, 'last_work_at', last_work_at)$n$);

-- ------------------------------------------------------------------ 5. a write that keeps failing
create table app.ai_failure (
  item    text primary key,
  fails   integer not null default 0,
  last_at timestamptz not null default now()
);
alter table app.ai_failure enable row level security;
revoke all on app.ai_failure from public, anon, authenticated;
create function app.ai_resting(p_item text) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.ai_failure where item = p_item and fails >= 3 and last_at > now() - interval '30 days') $$;
-- One try is over. A good one clears the count; the answer says whether the item rests now.
create function app.ai_tried(p_item text, p_ok boolean) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if p_ok then delete from app.ai_failure where item = p_item; return false; end if;
  insert into app.ai_failure as a (item, fails) values (p_item, 1)
  on conflict (item) do update set fails = case when a.last_at < now() - interval '30 days' then 1 else a.fails + 1 end, last_at = now();
  return app.ai_resting(p_item);
end $$;
select pg_temp.patch_fn('app.fr_intro_take(integer)'::regprocedure, $o$ and not exists (select 1 from app.model_intro_fr$o$, $n$ and not app.ai_resting('fr:' || m.id) and not exists (select 1 from app.model_intro_fr$n$);

-- ------------------------------------------------------------------ 6. only a person writes
alter table app.seller add column person_only boolean not null default false;
create function app.person_only(p_email text) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.seller where email = lower(trim(p_email)) and person_only and deleted_at is null) $$;
-- the notices of a step they took (offer, label, payout, signed copy, sign-in) still go by email; reminders, asks and marketing stop. What a person of the team sends by hand goes.
select pg_temp.patch_fn('app.notify(text, text, jsonb, text)'::regprocedure, $o$  -- 1. email, always$o$, $n$  if v_type.audience = 'seller' and app.person_only(v_to) and (v_type.category <> 'transactional' or (app.staff_now() is null and p_code ~ '(reminder|review|comeback|rewards|game|greeting|price_watch_up|data_check|continue)')) then return null; end if;
  -- 1. email, always$n$);
select pg_temp.patch_fn('app.notify(text, text, jsonb, text)'::regprocedure, $o$  if v_type.urgent and v_type.text_body is not null$o$, $n$  if v_type.urgent and not coalesce(v_seller.person_only, false) and v_type.text_body is not null$n$);
select pg_temp.patch_fn('app._agent_guard(uuid, text, jsonb)'::regprocedure, $o$  -- a message nobody waits for does not go$o$, $n$  if app.person_only(case when p_name = 'lead_email' then l.email when p_name in ('offer_send', 'sale_message_send') then app.sale_email(s) when p_name = 'chat_reply' then (select c.email from app.chat c where c.id::text = v_id) end) then
    raise exception 'Only a person writes to this seller. Do not write: hand back with what they need.' using errcode = 'P0001';
  end if;
  -- a message nobody waits for does not go$n$);
select pg_temp.patch_fn('app.greeting_may(text)'::regprocedure, $o$     and not exists (select 1 from app.email_suppression$o$, $n$     and not app.person_only(p_email)
     and not exists (select 1 from app.email_suppression$n$);
select pg_temp.patch_fn('app.sale_get(jsonb)'::regprocedure, $o$    'payout_method', x.payout_method, 'payout_detail', case$o$, $n$    'person_only', coalesce(x.person_only, false), 'payout_method', x.payout_method, 'payout_detail', case$n$);
select pg_temp.patch_fn('app.sale_get(jsonb)'::regprocedure, $o$'at', t.created_at, 'status', t.status$o$, $n$'at', t.created_at, 'status', case when t.status = 'queued' and t.send_after > now() then 'goes in the morning' else t.status end$n$);
select pg_temp.patch_fn('app.seller_merge(jsonb)'::regprocedure, $o$  update app.push_device set seller_id = k.id$o$, $n$  update app.seller set person_only = true where id = k.id and m.person_only;
  update app.push_device set seller_id = k.id$n$);
-- an email to an address that sends mail back was saved as sent: the page says so before it is written down (as for a lead)
select pg_temp.patch_fn('app.sale_message_send(jsonb)'::regprocedure, $o$  insert into app.sale_message$o$, $n$  if not app.email_may_send(app.sale_email(s), 'transactional') then raise exception 'Email to this address does not arrive. Call or text this seller.' using errcode = 'P0001'; end if;
  insert into app.sale_message$n$);
create function app.seller_person_only(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_on boolean := coalesce((p ->> 'on')::boolean, false); v uuid := (select seller_id from app.sale where id = (p ->> 'id')::uuid);
begin
  if v is null then raise exception 'This sale has no seller account yet. The switch works after they accept the offer.' using errcode = 'P0001'; end if;
  update app.seller set person_only = v_on where id = v;
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.staff_now()::text, 'system'), 'seller_person_only', 'seller:' || v, jsonb_build_object('on', v_on));
  perform app.live_bump(array['sales']);
  return jsonb_build_object('ok', true);
end $$;
insert into app.door_route (route, fn, roles, refusal) values ('staff_do:seller_person_only', 'app.seller_person_only', '{sales}', 'This is for Sales and administrators.');

-- ------------------------------------------------------------------ 7. saved once, typed once
-- only behind the seller's own sign-in: the private link of a sale never shows an address or a payout detail
create or replace function app.seller_sale(p_seller uuid, p_id uuid) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select app.sale_view(s) || jsonb_build_object('saved', jsonb_build_object('name', x.name, 'address', nullif(x.address, '{}'::jsonb), 'payout_method', x.payout_method, 'payout_detail', case when x.payout_method in ('etransfer', 'crypto') then x.payout_detail end))
    from app.sale s join app.seller x on x.id = s.seller_id where s.id = p_id and s.seller_id = p_seller $$;

-- ------------------------------------------------------------------ 8. why the emails wait
select pg_temp.patch_fn('app.site_checks_run()'::regprocedure, $o$count(*) || ' emails have waited more than 15 minutes.'$o$,
  $n$count(*) || ' emails have waited more than 15 minutes. ' || coalesce('Last error: ' || left(regexp_replace((array_agg(last_error order by send_after desc) filter (where last_error is not null))[1], '[^ ]+@[^ ]+', '(address)', 'g'), 200), 'No error is recorded: the sender may not be set up, or the daily limit is reached.')$n$);

-- ------------------------------------------------------------------ 9. one email goes once
-- The minute tick and a form that was just sent both send what waits. Two at once took the same rows: the person got the email twice, and
-- the two runs could block each other (a deadlock failed the job). A run now takes its rows first; one that died gives them back after 5 minutes.
alter table app.notification_outbox add column claimed_at timestamptz;
alter table app.meta_outbox add column claimed_at timestamptz;
create or replace function app.outbox_due(p_limit integer) returns jsonb
language plpgsql volatile security definer set search_path = app, pg_temp as $$
declare v uuid[];
begin
  with take as (select id from app.notification_outbox where status = 'queued' and rendered_at is not null and send_after <= now() and coalesce(claimed_at < now() - interval '5 minutes', true)
      order by (code not in ('account_sign_in_link', 'account_password_reset', 'account_security_notice')), (category <> 'transactional'), send_after limit least(p_limit, 100) for update skip locked),
    took as (update app.notification_outbox o set claimed_at = now() from take where o.id = take.id returning o.id)
  select coalesce(array_agg(id), '{}') into v from took;
  return (select jsonb_build_object(
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'to', to_address, 'subject', subject, 'html', html, 'text', body_text, 'category', category, 'attempts', attempts,
        'unsubscribeUrl', unsubscribe_url, 'replyTo', reply_to, 'from', from_address, 'signin', code in ('account_sign_in_link', 'account_password_reset', 'account_security_notice')) order by (code not in ('account_sign_in_link', 'account_password_reset', 'account_security_notice')), (category <> 'transactional'), send_after), '[]'::jsonb)
      from app.notification_outbox where id = any(v)),
    'suppressed', (select coalesce(jsonb_agg(address), '[]'::jsonb) from app.email_suppression where reason in ('bounce', 'complaint') and address in (select to_address from app.notification_outbox where status = 'queued')),
    'unsubscribed', (select coalesce(jsonb_agg(address), '[]'::jsonb) from app.email_suppression where reason = 'unsubscribe' and address in (select to_address from app.notification_outbox where status = 'queued')),
    'sent_today', (select jsonb_build_object('ses', count(*) filter (where provider = 'ses'), 'resend', count(*) filter (where provider = 'resend'))
      from app.notification_outbox where sent_at >= date_trunc('day', now() at time zone 'America/Toronto') at time zone 'America/Toronto'),
    'daily_cap', app.setting_num('email_daily_cap', 500), 'signin_reserve', app.setting_num('email_signin_reserve', 25), 'customer_reserve', app.setting_num('email_customer_reserve', 100), 'ses_enabled', app.setting_bool('email_ses_enabled', true),
    'resend_daily_cap', app.setting_num('email_resend_daily_cap', 100),
    'quiet_from', app.setting_num('quiet_from_hour', 21), 'quiet_until', app.setting_num('quiet_until_hour', 8)));
end $$;
select pg_temp.patch_fn('app.outbox_result(jsonb)'::regprocedure, $o$    update app.notification_outbox set
      status =$o$, $n$    -- not sent now (night, no sender): free for the next run
    if r ->> 'status' = 'held' then update app.notification_outbox set claimed_at = null where id = (r ->> 'id')::uuid; continue; end if;
    update app.notification_outbox set claimed_at = null,
      status =$n$);
-- a customer's email is written first too, not behind a pile of staff notices
select pg_temp.patch_fn('app.outbox_unrendered(integer)'::regprocedure, $o$order by created_at limit$o$,
  $n$order by (code not in ('account_sign_in_link', 'account_password_reset', 'account_security_notice')), (category <> 'transactional'), created_at limit$n$);
create or replace function app.meta_due(p_limit integer) returns jsonb
language plpgsql volatile security definer set search_path = app, pg_temp as $$
declare v jsonb;
begin
  with take as (select id from app.meta_outbox where status = 'queued' and attempts < 5 and coalesce(claimed_at < now() - interval '5 minutes', true) order by created_at limit least(greatest(p_limit, 1), 50) for update skip locked),
    took as (update app.meta_outbox o set claimed_at = now() from take where o.id = take.id returning o.*)
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'channel', channel, 'to', to_id, 'body', body) order by created_at), '[]') into v from took;
  return v;
end $$;
select pg_temp.patch_fn('app.meta_result(jsonb)'::regprocedure, $o$set attempts = attempts + 1,$o$, $n$set claimed_at = null, attempts = attempts + 1,$n$);

-- the web role calls these two; the rest runs behind the door, the tick and the functions above
revoke all on function app._inbound_set_aside(jsonb, text, text), app.emails_set_aside(jsonb), app.email_to_lead(jsonb), app.chats_waiting_tick(timestamptz), app.not_at_night(timestamptz), app.push_tidy(),
  app.ai_resting(text), app.ai_tried(text, boolean), app.person_only(text), app.seller_person_only(jsonb) from public, anon, authenticated, service_role;
grant execute on function app.ai_resting(text), app.ai_tried(text, boolean) to service_role;
update app.schema_marker set version = 148, applied_at = now();
