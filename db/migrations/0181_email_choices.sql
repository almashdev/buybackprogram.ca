-- 0181_email_choices: each person chooses the emails and texts they get (sellers, business sellers, investors, staff), and
-- staff get an evening and a weekly digest beside the morning one (platform REQ-150). See docs/changes.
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

-- ------------------------------------------------------------------ the kinds a person sees on the page
-- rule: always (legal, security, a sale, money: never switched off), choose (the person's switch), consent (on only while
-- the person agreed: offers and news, and the shop emails, which keep their own records)
create table app.mail_choice (
  code     text primary key check (code ~ '^[a-z][a-z_]{2,30}$'),
  label    text not null check (length(label) between 3 and 60),
  help     text not null check (length(help) between 10 and 200),
  audience text[] not null check (cardinality(audience) > 0 and audience <@ array['seller', 'shop', 'investor', 'staff']),
  roles    text[] check (roles <@ array['sales', 'intake', 'finance', 'admin']),   -- staff: who it concerns (null: everybody); an Admin sees every one
  rule     text not null check (rule in ('always', 'choose', 'consent')),
  channels text[] not null default array['email'] check (cardinality(channels) > 0 and channels <@ array['email', 'text']),
  sort     integer not null,
  unique (code, rule)
);
insert into app.mail_choice (code, label, help, audience, roles, rule, channels, sort) values
  ('security', 'Sign-in and security', 'Sign-in links, a new password, and changes to your account.', array['seller', 'investor', 'staff'], null, 'always', array['email', 'text'], 10),
  ('legal', 'Agreements, documents and ID', 'A bill of sale, a document to sign, your ID check, and the signed copies.', array['seller', 'shop', 'investor', 'staff'], null, 'always', array['email', 'text'], 20),
  ('sale', 'Your sale and your requests', 'Answers to what you asked us, your offer, your label, your device and the final offer.', array['seller'], null, 'always', array['email', 'text'], 30),
  ('money', 'Payouts, invoices and receipts', 'Money sent to you, a payout that needs new details, and invoices.', array['seller', 'shop'], null, 'always', array['email', 'text'], 40),
  ('reminders', 'Reminders', 'An offer about to end, a drop-off or a call coming up, a label not used yet, a request you did not finish.', array['seller'], null, 'choose', array['email', 'text'], 50),
  ('chats', 'Copies of your chats', 'The words of a chat after it ends, and a note while your question waits.', array['seller'], null, 'choose', array['email'], 60),
  ('reviews', 'Review requests', 'We ask how it went after you are paid.', array['seller'], null, 'choose', array['email'], 70),
  ('rewards', 'Rewards', 'A new tier, or a bonus added to your next sale.', array['seller'], null, 'choose', array['email'], 80),
  ('prices', 'Price alerts', 'The price of a device you asked us to watch went up.', array['seller'], null, 'choose', array['email'], 90),
  ('offers', 'Offers and news from us', 'Prices that went up, holiday greetings and codes. Only if you agree to get them.', array['seller'], null, 'consent', array['email'], 100),
  ('shop', 'New devices in the shop', 'New devices of the kinds you asked about. At most one email a day.', array['seller', 'shop'], null, 'consent', array['email'], 110),
  ('investor_docs', 'New documents', 'A new document, or a new version, in your portal. Your portal always shows it.', array['investor'], null, 'choose', array['email'], 120),
  ('staff_work', 'Sales, devices and your access', 'A seller answered, a device needs a decision, a hold, or news about your own access.', array['staff'], null, 'always', array['email'], 130),
  ('staff_money', 'Payouts and the books', 'Payouts, approvals, disputes, statements and your commission.', array['staff'], null, 'always', array['email'], 140),
  ('staff_leads', 'New leads', 'A sell request, a bulk enquiry, a message, or a lead nobody took. Your alerts always show them.', array['staff'], array['sales'], 'choose', array['email'], 150),
  ('staff_messages', 'Chats and messages', 'A chat waits, or a seller or a lead wrote to us.', array['staff'], array['sales'], 'choose', array['email'], 160),
  ('staff_calls', 'Booked calls', 'A call was booked with you, or its time changed.', array['staff'], array['sales'], 'choose', array['email'], 170),
  ('staff_reviews', 'Reviews', 'A new review, here or on another site.', array['staff'], array['sales'], 'choose', array['email'], 180),
  ('staff_tests', 'Device tests', 'A seller finished the self-test, or our test differs from theirs.', array['staff'], array['sales', 'intake'], 'choose', array['email'], 190),
  ('staff_site', 'The site and its services', 'A check fails or recovers, a job failed, a limit is near, or texts are paused.', array['staff'], array['admin'], 'choose', array['email'], 200),
  ('staff_learning', 'Academy reminders', 'Lessons you have not finished yet.', array['staff'], null, 'choose', array['email'], 210),
  ('digest_morning', 'Morning digest', 'What waits for you today. Nothing is sent when nothing waits.', array['staff'], null, 'choose', array['email'], 220),
  ('digest_evening', 'Evening digest', 'What happened today and what is still open tonight.', array['staff'], null, 'choose', array['email'], 230),
  ('digest_weekly', 'Weekly digest', 'Last week in numbers, and what is stuck. Monday morning.', array['staff'], null, 'choose', array['email'], 240);

