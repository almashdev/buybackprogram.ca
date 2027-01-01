-- 0159: emails and leads that were missing (almash REQ-150). See docs/changes/2027-01-01-0159_emails_and_leads.md.
--   1. Reminders: a booked drop-off (a day before), and a prepaid label nobody used (twice at most).
--   2. Sales answer a request that we cannot buy, or ask for what is missing, and the seller gets an email.
--   3. A new request nobody took alerts Sales again, each wait twice as long as the one before.
--   4. An email that came back is one To do for Sales, and every email that did not arrive is in one list.
--   5. A seller can cancel a sale before the device arrives. Sales, Intake and Finance are told of every cancelled sale that was accepted.
--   6. Some weeks after a finished sale we ask once to sell again (marketing: consent, mailing address and the come-back switch).
--   7. A request with only a phone number gets its confirmation by text, when texts are on.
--   8. Somebody else's address or number stays out of what staff write to a seller.
--   9. A referral partner is told when the commission changes.
-- Nothing goes to old rows: what is past its moment today is marked as done below.
-- locks-ok: columns without a rewrite, and the marks below touch a handful of rows.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, grp, is_public) values
  ('dropoff_reminder_hours', '24', 'Hours before a booked drop-off that the seller is reminded (0 never)', 'sales', false),
  ('label_reminder_days', '3', 'Days after a prepaid label that a seller whose device is not here is reminded, and once more after as many days again (0 never)', 'sales', false),
  ('lead_again_minutes', '60', 'Minutes until Sales are told again about a new lead nobody took; each next wait is twice as long, five times at most (0 never)', 'leads', false),
  ('sell_again_days', '60', 'Days after a payout that we ask once to sell another device, as marketing email (0 never)', 'email', false);

insert into app.notification_type (code, audience, category, label, urgent, notice_title, notice_body, notice_link, text_body) values
  ('dropoff_reminder', 'seller', 'transactional', 'Drop-off reminder', true, 'Your drop-off is coming up', 'We expect your {device_name} on {dropoff_time}. Bring a piece of government photo ID.', '/account/sales/{sale_id}', 'Reminder: you drop off your {device_name} on {dropoff_time}, at {dropoff_address}. Bring photo ID. Need another time? Reply here.'),
  ('label_reminder', 'seller', 'transactional', 'Prepaid label not used yet', false, 'Your prepaid label is waiting', 'Your {device_name} is not here yet. Your label still works. Already mailed it? Nothing more to do.', '/account/sales/{sale_id}', null),
  ('request_declined', 'seller', 'transactional', 'We cannot buy this device', false, 'About your request', 'We cannot buy your {device_name}. The reason is in your email.', '/account', null),
  ('request_needs_info', 'seller', 'transactional', 'We need one more detail', false, 'We have a question', 'We need one more detail about your {device_name}. The question is in your email.', '/account', null),
  ('sale_cancelled_by_seller', 'seller', 'transactional', 'You cancelled a sale', false, 'Your sale is cancelled', 'You cancelled the sale of your {device_name}. Nothing more is needed.', '/account/sales/{sale_id}', null),
  ('sell_again', 'seller', 'marketing', 'Ask to sell another device', false, null, null, null, null),
  ('partner_commission_changed', 'seller', 'transactional', 'Partner: the commission changes', false, null, null, null, null),
  ('staff_sale_cancelled', 'staff', 'staff', 'Sale cancelled', false, null, null, null, null);

alter table app.sale add column dropoff_reminded_at timestamptz, add column label_reminders integer not null default 0, add column sell_again_at timestamptz;
alter table app.lead add column waiting_alerts integer not null default 0, add column waiting_alert_at timestamptz;
update app.sale set label_reminders = case when label_sent_at < now() - interval '6 days' then 2 else 1 end where label_sent_at < now() - interval '3 days';
update app.sale set sell_again_at = now() where paid_at < now() - interval '60 days';
update app.lead set waiting_alerts = 5 where status = 'new' and unassigned_alerted_at < now() - interval '1 hour';

