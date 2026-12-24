-- 0096 Kit 0.50.0 (almash REQ-112, REQ-103): what the reference platform changed since kit 0.49, in one step with the bump.
--   1. A new academy section does not close the portal to staff who had finished (kit sql/learn-new-section.sql.tmpl).
--   2. Staff email a lead from the site (kit sql/lead-email.sql.tmpl).
--   3. Alerts about one person are one card (kit sql/alert-who.sql.tmpl).
--   4. The hub's customer lookup: the seller's company, the customer's id, and a customer asked for by id or email.
--   5. Investor emails are sent: they were queued as not written yet, so no job ever picked them up.
--   6. Seller payouts: the wallet pays what fits, a transfer that waits in Airwallex is never paid a second time, and a
--      payout that hangs is told. This site has its own payout table, so these are its own functions (kit
--      sql/airwallex-payout-proven.sql.tmpl is the pattern). A tried payout was already looked up, and a failed one already
--      went again under a new request id (awx_gen).
create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ==================================================================== 1. academy: a new section
create table app.academy_excused (
  staff_id   uuid not null references app.staff (id) on delete cascade,
  section_id uuid not null references app.academy_section (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (staff_id, section_id)
);
create index academy_excused_section on app.academy_excused (section_id);
comment on table app.academy_excused is 'Sections added to a path after this person had finished it: the academy gate does not ask for them.';
alter table app.academy_excused enable row level security;
revoke all on app.academy_excused from public, anon, authenticated, service_role;

select pg_temp.patch_fn('app.learn_gate(uuid)'::regprocedure,
  $old$and a.section_id = ps.section_id and a.passed)))$old$,
  $new$and a.section_id = ps.section_id and a.passed)
       and not exists (select 1 from app.academy_excused x where x.staff_id = p_staff and x.section_id = ps.section_id)))$new$);