-- a switch somebody turned off. The rule is part of the key, so the table itself refuses a row for a kind that always comes.
create table app.mail_off (
  address text not null check (address = lower(btrim(address))),
  choice  text not null,
  rule    text not null default 'choose' check (rule = 'choose'),
  channel text not null check (channel in ('email', 'text')),
  at      timestamptz not null default now(),
  primary key (address, choice, channel),
  foreign key (choice, rule) references app.mail_choice (code, rule)
);
create index mail_off_choice on app.mail_off (choice, rule);
alter table app.mail_choice enable row level security;
alter table app.mail_off enable row level security;
revoke all on app.mail_choice, app.mail_off from public, anon, authenticated;

-- which kind each email belongs to. An email without one always comes, so nothing new is ever dropped by accident.
-- locks-ok: notification_type holds about 140 rows, so both updates take a few milliseconds
alter table app.notification_type add column choice text references app.mail_choice (code);
create index notification_type_choice on app.notification_type (choice);

insert into app.notification_type (code, audience, category, label) values
  ('staff_digest_evening', 'staff', 'staff', 'Evening digest'),
  ('staff_digest_weekly', 'staff', 'staff', 'Weekly digest');
update app.notification_type t set choice = v.choice from (values
  ('security', '^(account_|accounts_merged|seller_account_created)'),
  ('legal', '^(bill_of_sale_|document_|seller_identity_|data_wipe_certificate|staff_document_signed)'),
  ('money', '^(payout_|invoice_|bulk_statement_ready|partner_commission_changed)'),
  ('reminders', '^(offer_reminder|dropoff_reminder|label_reminder|sell_continue_request|call_soon)$'),
  ('chats', '^(chat_transcript|chat_still_waiting)$'),
  ('reviews', '^review_re(quest|minder)$'),
  ('rewards', '^rewards_'),
  ('prices', '^price_watch_up$'),
  ('shop', '^shop_new_devices$'),
  ('staff_money', '^staff_(payout_|commission_|ledger_|company_statement|approval_|dispute_)'),
  ('staff_leads', '^staff_(sell_request_|bulk_enquiry_new|contact_new)'),
  ('staff_messages', '^staff_(chat_waiting|seller_message|lead_email)$'),
  ('staff_calls', '^staff_call_'),
  ('staff_reviews', '^staff_(review_received|outside_review)$'),
  ('staff_tests', '^staff_(self_test_done|device_test_differs)$'),
  ('staff_site', '^staff_(site_|job_failed|usage_alert|texts_not_sending)'),
  ('staff_learning', '^staff_academy_nudge$'),
  ('digest_evening', '^staff_digest_evening$'),
  ('digest_weekly', '^staff_digest_weekly$'),
  ('digest_morning', '^staff_digest_(admin|sales|intake|finance)$')) v(choice, re) where t.code ~ v.re;
update app.notification_type set choice = case when audience = 'staff' then 'staff_work' when category = 'marketing' then 'offers' else 'sale' end where choice is null;

-- ------------------------------------------------------------------ the gate, where mail is queued
create function app.mail_choice_on(p_address text, p_code text, p_channel text) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select not exists (select 1 from app.mail_off f join app.notification_type t on t.choice = f.choice where t.code = p_code and f.address = lower(btrim(p_address)) and f.channel = p_channel)
$$;
-- every email passes here, whoever queues it: a row for a kind the person switched off is kept and never sent
create function app.mail_choice_gate() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if new.status = 'queued' and not app.mail_choice_on(new.to_address, coalesce(new.code, new.template), 'email') then
    new.status := 'suppressed';
    new.last_error := 'switched off by the person';
  end if;
  return new;