-- ------------------------------------------------------------------ 1. reminders
create function app.sale_reminders(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.sale; n integer := 0; v_hours integer := app.setting_num('dropoff_reminder_hours', 24)::integer; v_days integer := app.setting_num('label_reminder_days', 3)::integer;
begin
  if v_hours > 0 then
    for s in select * from app.sale where status = 'dropoff_booked' and dropoff_reminded_at is null and dropoff_at > p_now and dropoff_at <= p_now + make_interval(hours => v_hours) for update skip locked loop
      update app.sale set dropoff_reminded_at = p_now where id = s.id;
      if app.sale_email(s) is not null then
        perform app.notify('dropoff_reminder', app.sale_email(s), app.sale_vars(s), 'dropoff-reminder:' || s.id || ':' || s.dropoff_at); n := n + 1;
      end if;
    end loop;
  end if;
  -- a label of more than two weeks is for a person: it is on the "Late to arrive" list of Sales and Intake
  if v_days > 0 then
    for s in select * from app.sale where status = 'label_sent' and label_reminders < 2 and label_sent_at > p_now - interval '14 days'
              and label_sent_at <= p_now - make_interval(days => v_days * (label_reminders + 1)) for update skip locked loop
      update app.sale set label_reminders = s.label_reminders + 1 where id = s.id;
      if app.sale_email(s) is not null then
        perform app.notify('label_reminder', app.sale_email(s), app.sale_vars(s), 'label-reminder:' || s.id || ':' || s.label_tracking || ':' || s.label_reminders + 1); n := n + 1;
      end if;
    end loop;
  end if;
  return n;
end $$;
select pg_temp.patch_fn('app.sales_tick()'::regprocedure, E'begin\n', E'begin\n  n_rem := app.sale_reminders();\n');
-- a drop-off booked inside the reminder's hours needs none: the booking email says it all. A new label or time starts again.
select pg_temp.patch_fn('app.dropoff_set(jsonb)'::regprocedure, $o$route = 'dropoff', dropoff_at = v_at$o$,
  $n$route = 'dropoff', dropoff_at = v_at, dropoff_reminded_at = case when v_at <= now() + make_interval(hours => app.setting_num('dropoff_reminder_hours', 24)::integer + 2) then now() end$n$);
select pg_temp.patch_fn('app.label_set(jsonb)'::regprocedure, $o$label_sent_at = now() where$o$, $n$label_sent_at = now(), label_reminders = 0 where$n$);
select pg_temp.patch_fn('app.texts_tidy()'::regprocedure, $o$((t.code = 'offer_reminder' and s.status <> 'offered')$o$, $n$((t.code = 'offer_reminder' and s.status <> 'offered') or (t.code = 'dropoff_reminder' and (s.status <> 'dropoff_booked' or s.dropoff_at < now()))$n$);

-- ------------------------------------------------------------------ 8. whose contacts may stand in a message
-- everything the person gave us themselves: account, payout address, requests, their messages, and what was noted of a call
create function app.contact_given(p_email text, p_sale uuid default null, p_lead text default null) returns text
language sql stable security definer set search_path = app, pg_temp as $$
  with s as (select * from app.sale where id = p_sale),
       l as (select * from app.lead where id::text = p_lead or id = (select lead_id from s) or (p_email is not null and lower(email) = lower(p_email)))
  select lower(concat_ws(' ', p_email, (select contact::text from s),
    (select string_agg(concat_ws(' ', y.email, y.phone, y.payout_detail, (select string_agg(a.email, ' ') from app.seller_alias a where a.seller_id = y.id)), ' ') from app.seller y where y.id = (select seller_id from s) or y.email = lower(p_email)),
    (select string_agg(concat_ws(' ', l.email, l.phone, l.message), ' ') from l),
    (select string_agg(n.body, ' ') from app.lead_note n join l on l.id = n.lead_id),
    (select string_agg(m.body, ' ') from app.sale_message m where m.sale_id = p_sale and m.sender = 'seller'))) $$;
-- null when the words carry only our own address or number, or one the person gave; else what to take out
create function app.contact_out_error(p_body text, p_given text) returns text
language plpgsql stable security definer set search_path = app, pg_temp as $$
declare t text := lower(coalesce(p_body, '')); g text := lower(coalesce(p_given, '')); k text; v_ours text;
begin
  -- the name of a picture or a file is no address
  select h[1] into k from regexp_matches(t, '([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})', 'g') h
   where h[1] !~ '\.(png|jpe?g|gif|webp|avif|svg|heic|ico|pdf|mp4|mov)$' and h[1] !~ '@([a-z0-9-]+\.)*buybackprogram\.ca$' and h[1] <> lower(app.setting_text('site_email', ''))
     and not exists (select 1 from regexp_matches(g, '([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})', 'g') w where w[1] = h[1]) limit 1;
  if k is not null then return 'Take out ' || k || ': a message carries our own address only.'; end if;
  -- with no number of ours in Settings, we cannot tell ours from another
  v_ours := regexp_replace(concat_ws(' ', nullif(app.setting_text('site_phone', ''), ''), nullif(app.setting_text('site_whatsapp', ''), '')), '[^0-9 ]', '', 'g');
  if v_ours = '' then return null; end if;
  -- a serial, IMEI, order or tracking number is no phone number
  t := regexp_replace(t, '\m(serial|s/n|imei|meid|order|sale|tracking|parcel|reference|ref|invoice|ticket|claim|confirmation)\M((\s|[:#.])*\m(number|no|num|nr|code|id|is|was)\M)*[\s:#.]*[a-z0-9-]*[0-9][0-9 ./-]*', ' ', 'g');
  select h[1] into k from regexp_matches(t, '(?:^|[^0-9a-z-])((?:\+?1[\s./-]{0,3})?\(?[2-9]\d{2}\)?[\s./-]{1,3}[2-9]\d{2}[\s./-]{1,3}\d{4})(?![0-9a-z]|[\s./-]\d)', 'g') h
   where position(right(regexp_replace(h[1], '\D', '', 'g'), 10) in v_ours) = 0 and position(right(regexp_replace(h[1], '\D', '', 'g'), 10) in regexp_replace(g, '\D', '', 'g')) = 0 limit 1;
  if k is not null then return 'Take out ' || btrim(k) || ': a message carries our own number only.'; end if;
  return null;
end $$;
create function app.contact_out_check(p_body text, p_given text) returns void
language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v text := app.contact_out_error(p_body, p_given);
begin
  if v is not null then raise exception '%', v using errcode = 'P0001'; end if;
end $$;
select pg_temp.patch_fn('app.sale_message_send(jsonb)'::regprocedure, $o$  insert into app.sale_message$o$, $n$  perform app.contact_out_check(p ->> 'body', app.contact_given(app.sale_email(s), s.id));
  insert into app.sale_message$n$);
select pg_temp.patch_fn('app.sale_text_send(jsonb)'::regprocedure, $o$  if v_body ~* 'buyback' then$o$, $n$  perform app.contact_out_check(v_body, app.contact_given(app.sale_email(s), s.id));
  if v_body ~* 'buyback' then$n$);
select pg_temp.patch_fn('app.lead_email_send(uuid, jsonb)'::regprocedure, $o$  perform pg_advisory_xact_lock($o$, $n$  perform app.contact_out_check(v_subject || ' ' || v_body, app.contact_given(v_to, null, v_id));
  perform pg_advisory_xact_lock($n$);

-- ------------------------------------------------------------------ 2. an answer to a request
-- the lead a person may answer by email, or a refusal in plain words
create function app._lead_to_answer(p_id uuid, p_words text, p_least integer, p_empty text) returns app.lead
language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead;
begin
  select * into l from app.lead where id = p_id for update;
  if l.id is null or not app.lead_visible(l.owner_id, l.status) then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  if l.status not in ('new', 'contacted', 'qualified', 'quoted') then raise exception 'This lead is closed. Open it again first.' using errcode = 'P0001'; end if;
  if l.kind not in ('sell', 'bulk', 'ask_us') then raise exception 'This is not a request to sell a device. Answer it with the email box.' using errcode = 'P0001'; end if;
  if l.source = 'unfinished_form' then raise exception 'They did not send the form, so there is no request to answer. Reach out yourself.' using errcode = 'P0001'; end if;
  if l.email is null then raise exception 'This lead left no email address.' using errcode = 'P0001'; end if;
  if not app.email_may_send(l.email, 'transactional') then raise exception 'Email to this address does not arrive. Reach them another way.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.sale where lead_id = l.id and status not in ('cancelled', 'declined', 'expired', 'returned')) then raise exception 'This request has its offer. Write to the seller from the sale page.' using errcode = 'P0001'; end if;
  if length(p_words) < p_least then raise exception '%', p_empty using errcode = 'P0001'; end if;
  perform app.contact_out_check(p_words, app.contact_given(l.email, null, l.id::text));
  return l;
end $$;
create function app.lead_answer_vars(l app.lead) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('lead_id', l.id, 'request_token', l.token, 'first_name', app.first_name(l.name), 'device_name', coalesce(nullif(l.device ->> 'model_name', ''), case when l.kind = 'bulk' then 'devices' else 'device' end)) $$;
create function app.lead_decline(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_why text := left(trim(coalesce(p ->> 'why', '')), 500); l app.lead := app._lead_to_answer((p ->> 'id')::uuid, v_why, 5, 'Write why, in a sentence the seller reads.');
begin
  perform app.notify('request_declined', l.email, app.lead_answer_vars(l) || jsonb_build_object('reason', v_why), 'request-declined:' || l.id || ':' || md5(v_why));
  -- a refusal needs no call first; a lead with a phone number that nobody called keeps no first reply
  update app.lead set first_reply_at = case when phone is null then coalesce(first_reply_at, now()) else first_reply_at end, last_contact_at = now(), owner_id = coalesce(owner_id, app.staff_now()) where id = l.id;
  perform app.lead_set_status(jsonb_build_object('id', l.id, 'status', 'lost', 'reason', left('We cannot buy it, and told them: ' || v_why, 300)));
  update app.todo set done_at = now() where source = 'lead_unanswered:' || l.id and done_at is null;
  perform app.live_bump(array['todos']);
  return jsonb_build_object('ok', true);
end $$;
-- the page of a closed request takes no quote any more
select pg_temp.patch_fn('app.accept_now(text)'::regprocedure, $o$  if not app.setting_bool('accept_now_enabled', true) then$o$, $n$  if l.status in ('lost', 'spam') then raise exception 'This request is closed. Get a new quote, or write to us.' using errcode = 'P0001'; end if;
  if not app.setting_bool('accept_now_enabled', true) then$n$);
select pg_temp.patch_fn('app.my_request(text)'::regprocedure, $o$'can_accept_now', l.kind = 'sell'$o$, $n$'can_accept_now', l.kind = 'sell' and l.status not in ('lost', 'spam')$n$);
create function app.lead_ask_details(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_ask text := left(trim(coalesce(p ->> 'question', '')), 1000); l app.lead := app._lead_to_answer((p ->> 'id')::uuid, v_ask, 5, 'Write what you need to know.');
begin
  -- the note, the first reply and "call first" are the ones of an email logged by hand
  perform app.lead_note_add(jsonb_build_object('id', l.id, 'kind', 'email', 'body', 'Asked by email: ' || v_ask));
  if app.notify('request_needs_info', l.email, app.lead_answer_vars(l) || jsonb_build_object('question', v_ask), 'request-needs-info:' || l.id || ':' || md5(v_ask)) is null then
    raise exception 'You sent this question already.' using errcode = 'P0001';
  end if;
  update app.lead set next_step = 'Wait for their answer to our question' where id = l.id;
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ 3. a new request nobody took
create function app.leads_waiting_again(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead; n integer := 0; v_again integer := app.setting_num('lead_again_minutes', 60)::integer; v_mins integer;
begin
  if v_again <= 0 or extract(hour from p_now at time zone 'America/Toronto') not between 8 and 20 then return 0; end if;
  for l in select * from app.lead where owner_id is null and status = 'new' and first_reply_at is null and source <> 'unfinished_form' and unassigned_alerted_at is not null and waiting_alerts < 5
            and (hold_until is null or hold_until < p_now)
            and coalesce(waiting_alert_at, unassigned_alerted_at) <= p_now - make_interval(mins => greatest(v_again, 15) * (1 << waiting_alerts)) for update skip locked loop
    update app.lead set waiting_alerts = l.waiting_alerts + 1, waiting_alert_at = p_now where id = l.id;
    v_mins := (extract(epoch from p_now - l.created_at) / 60)::integer;
    perform app.notify_staff('staff_sell_request_waiting', array['sales'], jsonb_build_object('lead_id', l.id, 'lead_summary', initcap(replace(l.kind, '_', ' ')) || ' lead', 'device_name', coalesce(l.device ->> 'model_name', ''),
      'quote_price', coalesce(app.money(l.value_cents), ''), 'company_name', coalesce(l.company, ''), 'device_count', coalesce(l.device ->> 'device_count', ''), 'intent_level', l.intent_level, 'source', l.source,
      'first_reply_minutes', app.setting_num('first_reply_minutes', 120)::text, 'waiting_minutes', v_mins::text),
      'Still nobody took a lead: it waits ' || case when v_mins < 120 then v_mins || ' minutes' else v_mins / 60 || ' hours' end, '/staff/leads/' || l.id, 'urgent', 'lead-waiting:' || l.id || ':' || l.waiting_alerts + 1);
    n := n + 1;
  end loop;
  return n;
end $$;
select pg_temp.patch_fn('app.leads_tick()'::regprocedure, E'begin\n', E'begin\n  n_alert := app.leads_waiting_again();\n');

-- ------------------------------------------------------------------ 4. an email that did not arrive
-- one To do for the open sale or lead of that address; nobody open, nothing to do (the list still has it)
create function app.mail_undelivered(p_address text, p_reason text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_src text := 'mail_undelivered:' || md5(p_address); s app.sale; l app.lead;
begin
  if exists (select 1 from app.todo where source = v_src and (done_at is null or created_at > now() - interval '30 days')) then return; end if;
  select x.* into s from app.sale x left join app.seller y on y.id = x.seller_id and y.deleted_at is null
   where coalesce(lower(y.email), lower(x.contact ->> 'email')) = p_address and x.status not in ('paid_out', 'closed', 'declined', 'expired', 'returned', 'cancelled') order by x.updated_at desc limit 1;
  if s.id is null then select * into l from app.lead where lower(email) = p_address and status in ('new', 'contacted', 'qualified', 'quoted') order by created_at desc limit 1; end if;
  if s.id is null and l.id is null then return; end if;
  insert into app.todo (title, detail, due, priority, source, kind, role, url, assignee)
  values (case when s.id is not null then 'Our email about ' || s.code || ' did not arrive' else 'Our email to a lead did not arrive' end,
    case p_reason when 'complaint' then 'They marked our email as spam, so we send them no more. Call or text them.' else 'Their email address sends our mail back. Call or text them and ask for the right one.' end,
    (now() at time zone 'America/Toronto')::date, 1, v_src, case when s.id is not null then 'sale' else 'lead' end, 'sales', case when s.id is not null then '/staff/sales/' || s.id else '/staff/leads/' || l.id end, coalesce(s.owner_id, l.owner_id));
  perform app.live_bump(array['todos']);
end $$;
select pg_temp.patch_fn('app.email_suppress(text, text)'::regprocedure, E'  return v_n;\n', E'  if p_reason in (''bounce'', ''complaint'') then perform app.mail_undelivered(v_address, p_reason); end if;\n  return v_n;\n');
-- a second reason is a new moment: the list below looks for the email just before it
select pg_temp.patch_fn('app.email_suppress(text, text)'::regprocedure, 'set reason = excluded.reason where', 'set reason = excluded.reason, created_at = now() where');
-- Amazon reports the mail of every sender of the account to one topic. Ours is a complaint about our own email, and a bounce of an address we wrote to.
create function app.ses_event(p_address text, p_reason text, p_message_id text, p_source text) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_to text := lower(btrim(coalesce(p_address, ''))); v_ours boolean;
begin
  if p_reason = 'complaint' then
    v_ours := exists (select 1 from app.notification_outbox where message_id = nullif(p_message_id, '')) or lower(btrim(coalesce(p_source, ''), ' <>')) ~ '@([a-z0-9-]+\.)*buybackprogram\.ca$';
  else
    v_ours := p_reason = 'bounce' and exists (select 1 from app.notification_outbox where lower(btrim(to_address)) = v_to and status = 'sent');
  end if;
  if v_ours then perform app.email_suppress(v_to, p_reason); end if;
  return v_ours;
end $$;
create index if not exists notification_outbox_message on app.notification_outbox (message_id) where message_id is not null;
create index if not exists notification_outbox_to on app.notification_outbox (lower(btrim(to_address)));
create function app.emails_undelivered(p jsonb) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'at', x.created_at, 'to', case when app.role_now() = 'admin' then x.to_address else regexp_replace(x.to_address, '^(.).*(@.*)$', '\1•••\2') end,
      'what', coalesce((select t.label from app.notification_type t where t.code = x.code), nullif(x.subject, ''), 'Email'),
      'why', case when x.reason = 'bounce' then 'The address sends mail back' when x.reason = 'complaint' then 'They marked our email as spam' else 'It could not be sent' end,
      'url', case when x.vars ->> 'sale_id' ~ '^[0-9a-f-]{36}$' then '/staff/sales/' || (x.vars ->> 'sale_id') when x.vars ->> 'lead_id' ~ '^[0-9a-f-]{36}$' then '/staff/leads/' || (x.vars ->> 'lead_id') end) order by x.created_at desc), '[]'::jsonb)
  from (select o.*, e.reason from app.notification_outbox o
         left join (app.email_suppression e cross join lateral (select b.id from app.notification_outbox b where lower(btrim(b.to_address)) = e.address and b.status = 'sent' and coalesce(b.sent_at, b.created_at) <= e.created_at
                     order by coalesce(b.sent_at, b.created_at) desc limit 1) back) on back.id = o.id and e.reason in ('bounce', 'complaint')
         where o.created_at > now() - interval '30 days' and (o.status = 'failed' or e.address is not null) and (o.category <> 'staff' or app.role_now() = 'admin')
         order by o.created_at desc limit 200) x $$;

-- ------------------------------------------------------------------ 5. a cancelled sale
-- offer_withdraw does the work for both sides; app.actor says who cancels
create function app.sale_cancel_by_seller(p_sale uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.sale;
begin
  select * into s from app.sale where id = p_sale for update;
  if s.status not in ('accepted', 'label_sent', 'dropoff_booked') then raise exception 'This sale can no longer be cancelled here. Write to us below.' using errcode = 'P0001'; end if;
  if not coalesce((p ->> 'have_it')::boolean, false) then raise exception 'Tick that you still have the device. Already sent it? Write to us below.' using errcode = 'P0001'; end if;
  perform set_config('app.actor', 'seller', true);
  return app.offer_withdraw(jsonb_build_object('id', s.id, 'reason', coalesce(nullif(trim(p ->> 'reason'), ''), 'The seller changed their mind')));
end $$;
select pg_temp.patch_fn('app.seller_act(text, uuid, uuid, text, jsonb)'::regprocedure, $o$    when 'final_accept' then$o$, $n$    when 'cancel' then return app.sale_cancel_by_seller(v, p);
    when 'final_accept' then$n$);
select pg_temp.patch_fn('app.offer_withdraw(jsonb)'::regprocedure, $o$perform app.notify('offer_withdrawn', app.sale_email(s), app.sale_vars(s), 'offer-withdrawn:' || s.id); end if;$o$,
  $n$perform app.notify(case when current_setting('app.actor', true) = 'seller' then 'sale_cancelled_by_seller' else 'offer_withdrawn' end, app.sale_email(s), app.sale_vars(s), 'offer-withdrawn:' || s.id); end if;
  if s.accepted_at is not null then
    perform app.notify_staff('staff_sale_cancelled', array['sales', 'intake', 'finance'], app.sale_vars(s) || jsonb_build_object('who', case when current_setting('app.actor', true) = 'seller' then 'The seller' else coalesce((select app.first_name(name) from app.staff where id = app.staff_now()), 'Our team') end,
      'to_void', case when s.label_sent_at is not null then concat_ws(' ', 'prepaid label', s.label_carrier, s.label_tracking) when s.route = 'pickup' then 'courier pickup' else '' end),
      'Sale cancelled: ' || s.code, '/staff/sales/' || s.id, 'normal', 'sale-cancelled:' || s.id);
  end if;$n$);

-- ------------------------------------------------------------------ 6. sell again
create function app.sell_again_ask(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.sale; n integer := 0; v_days integer := app.setting_num('sell_again_days', 60)::integer; v_to text;
begin
  -- the switch of the come-back emails, and the mailing address the law asks for in marketing email
  if v_days <= 0 or not app.setting_bool('comeback_enabled', true) or btrim(app.setting_text('company_address', '')) = '' then return 0; end if;
  for s in select x.* from app.sale x where x.status in ('paid_out', 'closed') and x.sell_again_at is null and x.paid_at <= p_now - make_interval(days => v_days) and x.paid_at > p_now - make_interval(days => v_days + 3) order by x.paid_at limit 100 loop
    exit when (select count(*) from app.notification_outbox where category = 'marketing' and created_at > p_now - interval '1 day') >= app.setting_num('marketing_per_day', 90);
    update app.sale set sell_again_at = p_now where id = s.id;
    v_to := lower(app.sale_email(s));
    continue when v_to is null or not app.may_market_email(v_to);
    continue when exists (select 1 from app.payout y where y.sale_id = s.id and y.status = 'failed');
    -- they came back by themselves, or got this email for another sale in the last half year
    continue when exists (select 1 from app.sale o where o.id <> s.id and o.created_at > s.paid_at and lower(app.sale_email(o)) = v_to)
      or exists (select 1 from app.lead l where lower(l.email) = v_to and l.created_at > s.paid_at)
      or exists (select 1 from app.notification_outbox o where o.code = 'sell_again' and o.to_address = v_to and o.created_at > p_now - interval '180 days');
    if app.notify('sell_again', v_to, app.sale_vars(s), 'sell-again:' || s.id) is not null then n := n + 1; end if;
  end loop;
  return n;
end $$;
select pg_temp.patch_fn('app.growth_tick()'::regprocedure, $o$  return jsonb_build_object('comeback', n_cb,$o$, $n$  return jsonb_build_object('sell_again', app.sell_again_ask(), 'comeback', n_cb,$n$);

-- ------------------------------------------------------------------ 7. only a phone number
-- Anyone can type a number here, so the text holds none of their words, goes once a day to a number and 100 times a day in all.
create function app.lead_text_confirm(p_phone text) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_sign text := coalesce(nullif(app.setting_text('notify_text_signer', ''), ''), 'Sales team');
begin
  -- Canada and the United States only: a number elsewhere costs more and is no customer of ours
  if p_phone !~ '^\+1[0-9]{10}$' or not app.setting_bool('texts_enabled', true) or not app.setting_bool('notify_text_urgent', true) or not app.text_allowed(p_phone) then return false; end if;
  if exists (select 1 from app.text_outbox where to_phone = p_phone and code is not null and created_at > now() - interval '1 day') or not app.rate_check('lead_text_confirm', 100, '1 day') then return false; end if;
  insert into app.text_outbox (to_phone, body, staff_name, code, send_after)
  values (p_phone, 'Thanks, we got your request and your number. A person calls you back. Anything to add? Reply here. - ' || v_sign, v_sign, 'contact_received', app.not_at_night());
  return true;
end $$;
select pg_temp.patch_fn('app.lead_capture(jsonb)'::regprocedure, $o$  v_summary := case v_kind$o$, $n$  if v_email is null then perform app.lead_text_confirm(v_phone); end if;
  v_summary := case v_kind$n$);
-- this text has no email beside it
select pg_temp.patch_fn('app.text_fall_back(uuid, text)'::regprocedure, $o$left('Not sent (' || p_why || '): the email of the same notice went', 200)$o$,
  $n$left('Not sent (' || p_why || ')' || case when t.code = 'contact_received' then ': they left no email address' else ': the email of the same notice went' end, 200)$n$);

-- ------------------------------------------------------------------ 9. a partner's commission
create function app.money_exact(p_cents integer) returns text language sql immutable set search_path = app, pg_temp as $$
  select case when p_cents % 100 = 0 then app.money(p_cents) else '$' || to_char(p_cents / 100.0, 'FM999,999,990.00') end $$;
create function app.partner_commission_told() returns trigger
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.notify('partner_commission_changed', new.contact_email, jsonb_build_object('partner_name', new.name, 'partner_token', new.token, 'old_price', app.money_exact(old.commission_cents), 'new_price', app.money_exact(new.commission_cents)),
    'partner-commission:' || new.id || ':' || extract(epoch from now())::bigint || ':' || new.commission_cents);
  return new;
end $$;
create trigger partner_commission_told after update of commission_cents on app.partner for each row
  when (new.commission_cents is distinct from old.commission_cents and new.active and new.contact_email is not null) execute function app.partner_commission_told();

-- ------------------------------------------------------------------ where a lead came from, in the list
select pg_temp.patch_fn('app.lead_row(app.lead)'::regprocedure, $o$'source', l.source,$o$, $n$'source', l.source, 'source_channel', l.source_channel, 'search_terms', l.search_terms,$n$);

insert into app.door_route (route, fn, roles, refusal) values
  ('staff_read:emails_undelivered', 'app.emails_undelivered', '{sales}', 'This is for Sales and administrators.'),
  ('staff_do:lead_decline', 'app.lead_decline', '{sales}', 'This is for Sales and administrators.'),
  ('staff_do:lead_ask_details', 'app.lead_ask_details', '{sales}', 'This is for Sales and administrators.');

revoke all on function app.sale_reminders(timestamptz), app.contact_given(text, uuid, text), app.contact_out_error(text, text), app.contact_out_check(text, text), app._lead_to_answer(uuid, text, integer, text), app.lead_answer_vars(app.lead),
  app.lead_decline(jsonb), app.lead_ask_details(jsonb), app.leads_waiting_again(timestamptz), app.mail_undelivered(text, text), app.ses_event(text, text, text, text), app.emails_undelivered(jsonb), app.sale_cancel_by_seller(uuid, jsonb),
  app.sell_again_ask(timestamptz), app.lead_text_confirm(text), app.money_exact(integer), app.partner_commission_told() from public, anon, authenticated, service_role;
grant execute on function app.ses_event(text, text, text, text) to service_role;
update app.schema_marker set version = 159, applied_at = now();