select pg_temp.patch_fn('app.learn_seed(jsonb)'::regprocedure, $old$v_i integer;$old$, $new$v_i integer; v_done uuid[];$new$);
select pg_temp.patch_fn('app.learn_seed(jsonb)'::regprocedure,
  $old$  delete from app.academy_path where code not in ($old$,
  $new$  -- who has finished, before the paths change
  select coalesce(array_agg(s.id), '{}') into v_done from app.staff s
   where exists (select 1 from app.academy_path p join app.academy_path_section ps on ps.path_code = p.code where s.role = any (p.roles))
     and not exists (select 1 from app.academy_path p join app.academy_path_section ps on ps.path_code = p.code
                      where s.role = any (p.roles)
                        and not exists (select 1 from app.academy_attempt a where a.staff_id = s.id and a.section_id = ps.section_id and a.passed)
                        and not exists (select 1 from app.academy_excused x where x.staff_id = s.id and x.section_id = ps.section_id));
  delete from app.academy_path where code not in ($new$);
select pg_temp.patch_fn('app.learn_seed(jsonb)'::regprocedure,
  $old$  return jsonb_build_object('guides', (select count(*) from app.guide), 'sections',$old$,
  $new$  insert into app.academy_excused (staff_id, section_id)
  select distinct s.id, ps.section_id from app.staff s join app.academy_path p on s.role = any (p.roles) join app.academy_path_section ps on ps.path_code = p.code
   where s.id = any (v_done) and not exists (select 1 from app.academy_attempt a where a.staff_id = s.id and a.section_id = ps.section_id and a.passed)
  on conflict do nothing;
  return jsonb_build_object('guides', (select count(*) from app.guide), 'sections',$new$);

-- ==================================================================== 2. email a lead
-- what is this site's own
create function app.lead_email_to(p_staff uuid, p_id text) returns text
language plpgsql stable security definer set search_path = app, pg_temp as $$
declare l app.lead;
begin
  if app.role_now() not in ('admin', 'sales') then raise exception 'Emails to leads are sent by the people who work leads.' using errcode = '42501'; end if;
  select * into l from app.lead where id = p_id::uuid;
  if l.id is null or not app.lead_visible(l.owner_id, l.status) then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  -- calls first, the same rule as logging a reply by hand
  if l.phone is not null and l.first_reply_at is null and app.role_now() <> 'admin' then raise exception 'Call this seller first: they left a phone number. Log the call, then send the email.' using errcode = 'P0001'; end if;
  return l.email;
end $$;
create function app.lead_email_put(p_to text, p_subject text, p_html text, p_text text) returns void
language sql security definer set search_path = app, pg_temp as $$
  insert into app.notification_outbox (to_address, subject, html, body_text, category, rendered_at, reply_to) values (p_to, p_subject, p_html, p_text, 'transactional', now(), nullif(app.setting_text('site_email', ''), '')) $$;
create function app.lead_email_done(p_staff uuid, p_id text, p_subject text, p_body text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  -- the note, the first reply, new to contacted, the owner and the To do are the ones of a reply logged by hand
  perform app.lead_note_add(jsonb_build_object('id', p_id, 'kind', 'email', 'body', left('Emailed: ' || p_subject || E'\n\n' || p_body, 2000)));
  perform app.emit('lead_email', 'lead', p_id, '{}'::jsonb, 'Emailed a lead: ' || left(p_subject, 120), '/staff/leads/' || p_id);
end $$;
-- the kit's part
create table app.lead_email_sent (
  id        bigint generated always as identity primary key,
  lead_id   text not null check (length(lead_id) between 1 and 80),
  staff_id  uuid references app.staff (id) on delete set null,
  subject   text not null check (length(subject) between 1 and 200),
  body_hash text not null,
  sent_at   timestamptz not null default now()
);
create index lead_email_sent_lead on app.lead_email_sent (lead_id, sent_at desc);
create index lead_email_sent_staff on app.lead_email_sent (staff_id);
alter table app.lead_email_sent enable row level security;
revoke all on app.lead_email_sent from public, anon, authenticated;

-- p: id (the lead), subject and body as typed, html and text as the server made them from those (kit email, sendLeadEmail)
create function app.lead_email_send(p_staff uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  v_id text := left(btrim(coalesce(p ->> 'id', '')), 80);
  v_subject text := btrim(regexp_replace(coalesce(p ->> 'subject', ''), '\s+', ' ', 'g'));
  v_body text := btrim(replace(coalesce(p ->> 'body', ''), E'\r', ''), E' \n\t');
  v_to text; v_first boolean;
begin
  if p_staff is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if length(v_subject) not between 1 and 200 then raise exception 'Write a subject of up to 200 characters.' using errcode = 'P0001'; end if;
  if length(v_body) not between 2 and 20000 then raise exception 'Write a message of 2 to 20,000 characters.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'html', '') = '' or coalesce(p ->> 'text', '') = '' then raise exception 'The email was not made. Try again.' using errcode = 'P0001'; end if;
  v_to := nullif(lower(btrim(app.lead_email_to(p_staff, v_id))), '');
  if v_to is null then raise exception 'This lead left no email address.' using errcode = 'P0001'; end if;
  if not app.email_may_send(v_to, 'transactional') then raise exception 'Email to this address does not arrive. Reach them another way.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('lead_email:' || v_id, 0));
  -- Send tapped twice is one email
  if exists (select 1 from app.lead_email_sent where lead_id = v_id and staff_id = p_staff and body_hash = md5(v_subject || v_body) and sent_at > now() - interval '2 minutes') then
    return jsonb_build_object('ok', true, 'again', true);
  end if;
  if not app.rate_check('lead_email:' || p_staff, 60, '1 hour') then raise exception 'That is a lot of emails in one hour. Wait a little, then send the next one.' using errcode = 'P0001'; end if;
  v_first := not exists (select 1 from app.lead_email_sent where lead_id = v_id);
  insert into app.lead_email_sent (lead_id, staff_id, subject, body_hash) values (v_id, p_staff, v_subject, md5(v_subject || v_body));
  perform app.lead_email_put(v_to, v_subject, p ->> 'html', p ->> 'text');
  perform app.lead_email_done(p_staff, v_id, v_subject, v_body);
  return jsonb_build_object('ok', true, 'first', v_first);
end $$;
revoke all on function app.lead_email_send(uuid, jsonb), app.lead_email_to(uuid, text), app.lead_email_put(text, text, text, text), app.lead_email_done(uuid, text, text, text) from public, anon, authenticated, service_role;
-- the door
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_do:lead_note_add' then return app.lead_note_add(p);$o$, $n$    when 'staff_do:lead_note_add' then return app.lead_note_add(p);
    when 'staff_do:lead_email' then return app.lead_email_send(p_staff, p);$n$);


-- ==================================================================== 3. who an alert is about
create function app.alert_about(p_url text) returns table (visitor text, email text, phone text)
language sql stable security definer set search_path = app, pg_temp as $$
  select l.visitor, l.email, l.phone from app.lead l where l.id = substring(p_url from '^/staff/leads/([0-9a-f]{8}-[0-9a-f-]{27})')::uuid
  union all select c.visitor, coalesce(c.email, l.email), l.phone from app.chat c left join app.lead l on l.id = c.lead_id where c.id = substring(p_url from '^/staff/chats/([0-9a-f]{8}-[0-9a-f-]{27})')::uuid
  union all select l.visitor, coalesce(s.email, l.email), coalesce(s.phone, l.phone) from app.sale x left join app.lead l on l.id = x.lead_id left join app.seller s on s.id = x.seller_id where x.id = substring(p_url from '^/staff/sales/([0-9a-f]{8}-[0-9a-f-]{27})')::uuid
  union all select substring(p_url from '^/staff/visitors\?vid=([^&#]+)'), null, null where p_url ~ '^/staff/visitors\?vid=.' $$;
create index if not exists lead_visitor on app.lead (visitor);
create function app.alert_who(p_url text) returns text[]
language sql stable security definer set search_path = app, pg_temp as $$
  select array_agg(distinct md5(m.k || m.v)) from app.alert_about(p_url) a
  cross join lateral (values
    -- a browser two people gave their address in (a shared computer) joins nobody
    ('v:', case when (select count(distinct lower(l.email)) from app.lead l where l.visitor = a.visitor) < 2 then nullif(a.visitor, '') end),
    ('e:', nullif(lower(btrim(a.email)), '')),
    ('p:', case when length(regexp_replace(a.phone, '\D', '', 'g')) >= 10 then right(regexp_replace(a.phone, '\D', '', 'g'), 10) end)) m (k, v)
  where m.v is not null $$;
revoke all on function app.alert_who(text), app.alert_about(text) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.alerts_list(jsonb)'::regprocedure, $o$'url', url,$o$, $n$'url', url, 'who', app.alert_who(url),$n$);
select pg_temp.patch_fn('app.visitor_score(jsonb)'::regprocedure, $o$'/staff/visitors', 'visitors'$o$, $n$'/staff/visitors?vid=' || s.vid, 'visitors'$n$);

-- ==================================================================== 4. the hub's customer lookup
-- both halves of the union change in one step: a function with only one of them changed is refused
select pg_temp.patch_fn('app.customer_lookup(text)'::regprocedure,
  $o$l.status in ('new', 'contacted', 'qualified', 'quoted') open from app.lead l where l.phone = p_phone
    union all
    select 'sale', s.id, s.status, 'Sale ' || s.code || ': ' || s.title, s.created_at, '/staff/sales/' || s.id, coalesce(x.name, s.contact ->> 'name'), s.status not in ('closed', 'paid_out', 'declined', 'expired', 'returned', 'cancelled')
    from app.sale s$o$,
  $n$l.status in ('new', 'contacted', 'qualified', 'quoted') open, nullif(btrim(l.company), '') company, l.id customer from app.lead l where l.phone = p_phone
    union all
    select 'sale', s.id, s.status, 'Sale ' || s.code || ': ' || s.title, s.created_at, '/staff/sales/' || s.id, coalesce(x.name, s.contact ->> 'name'), s.status not in ('closed', 'paid_out', 'declined', 'expired', 'returned', 'cancelled'),
      nullif(btrim(s.contact ->> 'company'), ''), coalesce(s.lead_id, s.id)
    from app.sale s$n$);
select pg_temp.patch_fn('app.customer_lookup(text)'::regprocedure,
  $o$jsonb_build_object('found', true, 'name',$o$,
  $n$jsonb_build_object('found', true, 'id', (array_agg(customer order by created_at desc))[1],
    'company', left((array_agg(company order by created_at desc) filter (where company is not null))[1], 120), 'name',$n$);
select pg_temp.patch_fn('app.customer_lookup(text)'::regprocedure,
  $o$'created_at', created_at, 'url', url)$o$, $n$'created_at', created_at, 'open', open, 'url', url)$n$);

-- GET /customers/lookup?id= and ?email=: the hub's People page asks by the id GET /customers/changes gave it (a lead) or by
-- the id of a sale with no lead. Null when nobody has it.
create function app.customer_get(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
declare l app.lead; s0 app.sale; v_id uuid := (p ->> 'id')::uuid; v_email text := lower(btrim(p ->> 'email')); v_phone text; v_name text; v_company text; v_since timestamptz; v jsonb;
begin
  if v_id is not null then
    select * into l from app.lead where id = v_id;
    if l.id is null then select * into s0 from app.sale where id = v_id; end if;
  elsif v_email <> '' then
    select * into l from app.lead where lower(email) = v_email and status <> 'spam' order by created_at desc limit 1;
    if l.id is null then select s.* into s0 from app.sale s left join app.seller x on x.id = s.seller_id where lower(coalesce(x.email, s.contact ->> 'email')) = v_email order by s.created_at desc limit 1; end if;
  end if;
  if l.id is null and s0.id is null then return null; end if;
  select coalesce(l.name, x.name, s0.contact ->> 'name'), coalesce(l.phone, x.phone, s0.contact ->> 'phone'), lower(coalesce(l.email, x.email, s0.contact ->> 'email')),
         coalesce(nullif(btrim(l.company), ''), nullif(btrim(s0.contact ->> 'company'), '')), coalesce(l.created_at, s0.created_at)
    into v_name, v_phone, v_email, v_company, v_since from (select 1) one left join app.seller x on x.id = s0.seller_id;
  select jsonb_build_object('orders_count', count(*), 'open_orders', count(*) filter (where q.open), 'last_order_at', max(q.created_at),
      'lifetime_cents', coalesce(sum(q.final_cents) filter (where q.status in ('paid_out', 'closed')), 0),
      'open_items', coalesce(jsonb_agg(jsonb_build_object('kind', 'sale', 'number', q.code, 'status', q.status, 'url', '/staff/sales/' || q.id) order by q.created_at desc) filter (where q.open), '[]'::jsonb))
    into v from (
      select s.id, s.code, s.status, s.final_cents, s.created_at, s.status not in ('closed', 'paid_out', 'declined', 'expired', 'returned', 'cancelled') as open
        from app.sale s left join app.seller x on x.id = s.seller_id
       where s.id = s0.id or s.lead_id = l.id or (v_phone is not null and v_phone in (x.phone, s.contact ->> 'phone')) or (v_email <> '' and v_email in (lower(x.email), lower(s.contact ->> 'email')))) q;
  return v || jsonb_build_object('id', coalesce(l.id, s0.id), 'kind', case when l.id is null then 'customer' else 'lead' end, 'name', v_name, 'company', left(v_company, 120), 'since', v_since, 'currency', 'CAD',
    'consent', jsonb_build_object('email', case when exists (select 1 from app.email_suppression e where e.address = v_email and e.reason = 'unsubscribe') then 'withdrawn' when l.consent_marketing then 'granted' else 'none' end, 'text', 'none'),
    'flags', '[]'::jsonb, 'url', case when l.id is null then '/staff/sales/' || s0.id else '/staff/leads/' || l.id end);
end $$;
revoke all on function app.customer_get(jsonb) from public, anon, authenticated;
grant execute on function app.customer_get(jsonb) to service_role;

-- ==================================================================== 5. investor emails
select pg_temp.patch_fn('app.investor_mail_put(text, text, text, text)'::regprocedure, $o$(to_address, subject, html, body_text, category)$o$, $n$(to_address, subject, html, body_text, category, rendered_at)$n$);
select pg_temp.patch_fn('app.investor_mail_put(text, text, text, text)'::regprocedure, $o$p_html, p_text, 'account')$o$, $n$p_html, p_text, 'account', now())$n$);

-- ==================================================================== 6. seller payouts
-- A payout the claim will refuse (something stands in its way again, or its bank account is not the verified current one): it
-- is passed on, so the claim says why on the payout, but it reserves no money.
create function app.payout_awx_refused(p_id uuid) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.payout o where o.id = p_id and (
       (o.kind = 'payout' and o.request_id is null and coalesce(array_length(app.payout_blockers(o.sale_id), 1), 0) > 0)
    or not exists (select 1 from app.payout_bank b where b.id = o.bank_id and b.is_current and b.verified_at is not null))) $$;

-- p: {ids: [the due payouts in order], available_cents}. Answers {send, waiting, waiting_cents}. What does not fit stays on
-- Airwallex for the next run, and the Admins get one To do a day that closes itself.
create function app.payout_awx_fit(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare r record; v_left bigint := greatest((p ->> 'available_cents')::bigint, 0); v_send uuid[] := '{}'; v_n integer := 0; v_wait bigint := 0; v_title text;
begin
  if jsonb_array_length(coalesce(p -> 'ids', '[]')) > 0 and p ->> 'available_cents' is null then raise exception 'No wallet amount' using errcode = '22023'; end if;
  for r in select o.id, o.amount_cents, o.request_id from jsonb_array_elements_text(coalesce(p -> 'ids', '[]')) with ordinality x (id, n)
             join app.payout o on o.id = x.id::uuid order by x.n loop
    if app.payout_awx_refused(r.id) then v_send := v_send || r.id; continue; end if;
    -- one that was tried before may already be at Airwallex: it always goes on, so its answer is looked up
    if r.amount_cents <= v_left or r.request_id is not null then v_send := v_send || r.id; v_left := greatest(v_left - r.amount_cents, 0);
    else v_n := v_n + 1; v_wait := v_wait + r.amount_cents; end if;
  end loop;
  if v_n = 0 then
    update app.todo set done_at = now() where source = 'payout_wallet' and done_at is null;
  else
    v_title := format('Add $%s CAD to the Airwallex wallet: %s wait%s for money and go%s out in the next run after that', to_char((v_wait - v_left) / 100.0, 'FM999999990.00'),
      case when v_n = 1 then '1 payout' else v_n || ' payouts' end, case when v_n = 1 then 's' else '' end, case when v_n = 1 then 'es' else '' end);
    update app.todo set title = v_title where source = 'payout_wallet' and done_at is null and title <> v_title;
    if not exists (select 1 from app.todo t where t.source = 'payout_wallet' and (t.done_at is null or t.created_at > now() - interval '1 day')) then
      insert into app.todo (title, due, priority, source, kind, role, url) values (v_title, app.today_toronto(), 1, 'payout_wallet', 'money', 'admin', '/staff/payouts');
    end if;
  end if;
  return jsonb_build_object('send', to_jsonb(v_send), 'waiting', v_n, 'waiting_cents', v_wait);
end $$;

-- Every run, also with no key: a payout on Airwallex that will not move by itself is one To do for the Admins (who take it off
-- Airwallex), which closes by itself once the payout moves on. The same words are not told again within a day.
create function app.payout_awx_watch() returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_on boolean := (select on_ from app.payout_switch); v_n integer;
begin
  with k (source, title) as (
  select 'payout_awx:' || o.id, s.code || ': ' || case
      when o.transfer_id is not null then 'the payout was sent to Airwallex but is not paid. Look at the transfer in Airwallex before anything is sent again'
      when o.request_id is not null then 'the payout was tried and Airwallex may hold it. Do not pay it by hand: look for the transfer in Airwallex, then take it off Airwallex'
      when not v_on then 'the payout waits on Airwallex, and Airwallex payouts are off. Turn them on, or take it off Airwallex and send it by hand'
      else 'the payout on Airwallex is not sent: ' || coalesce(nullif(array_to_string(case when o.kind = 'payout' then app.payout_blockers(o.sale_id) end, '. '), ''), 'the bank account changed. Take it off Airwallex and prepare it again') end
    from app.payout o join app.sale s on s.id = o.sale_id
   where o.awx_queued_at is not null and o.status in ('ready', 'approved')
     and case when o.transfer_id is not null then o.awx_queued_at < now() - interval '10 days' or coalesce(o.awx_status, '') like 'APPROVAL\_%'
              when o.request_id is not null then (o.claimed_at is null or o.claimed_at < now() - interval '1 hour') and (not v_on or o.attempts >= 5 or app.payout_awx_refused(o.id))
              else not v_on or app.payout_awx_refused(o.id) end
  ), over as (
    update app.todo t set done_at = now() where t.done_at is null and t.source like 'payout\_awx:%' and not exists (select 1 from k where k.source = t.source)
  ), said as (
    update app.todo t set title = left(k.title, 300) from k where k.source = t.source and t.done_at is null and t.title <> left(k.title, 300)
  )
  insert into app.todo (title, due, priority, source, kind, role, url)
  select left(k.title, 300), app.today_toronto(), 1, k.source, 'money', 'admin', '/staff/payouts' from k
   where not exists (select 1 from app.todo t where t.source = k.source and (t.done_at is null or (t.done_at > now() - interval '1 day' and t.title = left(k.title, 300))));
  get diagnostics v_n = row_count;
  if v_n > 0 then perform app.live_bump(array['todos']); end if;
  return v_n;
end $$;
revoke all on function app.payout_awx_refused(uuid), app.payout_awx_fit(jsonb), app.payout_awx_watch() from public, anon, authenticated, service_role;
grant execute on function app.payout_awx_fit(jsonb), app.payout_awx_watch() to service_role;

-- A transfer that somebody refused or took back in Airwallex's own approval can still be approved there. Before, it came off
-- Airwallex at once and could be paid a second time by hand. Now it stays and is told; an Admin takes it off after checking.
select pg_temp.patch_fn('app.payout_awx_result(uuid, jsonb)'::regprocedure,
  $o$v_st in ('FAILED', 'CANCELLED', 'APPROVAL_REJECTED', 'APPROVAL_BLOCKED', 'APPROVAL_RECALLED') and r.status$o$, $n$v_st in ('FAILED', 'CANCELLED') and r.status$n$);
select pg_temp.patch_fn('app.payout_awx_release(jsonb)'::regprocedure,
  $o$  if y.transfer_id is not null then raise$o$, $n$  if y.transfer_id is not null and coalesce(y.awx_status, '') not like 'APPROVAL\_%' then raise$n$);
select pg_temp.patch_fn('app.payout_awx_release(jsonb)'::regprocedure,
  $o$    raise exception 'Check in Airwallex that no transfer has the request id % first, then tick the box.', y.request_id using errcode = 'P0001';$o$,
  $n$    if y.transfer_id is not null then raise exception 'Cancel the transfer % in Airwallex first, then tick the box.', y.transfer_id using errcode = 'P0001'; end if;
    raise exception 'Check in Airwallex that no transfer has the request id % first, then tick the box.', y.request_id using errcode = 'P0001';$n$);
select pg_temp.patch_fn('app.payout_awx_release(jsonb)'::regprocedure, $o$bank_id = null, request_id = null, attempts = 0$o$, $n$bank_id = null, transfer_id = null, awx_status = null, request_id = null, attempts = 0$n$);
select pg_temp.patch_fn('app.payout_awx_release(jsonb)'::regprocedure, $o$jsonb_build_object('request_id', y.request_id)$o$, $n$jsonb_build_object('request_id', y.request_id, 'transfer_id', y.transfer_id)$n$);

update app.schema_marker set version = 96, applied_at = now();