end $$;
-- by its name it runs after the template is known and before the Admin's own rules, so a switched off email is not held for a summary
create trigger notification_outbox_ab_choice before insert on app.notification_outbox for each row execute function app.mail_choice_gate();
select pg_temp.patch_fn('app.notify(text,text,jsonb,text)'::regprocedure, $o$    if app.text_allowed(v_phone)$o$, $n$    if app.mail_choice_on(v_to, p_code, 'text') and app.text_allowed(v_phone)$n$);
select pg_temp.patch_fn('app.text_fall_back(uuid,text)'::regprocedure, $o$then ': they left no email address' else$o$,
  $n$then ': they left no email address' when exists (select 1 from app.sale z where z.id = t.sale_id and not app.mail_choice_on(app.sale_email(z), t.code, 'email')) then ': they switched the email of this notice off' else$n$);
-- a new document: the portal shows it, the email follows the investor's choice
select pg_temp.patch_fn('app.investor(text,jsonb)'::regprocedure, $o$if v_email is not null then perform app.investor_mail_put(v_email$o$,
  $n$if v_email is not null and not exists (select 1 from app.mail_off f where f.address = lower(btrim(v_email)) and f.choice = 'investor_docs' and f.channel = 'email') then perform app.investor_mail_put(v_email$n$);
select pg_temp.patch_fn('app.seller_delete(uuid)'::regprocedure, $o$  delete from app.seller_device where seller_id = p_seller;$o$,
  $n$  delete from app.seller_device where seller_id = p_seller;
  delete from app.mail_off f using app.mail_choice c where c.code = f.choice and 'seller' = any (c.audience) and f.address = any (app.seller_emails(p_seller));$n$);

-- ------------------------------------------------------------------ the page
-- who an address is to us. Somebody who only asked the shop for news sees only what concerns them.
create function app.mail_who(p_email text) returns text[] language plpgsql stable security definer set search_path = app, pg_temp as $$
declare e text := lower(btrim(coalesce(p_email, ''))); v text[] := '{}';
begin
  if exists (select 1 from app.staff where lower(email) = e and active and suspended_at is null) then v := v || 'staff'::text; end if;
  if exists (select 1 from app.investor where lower(email) = e and status = 'active') then v := v || 'investor'::text; end if;
  if app.seller_for_email(e) is not null or exists (select 1 from app.lead where lower(email) = e) or exists (select 1 from app.sale where lower(btrim(contact ->> 'email')) = e)
    then v := v || 'seller'::text;
  elsif exists (select 1 from app.shop_news where email = e) then v := v || 'shop'::text; end if;
  return case when v = '{}' then array['seller'] else v end;
end $$;
create function app.mail_choice_rows(p_email text, p_audience text) returns setof app.mail_choice
language sql stable security definer set search_path = app, pg_temp as $$
  select c.* from app.mail_choice c
   where p_audience = any (c.audience)
     and (p_audience <> 'staff' or c.roles is null or exists (select 1 from app.staff s where lower(s.email) = lower(btrim(p_email)) and s.active and (s.owner or s.role = 'admin' or s.role = any (c.roles))))
     and (c.code <> 'shop' or exists (select 1 from app.shop_news n where n.email = lower(btrim(p_email)) and n.confirmed_at is not null))
$$;
-- why an email that needs consent cannot be switched on here
create function app.mail_choice_stop(p_email text, p_code text) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select case when exists (select 1 from app.email_suppression where address = lower(btrim(p_email)) and reason in ('bounce', 'complaint')) then 'Emails to this address came back or were marked as spam. Write to us to start them again.'
    when p_code = 'offers' and app.email_texted_stop(p_email) then 'You answered STOP to a text from us. Text START to the same number first.'
    when p_code = 'shop' and not (app.shop_news_form() ->> 'open')::boolean then 'The shop sends no emails right now.' end
$$;
create function app.mail_choice_now(p_email text, c app.mail_choice, p_channel text) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select case when not p_channel = any (c.channels) then null when c.rule = 'always' then true
    when c.code = 'offers' then app.may_market_email(p_email)
    when c.code = 'shop' then exists (select 1 from app.shop_news where email = lower(btrim(p_email)) and ended_at is null and confirmed_at is not null)
    else not exists (select 1 from app.mail_off f where f.address = lower(btrim(p_email)) and f.choice = c.code and f.channel = p_channel) end
$$;
create function app.mail_choices(p_email text, p_audience text[] default null) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('to', regexp_replace(lower(btrim(p_email)), '^(.).*(@.*)$', '\1•••\2'),
    'groups', (select coalesce(jsonb_agg(jsonb_build_object('audience', a.a, 'rows', (select jsonb_agg(jsonb_build_object('code', c.code, 'label', c.label, 'help', c.help, 'always', c.rule = 'always',
          'email', app.mail_choice_now(p_email, c, 'email'), 'text', app.mail_choice_now(p_email, c, 'text'),
          'stop', case when c.rule = 'consent' and not app.mail_choice_now(p_email, c, 'email') then app.mail_choice_stop(p_email, c.code) end) order by c.sort)
        from app.mail_choice_rows(p_email, a.a) c)) order by a.n), '[]'::jsonb)
      from unnest(coalesce(p_audience, app.mail_who(p_email))) with ordinality a(a, n)))
$$;

-- p: {"reminders": {"email": true, "text": false}, ...}: only the kinds that were on the page are sent, and only what differs changes
create function app.mail_choices_save(p_email text, p_audience text[], p jsonb, p_from text) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare e text := app.email_norm(p_email); v_aud text[] := coalesce(p_audience, app.mail_who(p_email)); k text; ch text; c app.mail_choice; v_on boolean; v_was boolean; v_stop text; n app.shop_news; v_changed text[] := '{}';
begin
  if e is null or e !~ '^[^@\s]+@[^@\s]+$' then raise exception 'That link is not valid. Open it from your latest email.' using errcode = 'P0001'; end if;
  if p_from not in ('link', 'account', 'investor', 'staff', 'app') or jsonb_typeof(p) is distinct from 'object' then raise exception 'Choose from the list.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('mail_choices:' || e));
  for k in select jsonb_object_keys(p) loop
    c := null;
    select r.* into c from unnest(v_aud) a(a) cross join lateral app.mail_choice_rows(e, a.a) r where r.code = k limit 1;
    if c.code is null or jsonb_typeof(p -> k) <> 'object' then raise exception 'Choose from the list.' using errcode = 'P0001'; end if;
    for ch in select jsonb_object_keys(p -> k) loop
      if not ch = any (c.channels) or jsonb_typeof(p -> k -> ch) <> 'boolean' then raise exception 'Choose from the list.' using errcode = 'P0001'; end if;
      v_on := (p -> k ->> ch)::boolean;
      v_was := app.mail_choice_now(e, c, ch);
      if c.rule = 'always' and not v_on then raise exception '% always come. They are about security, the law, a sale or money.', c.label using errcode = 'P0001'; end if;
      continue when v_on = v_was;
      if c.rule = 'consent' and v_on then
        v_stop := app.mail_choice_stop(e, c.code);
        if v_stop is not null then raise exception '%', v_stop using errcode = 'P0001'; end if;
      end if;
      if c.code = 'offers' then
        insert into app.contact_consent (email, brand_id, channel, status, basis) values (e, 'buyback', 'email', case when v_on then 'granted' else 'withdrawn' end, 'express');
        if v_on then delete from app.email_suppression where address = e and reason = 'unsubscribe'; else perform app.email_suppress(e, 'unsubscribe'); end if;
      elsif c.code = 'shop' then
        if v_on then
          -- the kinds they confirmed before; the signed link or the sign-in proves the address, so no second email asks again
          select * into n from app.shop_news where email = e and confirmed_at is not null order by confirmed_at desc limit 1;
          delete from app.shop_news where email = e and ended_at is null and confirmed_at is null;
          insert into app.shop_news (email, kinds, asked_kinds, consent_text, confirmed_at)
          values (e, n.kinds, n.kinds, 'Switched on again on the page Choose your emails: new devices in the shop, at most one email a day.', now());
          perform app.live_bump(array['shop']);
        else perform app.shop_news_end(e, 'stopped'); end if;
      elsif v_on then delete from app.mail_off where address = e and choice = c.code and channel = ch;
      else
        insert into app.mail_off (address, choice, channel) values (e, c.code, ch) on conflict do nothing;
        -- what already waits to go is stopped too
        if ch = 'email' then
          update app.notification_outbox o set status = 'suppressed', last_error = 'switched off by the person'
            from app.notification_type t where t.code = o.code and t.choice = c.code and o.status = 'queued' and lower(btrim(o.to_address)) = e;
        else
          update app.text_outbox x set status = 'dropped', outcome = 'Not sent: the person switched these texts off'
            from app.notification_type t where t.code = x.code and t.choice = c.code and x.status = 'queued' and x.to_phone in (select phone from app.seller where id = app.seller_for_email(e));
        end if;
      end if;
      v_changed := v_changed || (c.code || '.' || ch || case when v_on then ' on' else ' off' end);
    end loop;
  end loop;
  if v_changed <> '{}' then
    insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.staff_now()::text, p_from), 'email_choices',
      coalesce(app.staff_now(), app.seller_for_email(e), (select id from app.investor where lower(email) = e), (select id from app.staff where lower(email) = e))::text, jsonb_build_object('from', p_from, 'changed', v_changed));
  end if;
  return app.mail_choices(e, v_aud);
end $$;

-- staff: through the door, always for themselves. Admin: every kind, its emails and how many people switched it off.
create function app.my_emails(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.mail_choices((select email from app.staff where id = app.staff_now()), array['staff']) $$;
create function app.my_emails_save(p jsonb) returns jsonb language sql security definer set search_path = app, pg_temp as $$
  select app.mail_choices_save((select email from app.staff where id = app.staff_now()), array['staff'], p -> 'choices', case when p ->> 'from' = 'app' then 'app' else 'staff' end) $$;
create function app.mail_choices_admin(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_agg(jsonb_build_object('code', c.code, 'label', c.label, 'help', c.help, 'audience', c.audience, 'rule', c.rule, 'channels', c.channels,
      'emails', (select coalesce(jsonb_agg(t.label order by t.label), '[]'::jsonb) from app.notification_type t where t.choice = c.code),
      'email_off', case when c.code = 'offers' then (select count(*) from app.email_suppression where reason = 'unsubscribe')
                        when c.code = 'shop' then (select count(distinct n.email) from app.shop_news n where n.confirmed_at is not null and n.ended_at is not null and not exists (select 1 from app.shop_news m where m.email = n.email and m.ended_at is null))
                        else (select count(*) from app.mail_off f where f.choice = c.code and f.channel = 'email') end,
      'text_off', (select count(*) from app.mail_off f where f.choice = c.code and f.channel = 'text')) order by c.sort) from app.mail_choice c $$;
insert into app.door_route (route, fn, roles, refusal) values
  ('staff_read:my_emails', 'app.my_emails', null, null),
  ('staff_do:my_emails_save', 'app.my_emails_save', null, null),
  ('admin_read:mail_choices', 'app.mail_choices_admin', array['admin'], 'This is for administrators.');

-- ------------------------------------------------------------------ staff digests: evening and weekly
update app.setting set label = 'Morning digest: send each staff member what waits for them' where key = 'digest_enabled';
insert into app.setting (key, value, label, grp) values
  ('digest_evening_on', 'true', 'Evening digest: send each staff member what happened today and what is still open', 'email'),
  ('digest_evening_hour', '18', 'Evening digest: the hour it goes out (12 to 22, Toronto time)', 'email'),
  ('digest_weekly_on', 'true', 'Weekly digest: send each staff member last week in numbers, and what is stuck, on Monday', 'email'),
  ('digest_weekly_hour', '8', 'Weekly digest: the hour on Monday it goes out (6 to 12, Toronto time)', 'email'),
  ('digest_rows', '5', 'Evening and weekly digest: most lines of one kind. The rest is one line with a link to the list', 'email');
insert into app.admin_email_rule (template, mode, label) values ('staff_digest_evening', 'now', 'Evening digest'), ('staff_digest_weekly', 'now', 'Weekly digest') on conflict (template) do nothing;
-- a digest is one email at its own hour: the cap on emails at once never turns it into a line of another summary
select pg_temp.patch_fn('app.admin_email_route(text,text,text)'::regprocedure, $o$v_staff and at > now() - interval '1 hour') < 3 then$o$, $n$v_staff and at > now() - interval '1 hour') < 3 or p_template like 'staff\_digest\_%' then$n$);

-- the lines of one digest for one person: each opens the exact sale, lead, payout or check it is about
create function app.digest_lines(p_kind text, p_role text, p_staff uuid, p_now timestamptz) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
declare
  tz constant text := 'America/Toronto';
  d0 timestamptz := date_trunc('day', p_now at time zone tz) at time zone tz;
  d2 timestamptz := (date_trunc('day', p_now at time zone tz) + interval '2 days') at time zone tz;
  w1 timestamptz := date_trunc('week', p_now at time zone tz) at time zone tz;
  w0 timestamptz := (date_trunc('week', p_now at time zone tz) - interval '7 days') at time zone tz;
  wp timestamptz := (date_trunc('week', p_now at time zone tz) - interval '14 days') at time zone tz;
  v_max integer := least(greatest(app.setting_num('digest_rows', 5)::integer, 1), 20);
  sales boolean := p_role in ('sales', 'admin'); intake boolean := p_role in ('intake', 'admin'); finance boolean := p_role in ('finance', 'admin');
  v jsonb;
begin
  with item (sec, at, label, meta, path, more, list) as (
    -- evening: today
    select 1, s.accepted_at, s.code || ', ' || s.title, 'Accepted today, ' || app.money(s.offer_cents), '/staff/sales/' || s.id, 'more accepted today', '/staff/sales'
      from app.sale s where p_kind = 'evening' and sales and s.accepted_at >= d0 and s.accepted_at <= p_now and s.status <> 'cancelled'
    union all select 2, s.received_at, s.code || ', ' || s.title, 'Arrived today', '/staff/sales/' || s.id, 'more arrived today', '/staff/intake'
      from app.sale s where p_kind = 'evening' and p_role = 'admin' and s.received_at >= d0 and s.received_at <= p_now
    union all select 3, y.sent_at, s.code || ', ' || s.title, 'Paid today, ' || app.money(y.amount_cents), '/staff/sales/' || s.id, 'more paid today', '/staff/payouts'
      from app.payout y join app.sale s on s.id = y.sale_id where p_kind = 'evening' and finance and y.status = 'sent' and y.sent_at >= d0 and y.sent_at <= p_now
    -- evening: still open
    union all select 10, l.created_at, coalesce(app.first_name(nullif(btrim(l.name), '')), 'A visitor') || coalesce(', ' || nullif(l.device ->> 'model_name', ''), coalesce(', ' || nullif(l.company, ''), '')),
        case when l.owner_id is null then 'Nobody took this lead. ' else 'Waits for a reply. ' end || 'Came in ' || to_char(l.created_at at time zone tz, 'FMMonth FMDD, FMHH12:MI am'), '/staff/leads/' || l.id, 'more leads wait', '/staff/leads'
      from app.lead l where p_kind = 'evening' and sales and l.status = 'new' and l.source <> 'unfinished_form' and l.kind <> 'unfinished' and (p_role = 'admin' or l.owner_id is null or l.owner_id = p_staff)
    union all select 11, s.expires_at, s.code || ', ' || s.title, 'The offer ends ' || to_char(s.expires_at at time zone tz, 'FMMonth FMDD, FMHH12:MI am'), '/staff/sales/' || s.id, 'more offers end soon', '/staff/sales'
      from app.sale s where p_kind = 'evening' and p_role = 'sales' and s.status = 'offered' and s.expires_at > p_now and s.expires_at < d2
    union all select 12, b.starts_at, 'Call with ' || app.first_name(l.name), to_char(b.starts_at at time zone tz, 'FMMonth FMDD, FMHH12:MI am'), '/staff/leads/' || l.id, 'more calls are booked', '/staff/calls'
      from app.call_booking b join app.lead l on l.id = b.lead_id where p_kind = 'evening' and p_role = 'sales' and b.staff_id = p_staff and b.status = 'booked' and b.starts_at > p_now and b.starts_at < d2
    union all select 13, s.received_at, s.code || ', ' || s.title, 'On the bench since ' || app.day_text(s.received_at), '/staff/sales/' || s.id, 'more wait on the bench', '/staff/intake'
      from app.sale s where p_kind = 'evening' and p_role = 'intake' and s.status = 'received'
    union all select 14, s.dropoff_at, s.code || ', ' || s.title, 'Drop-off ' || to_char(s.dropoff_at at time zone tz, 'FMMonth FMDD, FMHH12:MI am'), '/staff/sales/' || s.id, 'more drop-offs are booked', '/staff/intake'
      from app.sale s where p_kind = 'evening' and p_role = 'intake' and s.status = 'dropoff_booked' and s.dropoff_at > p_now and s.dropoff_at < d2
    union all select 15, coalesce(s.return_due_by::timestamptz, s.updated_at), s.code || ', ' || s.title, 'Send it back' || coalesce(' by ' || to_char(s.return_due_by, 'FMMonth FMDD'), ''), '/staff/sales/' || s.id, 'more to send back', '/staff/intake'
      from app.sale s where p_kind = 'evening' and p_role = 'intake' and s.status = 'return_due'
    union all select 16, y.due_at, s.code || ', ' || s.title, app.money(y.amount_cents) || case when y.status = 'failed' then ', could not be sent' when y.status = 'ready' and y.needs_approval then ', waits for approval' else ', to send' end,
        '/staff/payouts?' || case when y.status = 'ready' and y.needs_approval then 'view=approve&' else '' end || 'on=' || y.id, 'more payouts are open', '/staff/payouts'
      from app.payout y join app.sale s on s.id = y.sale_id where p_kind = 'evening' and (p_role = 'finance' or (p_role = 'admin' and y.status = 'ready' and y.needs_approval)) and y.kind = 'payout' and y.status in ('due', 'ready', 'approved', 'failed')
    union all select 17, i.created_at, 'ID of ' || app.first_name(x.name), 'Waits since ' || to_char(i.created_at at time zone tz, 'FMMonth FMDD, FMHH12:MI am'), '/staff/identity?on=' || i.id, 'more IDs to check', '/staff/identity'
      from app.identity_check i join app.seller x on x.id = i.seller_id where p_kind = 'evening' and p_role = 'finance' and i.status = 'pending'
    union all select 18, k.since, k.name, 'This check fails since ' || to_char(k.since at time zone tz, 'FMMonth FMDD, FMHH12:MI am'), '/admin/health', 'more checks fail', '/admin/health'
      from app.site_check k where p_kind = 'evening' and p_role = 'admin' and not k.ok
    -- weekly: the numbers, each beside the week before
    union all select 20, w0, x.n || case when x.n = 1 then ' new lead' else ' new leads' end, x.b || ' the week before', '/staff/leads', '', ''
      from (select count(*) filter (where created_at >= w0) n, count(*) filter (where created_at < w0) b from app.lead where created_at >= wp and created_at < w1 and status <> 'spam' and kind <> 'unfinished') x where p_kind = 'weekly' and sales and x.n + x.b > 0
    union all select 21, w0, x.n || case when x.n = 1 then ' offer accepted' else ' offers accepted' end, x.b || ' the week before', '/staff/sales', '', ''
      from (select count(*) filter (where accepted_at >= w0) n, count(*) filter (where accepted_at < w0) b from app.sale where accepted_at >= wp and accepted_at < w1) x where p_kind = 'weekly' and sales and x.n + x.b > 0
    union all select 22, w0, x.n || case when x.n = 1 then ' sale arrived' else ' sales arrived' end, x.b || ' the week before', '/staff/intake', '', ''
      from (select count(*) filter (where received_at >= w0) n, count(*) filter (where received_at < w0) b from app.sale where received_at >= wp and received_at < w1) x where p_kind = 'weekly' and intake and x.n + x.b > 0
    union all select 23, w0, app.money(x.n::integer) || ' paid to sellers', app.money(x.b::integer) || ' the week before', '/staff/payouts', '', ''
      from (select coalesce(sum(amount_cents) filter (where sent_at >= w0), 0) n, coalesce(sum(amount_cents) filter (where sent_at < w0), 0) b from app.payout where status = 'sent' and sent_at >= wp and sent_at < w1) x where p_kind = 'weekly' and finance and (x.n <> 0 or x.b <> 0)
    -- weekly: what is stuck
    union all select 30, l.created_at, coalesce(app.first_name(nullif(btrim(l.name), '')), 'A visitor') || coalesce(', ' || nullif(l.device ->> 'model_name', ''), coalesce(', ' || nullif(l.company, ''), '')), 'No reply since ' || app.day_text(l.created_at), '/staff/leads/' || l.id, 'more leads had no reply', '/staff/leads'
      from app.lead l where p_kind = 'weekly' and sales and l.status = 'new' and l.created_at < p_now - interval '2 days' and l.source <> 'unfinished_form' and l.kind <> 'unfinished' and (p_role = 'admin' or l.owner_id is null or l.owner_id = p_staff)
    union all select 31, s.accepted_at, s.code || ', ' || s.title, case s.status when 'label_sent' then 'The label of ' || app.day_text(s.label_sent_at) || ' is not used' else 'The drop-off of ' || app.day_text(s.dropoff_at) || ' was missed' end, '/staff/sales/' || s.id, 'more devices did not arrive', '/staff/sales'
      from app.sale s where p_kind = 'weekly' and (sales or intake) and app.sale_late(s)
    union all select 32, s.received_at, s.code || ', ' || s.title, 'On the bench since ' || app.day_text(s.received_at), '/staff/sales/' || s.id, 'more wait on the bench', '/staff/intake'
      from app.sale s where p_kind = 'weekly' and intake and s.status = 'received' and s.received_at < p_now - interval '2 days'
    union all select 33, y.due_at, s.code || ', ' || s.title, app.money(y.amount_cents) || ', late since ' || app.day_text(y.due_at), '/staff/payouts?on=' || y.id, 'more payouts are late', '/staff/payouts'
      from app.payout y join app.sale s on s.id = y.sale_id where p_kind = 'weekly' and finance and y.kind = 'payout' and app.payout_late(y)
    union all select 34, x.respond_by::timestamptz, x.number || ', ' || app.money(x.amount_cents), 'Answer by ' || to_char(x.respond_by, 'FMMonth FMDD'), '/staff/disputes/' || x.id, 'more disputes are open', '/staff/disputes'
      from app.dispute x where p_kind = 'weekly' and finance and x.status = 'open'
  ), ranked as (
    -- what happened today and the numbers: newest first; what waits: the oldest, or the nearest hour, first
    select i.*, row_number() over (partition by sec order by case when sec < 10 then -extract(epoch from at) else extract(epoch from at) end, path) rn, count(*) over (partition by sec) n from item i
  ), line as (
    select sec, rn, label, meta, path from ranked where rn <= v_max
    union all select sec, v_max + 1, (n - v_max) || ' ' || more, 'Open the list', list from ranked where rn = v_max + 1
  )
  select coalesce(jsonb_agg(jsonb_build_object('label', label, 'count', meta, 'url', 'https://buybackprogram.ca' || path) order by sec, rn), '[]'::jsonb) into v from line;
  return v;
end $$;

-- every 15 minutes: within two hours of the set hour, once a day (evening) or once a week (weekly) a person
create function app.digests_tick(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  l timestamp := p_now at time zone 'America/Toronto'; h integer := extract(hour from l); v_kind text; st app.staff; v_role text; v_key text; v_items jsonb; n integer := 0; v_from integer;
begin
  foreach v_kind in array array['evening', 'weekly'] loop
    v_from := case v_kind when 'evening' then least(greatest(app.setting_num('digest_evening_hour', 18)::integer, 12), 22) else least(greatest(app.setting_num('digest_weekly_hour', 8)::integer, 6), 12) end;
    continue when not app.setting_bool('digest_' || v_kind || '_on', true) or h < v_from or h > v_from + 1 or (v_kind = 'weekly' and extract(isodow from l) <> 1);
    for st in select * from app.staff where active and suspended_at is null and not app.staff_is_agent(id) order by id loop
      v_key := 'digest-' || v_kind || ':' || st.id || ':' || to_char(l, 'YYYY-MM-DD');
      continue when not app.mail_choice_on(st.email, 'staff_digest_' || v_kind, 'email') or exists (select 1 from app.notification_outbox where dedupe_key = v_key);
      v_role := case when st.owner then 'admin' else st.role end;
      v_items := app.digest_lines(v_kind, v_role, st.id, p_now);
      continue when jsonb_array_length(v_items) = 0;
      perform app.notify('staff_digest_' || v_kind, st.email, jsonb_build_object('first_name', app.first_name(st.name), 'role_name', initcap(v_role), 'items', v_items,
        'day', case v_kind when 'evening' then to_char(l, 'FMMonth FMDD') else to_char(date_trunc('week', l) - interval '7 days', 'FMMonth FMDD') || ' to ' || to_char(date_trunc('week', l) - interval '1 day', 'FMMonth FMDD') end,
        'count_line', jsonb_array_length(v_items) || case when jsonb_array_length(v_items) = 1 then ' line' else ' lines' end), v_key);
      n := n + 1;
    end loop;
  end loop;
  return n;
end $$;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p where p.pronamespace = 'app'::regnamespace
      and p.proname in ('mail_choice_on', 'mail_choice_gate', 'mail_who', 'mail_choice_rows', 'mail_choice_stop', 'mail_choice_now', 'mail_choices', 'mail_choices_save', 'my_emails', 'my_emails_save', 'mail_choices_admin', 'digest_lines', 'digests_tick') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
  end loop;
end $$;
grant execute on function app.mail_choices(text, text[]), app.mail_choices_save(text, text[], jsonb, text), app.digests_tick(timestamptz) to service_role;

update app.schema_marker set version = 181, applied_at = now();
