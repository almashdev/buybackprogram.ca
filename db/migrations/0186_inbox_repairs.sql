-- 0186: repairs of the one inbox (0173, 0181), and a payout that came back is posted again when it is sent again (almash REQ-150). See docs/changes/2027-01-02-0186_inbox_repairs.md.
--   1. Calls first, also for an email from the inbox. 2. One answer is an answer: no agent writes a second one. 3. One truth for who has a conversation.
--   4. and 5. The number in the menu and the list of a large inbox are fast. 6. A To do opens for the person it is for. 7. A reply sent twice is one
--   message. 8. Sales find a hidden address or number only when they know all of it. 9. Messages of the same moment keep one order.
--   10. The books: a payout sent, back and sent again, any number of times; paid back expenses are posted again (0183 and 0184 had taken the same number).
-- locks-ok: new columns without a rewrite, and indexes on tables of a shop that is not open yet: milliseconds.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ---------------------------------------------------------------- 1. calls first
-- inbox:lead:<id> is the lead itself: the same checks, the same note, one record of what was sent
select pg_temp.patch_fn('app.lead_email_send(uuid,jsonb)'::regprocedure, $o$  if p_staff is null then raise$o$, $n$  if v_id like 'inbox:lead:%' then v_id := substr(v_id, 12); end if;
  if p_staff is null then raise$n$);
select pg_temp.patch_fn('app.lead_email_to(uuid,text)'::regprocedure, $o$  if p_id not like 'inbox:%' then return$o$, $n$  if p_id like 'inbox:lead:%' then return app._lead_email_to(p_staff, substr(p_id, 12)); end if;
  if p_id not like 'inbox:%' then return$n$);
-- and every other conversation keeps to the rule for each lead in it that still waits for its first call. A lead whose sale goes on needs no first call, and a
-- message on a sale is about the sale
create function app._inbox_call_first(p_conv text) returns boolean language sql stable set search_path = app, pg_temp as $$
  select coalesce(app.role_now() <> 'admin', false) and p_conv not like 'sale:%' and exists (select 1 from app.lead l where l.phone is not null and l.first_reply_at is null and l.id = any ((select app._inbox_ids(array_agg(a.conv), 'lead') from app._inbox_thread(p_conv) a)::uuid[])
    and l.status in ('new', 'contacted', 'qualified', 'quoted') and l.merged_into is null and l.source <> 'unfinished_form' and l.kind not in ('unfinished', 'game')
    and not exists (select 1 from app.sale s where s.lead_id = l.id and s.status not in ('requested', 'offered', 'declined', 'expired', 'cancelled'))) $$;
select pg_temp.patch_fn('app.lead_email_to(uuid,text)'::regprocedure, $o$  return case when v_person = v_conv then$o$, $n$  if app._inbox_call_first(v_conv) then raise exception 'Call this seller first: they left a phone number. Log the call, then send the email.' using errcode = 'P0001'; end if;
  return case when v_person = v_conv then$n$);

-- ---------------------------------------------------------------- 2. one answer is an answer
-- answered_at: a person answered somebody in this conversation, by whatever way. Apart from done_at, which "undone" takes back
alter table app.inbox_state add column answered_at timestamptz;
select pg_temp.patch_fn('app._agent_inbox()'::regprocedure, $o$d.done_by is not null and d.done_at >= v.at)$o$, $n$(d.done_by is not null and d.done_at >= v.at or d.answered_at >= v.at))$n$);
-- an email from the inbox to the same address counts like one from the page of a lead
select pg_temp.patch_fn('app._lead_mail_waits()'::regprocedure, $o$d.done_by is not null and d.done_at >= m.created_at)
   order by m.lead_id, m.created_at$o$, $n$(d.done_by is not null and d.done_at >= m.created_at or d.answered_at >= m.created_at))
     and not exists (select 1 from app.notification_outbox o join app.lead_email_sent e on e.outbox_id = o.id where lower(btrim(o.to_address)) = lower(btrim(l.email)) and e.lead_id like 'inbox:%' and e.sent_at >= m.created_at and not app.staff_is_agent(e.staff_id))
   order by m.lead_id, m.created_at, m.id$n$);
-- the other leads in the conversation were reached too. Not a new one with a number nobody called: calls first. One nobody had is theirs, as after an email or a call
create or replace function app._inbox_lead_answered(p_staff uuid, p_lead text) returns void language plpgsql set search_path = app, pg_temp as $$
begin
  update app.lead set first_reply_at = now(), last_contact_at = now(), status = 'contacted', owner_id = coalesce(owner_id, p_staff), claimed_at = coalesce(claimed_at, now()), next_step = 'Send the offer', updated_at = now()
   where id = p_lead::uuid and status = 'new' and first_reply_at is null and merged_into is null and source <> 'unfinished_form' and (phone is null or kind = 'chat' or app.role_now() = 'admin');
  if found then update app.todo set done_at = now() where source = 'lead_unanswered:' || p_lead and done_at is null; return; end if;
  update app.lead set last_contact_at = now(), owner_id = coalesce(owner_id, p_staff), claimed_at = coalesce(claimed_at, now()), updated_at = now()
   where id = p_lead::uuid and status in ('contacted', 'qualified', 'quoted') and merged_into is null;
end $$;

-- ---------------------------------------------------------------- 3. who has a conversation
-- While a lead, a chat or a sale is open, its own owner says who has it, and nothing else does. app.inbox_state.assigned_to is for what has no owner of its
-- own: an email nobody made a lead of, the page of a customer, what is closed
create function app._inbox_held(p_convs text[] default null) returns table (conv text, owner uuid) language sql stable set search_path = app, pg_temp as $$
  select 'lead:' || l.id, l.owner_id from app.lead l where l.status not in ('won', 'lost', 'spam') and l.merged_into is null and (p_convs is null or l.id = any ((select app._inbox_ids(p_convs, 'lead'))::uuid[]))
  union all select 'chat:' || c.id, c.owner_id from app.chat c where c.status <> 'closed' and (p_convs is null or c.id = any ((select app._inbox_ids(p_convs, 'chat'))::uuid[]))
  union all select 'sale:' || s.id, s.owner_id from app.sale s where s.status not in ('paid_out', 'closed', 'declined', 'expired', 'returned', 'cancelled') and (p_convs is null or s.id = any ((select app._inbox_ids(p_convs, 'sale'))::uuid[])) $$;
select pg_temp.patch_fn('app._inbox_all(text[])'::regprocedure, $o$left join made d on d.conv = c.conv left join$o$, $n$left join made d on d.conv = c.conv left join app._inbox_held(p_convs) w on w.conv = c.conv left join$n$);
select pg_temp.patch_fn('app._inbox_all(text[])'::regprocedure, $o$s.link_to, s.assigned_to, s.done_at$o$, $n$s.link_to, case when w.conv is not null then w.owner else s.assigned_to end as assigned_to, s.done_at$n$);
-- a large inbox sees a new owner as a change too
create or replace function app._inbox_sigs(p_convs text[] default null) returns table (conv text, sig bigint) language sql stable set search_path = app, pg_temp set jit = off as $$
  select r.conv, r.sig # coalesce(hashtextextended(coalesce(w.owner::text, 'nobody'), 0), 0) from (select x.conv, bit_xor(hash_record_extended(x, 0)) # count(*) as sig from app._inbox_raw(p_convs) x group by x.conv) r
    left join app._inbox_held(p_convs) w on w.conv = r.conv $$;
-- a sale is given to another person by an Admin only (the commission goes with it), so a colleague's sale is not taken from the inbox either
create function app._inbox_sale_do(p_staff uuid, p_sale text, p_do text) returns void language plpgsql set search_path = app, pg_temp as $$
declare s app.sale; v_name text;
begin
  select * into s from app.sale where id = p_sale::uuid for update;
  if s.id is null or not exists (select 1 from app._inbox_held(array['sale:' || p_sale])) then return; end if;
  if p_do = 'release' then update app.sale set owner_id = null, updated_at = now() where id = s.id and owner_id = p_staff;
  elsif s.owner_id is distinct from p_staff then
    select name into v_name from app.staff where id = s.owner_id and active and suspended_at is null;
    if found and app.role_now() is distinct from 'admin' then raise exception '% has sale %. An Admin can give it to you.', coalesce(v_name, 'A colleague'), s.code using errcode = 'P0001'; end if;
    update app.sale set owner_id = p_staff, updated_at = now() where id = s.id;
  end if;
  perform app.live_bump(array['sales']);
end $$;
select pg_temp.patch_fn('app.inbox_do(uuid,jsonb)'::regprocedure, $o$      update app.inbox_state set assigned_to = p_staff where conv = any (v_convs);$o$, $n$      update app.inbox_state set assigned_to = case when conv not in (select w.conv from app._inbox_held(v_convs) w) then p_staff end where conv = any (v_convs);
      for v_conv in select c from unnest(v_convs) c where c like 'sale:%' loop perform app._inbox_sale_do(p_staff, substr(v_conv, 6), v_do); end loop;$n$);
select pg_temp.patch_fn('app.inbox_do(uuid,jsonb)'::regprocedure, $o$      update app.inbox_state set assigned_to = null where conv = any (v_convs);$o$, $n$      update app.inbox_state set assigned_to = null where conv = any (v_convs);
      for v_conv in select c from unnest(v_convs) c where c like 'sale:%' loop perform app._inbox_sale_do(p_staff, substr(v_conv, 6), v_do); end loop;$n$);
-- somebody answered: the watch stops, leads in the thread were reached, and it is theirs when nobody had it. Only what this person may see is answered by it.
-- An answer does not make a sale theirs: that decides who earns on it, so they take it
create or replace function app._inbox_after(p_staff uuid, p_conv text, p_skip text default null) returns void language plpgsql set search_path = app, pg_temp as $$
declare v_rows app.inbox_at[]; v_key text; v_convs text[]; v_seen text[]; r record;
begin
  select array_agg(a), min(a.key), array_agg(distinct a.conv) into v_rows, v_key, v_convs from app._inbox_thread(p_conv) a;
  if v_key is null then return; end if;
  delete from app.inbox_wait where key = v_key;
  -- an agent answered one message, not all of them
  if app._inbox_agent(p_staff) then return; end if;
  -- sees, not the lead itself: a lead an email became has the seller of the lead it answers, and nobody else would answer it
  select coalesce(array_agg(distinct a.conv), '{}') into v_seen from unnest(v_rows) a where app._inbox_sees(p_staff, case when app._inbox_is_person(v_key) then v_key end, a.sees);
  insert into app.inbox_state as s (conv, answered_at) select c, now() from unnest(v_seen) c on conflict (conv) do update set answered_at = excluded.answered_at;
  if not exists (select 1 from unnest(v_rows) a where a.assigned_to <> p_staff) then
    update app.inbox_state set assigned_to = p_staff where conv = any (v_seen) and conv not in (select w.conv from app._inbox_held(v_seen) w);
  end if;
  foreach v_key in array v_seen loop
    perform app._inbox_settle(p_staff, v_key, now());
    if v_key like 'lead:%' and v_key is distinct from p_skip then perform app._inbox_lead_answered(p_staff, substr(v_key, 6)); end if;
  end loop;
  if app._inbox_ready() then perform app._inbox_refresh(v_convs); end if;
  perform app.live_bump(array['chats', 'leads', 'todos']);
end $$;

-- ---------------------------------------------------------------- 4. the number in the menu
-- which of these leads a person may read: the one rule, for one lead or for thousands in one query
create function app._inbox_seen(p_staff uuid, p_leads text[]) returns setof text language plpgsql stable set search_path = app, pg_temp as $$
declare v_role text := coalesce(app.role_now(), (select case when s.owner then 'admin' else s.role end from app.staff s where s.id = p_staff and s.active));
begin
  if v_role = 'admin' then return query select unnest(p_leads); return; end if;
  if v_role is distinct from 'sales' then return; end if;
  return query with q as materialized (select distinct x::uuid as id from unnest(p_leads) x)
    select l.id::text from q join app.lead l on l.id = q.id where l.owner_id = p_staff or l.owner_id is null and l.status in ('new', 'contacted', 'qualified', 'quoted')
    union select q.id::text from q where q.id in (select c.lead_id from app.chat c) or q.id in (select s.lead_id from app.sale s);
end $$;
create or replace function app._inbox_sees(p_staff uuid, p_person text, p_lead text) returns boolean language plpgsql stable set search_path = app, pg_temp as $$
begin
  if p_lead is not null then return exists (select 1 from app._inbox_seen(p_staff, array[p_lead])); end if;
  return coalesce(coalesce(app.role_now(), (select case when s.owner then 'admin' else s.role end from app.staff s where s.id = p_staff and s.active)) in ('admin', 'sales'), false);
end $$;
create or replace function app.inbox_waiting(p_staff uuid) returns integer language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  if app.role_now() = 'admin' then return (select count(*) from (select 1 from app.inbox_wait w group by w.key having max(w.in_at) > coalesce(max(w.out_at), '-infinity')) t); end if;
  return (with v as materialized (select s from app._inbox_seen(p_staff, (select array_agg(distinct w.lead) from app.inbox_wait w where w.lead <> '')) s)
    select count(*) from (select 1 from app.inbox_wait w where case when w.lead = '' then (select app._inbox_sees(p_staff, null, null)) else w.lead in (select v.s from v) end
      group by w.key having max(w.in_at) > coalesce(max(w.out_at), '-infinity')) t);
end $$;
-- the same question for the rows of a list. And 9: of two messages of one moment, always the same one is the newest
select pg_temp.patch_fn('app._inbox_threads(uuid,app.inbox_at[])'::regprocedure, $o$from (select distinct x.person, x.sees from r x) q where app._inbox_sees(p_staff, q.person, q.sees))$o$,
  $n$from (select distinct x.person, x.sees from r x) q where case when q.sees is null then (select app._inbox_sees(p_staff, null, null)) else q.sees in (select app._inbox_seen(p_staff, (select array_agg(distinct x.sees) from r x where x.sees is not null))) end)$n$);
select pg_temp.patch_fn('app._inbox_threads(uuid,app.inbox_at[])'::regprocedure, $o$order by a.last_at desc)$o$, $n$order by a.last_at desc, a.conv, a.channel, a.ours_last, a.words)$n$);
select pg_temp.patch_fn('app._inbox_threads(uuid,app.inbox_at[])'::regprocedure, $o$(array_agg(a.assigned_to) filter$o$, $n$(array_agg(a.assigned_to order by a.last_at desc, a.conv) filter$n$);

-- ---------------------------------------------------------------- 5. the list of a large inbox
create index lead_created on app.lead (created_at);
create index lead_first_reply on app.lead (first_reply_at) where first_reply_at is not null;
create index lead_claimed on app.lead (claimed_at) where claimed_at is not null;
create index lead_note_at on app.lead_note (at);
create index sale_message_at on app.sale_message (at);
create index inbound_email_created on app.inbound_email (created_at);
create index inbound_email_filed on app.inbound_email (filed_at) where filed_at is not null;
create index lead_email_sent_at on app.lead_email_sent (sent_at);
create index chat_last on app.chat (last_at);
-- forms and sales with something new since then, from those indexes. Too many is fine, a missing one is found by the minute job
create function app._inbox_own_since(p_since timestamptz) returns setof text language sql stable set search_path = app, pg_temp as $$
  select 'lead:' || l.id from app.lead l where l.created_at >= p_since or l.first_reply_at >= p_since or l.claimed_at >= p_since
  union select 'lead:' || n.lead_id from app.lead_note n where n.at >= p_since
  union select 'lead:' || e.lead_id from app.inbound_email e where e.created_at >= p_since and e.lead_id is not null
  union select 'sale:' || m.sale_id from app.sale_message m where m.at >= p_since $$;
select pg_temp.patch_fn('app._inbox_fresh()'::regprocedure, $o$select o.conv from app._inbox_own() o where greatest(o.in_at, o.out_at, o.last_at) >= v_since$o$, $n$select app._inbox_own_since(v_since)$n$);

-- ---------------------------------------------------------------- 8. the search
-- Sales see an address or a number hidden, so they find it only when they have all of it. A name that is an address or a number is one
-- p_t: app._inbox_like of it. p_n: its ten digits, for who needs all of it (null: part of it will do). No "set": then it is folded into the query that
-- asks it for each row, which is ten times as fast
create function app._inbox_like(p_q text) returns text language sql immutable set search_path = pg_catalog as $$ select '%' || replace(replace(replace(p_q, '\', '\\'), '%', '\%'), '_', '\_') || '%' $$;
create function app._inbox_hit(p_q text, p_t text, p_n text, p_whole boolean, p_name text, p_email text, p_phone text, p_words text) returns boolean language sql immutable as $$
  select coalesce(pg_catalog.lower(p_words) like p_t, false) or coalesce(pg_catalog.lower(p_name) like p_t and (not p_whole or app._inbox_mask(p_name) = p_name), false)
      or case when p_whole then coalesce(pg_catalog.lower(pg_catalog.btrim(p_email)) = p_q, false) or coalesce(pg_catalog.lower(pg_catalog.btrim(p_name)) = p_q, false) or coalesce(p_n is not null and pg_catalog.right(pg_catalog.regexp_replace(p_phone, '\D', '', 'g'), 10) = p_n, false)
        else coalesce(pg_catalog.lower(p_email) like p_t, false) or coalesce(pg_catalog.lower(p_phone) like p_t, false) end $$;
create or replace function app._inbox_find(p_text text) returns table (key text, label text, detail text) language sql stable set search_path = app, pg_temp as $$
  with q as (select lower(btrim(p_text)) as w, app._inbox_like(lower(p_text)) as t, app.role_now() is distinct from 'admin' as whole,
    case when app.role_now() is distinct from 'admin' then app._inbox_digits(p_text) when length(regexp_replace(p_text, '\D', '', 'g')) >= 7 then right(regexp_replace(p_text, '\D', '', 'g'), 10) end as n)
  (select 'seller:' || y.id, coalesce(nullif(btrim(y.name), ''), 'Seller'), 'Seller since ' || to_char(y.created_at at time zone 'America/Toronto', 'Mon FMDD, YYYY') from app.seller y, q
    where y.deleted_at is null and (lower(y.name) like q.t and (not q.whole or app._inbox_mask(y.name) = y.name) or case when q.whole then lower(btrim(y.email)) = q.w else lower(y.email) like q.t end
      or case when q.whole then right(regexp_replace(y.phone, '\D', '', 'g'), 10) = q.n else regexp_replace(y.phone, '\D', '', 'g') like '%' || q.n end
      or exists (select 1 from app.seller_alias a where a.seller_id = y.id and case when q.whole then lower(btrim(a.email)) = q.w else a.email like q.t end)
      or exists (select 1 from app.sale s where s.seller_id = y.id and lower(s.code) like q.t)) order by y.created_at desc, y.id limit 20)
  union all (select 'lead:' || l.id, coalesce(nullif(btrim(l.name), ''), nullif(btrim(l.company), ''), 'Lead'), 'Lead of ' || to_char(l.created_at at time zone 'America/Toronto', 'Mon FMDD, YYYY') || coalesce(', ' || (l.device ->> 'model_name'), '') from app.lead l, q
    where l.source <> 'unfinished_form' and l.kind not in ('unfinished', 'game') and l.status <> 'spam' and l.merged_into is null and (lower(concat_ws(' ', case when not q.whole or app._inbox_mask(l.name) = l.name then l.name end, l.company)) like q.t
      or case when q.whole then lower(btrim(l.email)) = q.w else lower(l.email) like q.t end or case when q.whole then right(regexp_replace(l.phone, '\D', '', 'g'), 10) = q.n else regexp_replace(l.phone, '\D', '', 'g') like '%' || q.n end) order by l.created_at desc, l.id limit 20) $$;
select pg_temp.patch_fn('app.inbox_staff_read(jsonb)'::regprocedure, $o$  elsif v_what <> 'thread' then return v;$o$, $n$  elsif v_what = 'find' and not v_admin then
    return (select coalesce(jsonb_agg(r || jsonb_build_object('label', app._inbox_mask(r ->> 'label')) order by o), '[]') from jsonb_array_elements(v) with ordinality x(r, o));
  elsif v_what <> 'thread' then return v;$n$);

-- The list. p_large, of a large inbox only, where p_rows are the threads this look may show: link, waiting and mine (the counts), and cut_a and cut_b: from which
-- moment the threads that wait, and the others, are all here (null: all of them are). It answers with got: how many of the threads shown are certain
drop function app._inbox_list(uuid, text, text, int, app.inbox_at[], int);
create function app._inbox_list(p_staff uuid, p_tab text, p_q text, p_from int, p_rows app.inbox_at[], p_large jsonb default null) returns jsonb language plpgsql stable set search_path = app, pg_temp set jit = off set enable_nestloop = off as $$
declare v_whole boolean := app.role_now() is distinct from 'admin'; v_a timestamptz := (p_large ->> 'cut_a')::timestamptz; v_b timestamptz := (p_large ->> 'cut_b')::timestamptz; v_t text := app._inbox_like(p_q); v_n text := app._inbox_digits(p_q);
begin
  return (
    with h as materialized (select x.*, x.assigned_to is not distinct from p_staff and x.assigned_to is not null as mine from app._inbox_threads(p_staff, p_rows) x),
    g as materialized (select x.key, x.person from app._inbox_guesses(case when p_large is null then p_rows end) x join h on h.key = x.key
      union all select h.key, min(x.guess) from h join app.inbox_row x on x.key = h.key where p_large is not null and x.guess is not null and (x.guess like 'lead:%' or x.guess in (select q.person from app._inbox_people() q)) group by 1),
    f as materialized (select f.key from app._inbox_find(p_q) f where p_q is not null),
    m as materialized (select h.*, g.person as guess from h left join g on g.key = h.key
      where case when p_q is not null then h.key in (select f.key from f) or app._inbox_hit(p_q, v_t, v_n, v_whole, h.name, h.email, h.phone, h.words)
        else case p_tab when 'waiting' then h.waits when 'mine' then h.mine when 'link' then g.person is not null when 'aside' then h.aside else not h.aside end end),
    s as (select * from m order by m.waits desc, m.last_at desc nulls last, m.key offset p_from limit 51)
    select jsonb_build_object('rows', (select coalesce(jsonb_agg(app._inbox_row(x) || jsonb_build_object('guess', coalesce(app._inbox_card(x.guess) ->> 'label', case when x.guess is not null then 'a lead' end)) order by x.waits desc, x.last_at desc nulls last, x.key), '[]') from (select * from s limit 50) x), 'more', (select count(*) > 50 from s),
      'counts', case when p_large is null then jsonb_build_object('waiting', (select count(*) from h where h.waits), 'mine', (select count(*) from h where h.mine and h.waits), 'link', (select count(*) from g))
        else jsonb_build_object('waiting', p_large -> 'waiting', 'mine', p_large -> 'mine', 'link', p_large -> 'link') end)
      || case when p_large is null then '{}' else jsonb_build_object('got', (select jsonb_build_array(count(*) filter (where m.waits and (v_a is null or m.last_at > v_a)), count(*) filter (where not m.waits and (v_b is null or m.last_at > v_b))) from m)) end);
end $$;
create function app._inbox_rows_of(p_keys text[]) returns app.inbox_at[] language sql stable set search_path = app, pg_temp as $$
  select array_agg(row(x.key, x.lead, x.link, x.apart, x.assigned_to, x.done_at, x.conv, x.channel, x.name, x.email, x.phone, x.in_at, x.out_at, x.last_at, x.words, x.ours_last, x.seen_at, x.aside, x.sees)::app.inbox_at) from app.inbox_row x where x.key in (select unnest(p_keys)) $$;
-- one look at the list: who waits first, then the others, each newest first and only as many as this page needs. Thousands that wait are counted from
-- app.inbox_wait, not put together
create or replace function app._inbox_look(p_staff uuid, p_tab text, p_q text, p_from int) returns jsonb language plpgsql set search_path = app, pg_temp set jit = off as $$
declare v_keys text[]; v_find text[]; v_a timestamptz; v_b timestamptz; v_na int; v_nb int; v_need int := p_from + 51; v_limit int := greatest(200, (p_from + 51) * 2); v_link int; v_out jsonb; v_large jsonb; v_whole boolean := app.role_now() is distinct from 'admin'; v_t text := app._inbox_like(p_q); v_n text := app._inbox_digits(p_q);
begin
  select x.n into v_link from app.inbox_links x where x.staff = p_staff and x.at > now() - interval '1 minute';
  if v_link is null then
    with r as materialized (select distinct x.key, x.sees, x.aside from app.inbox_row x where x.guess is not null and (x.guess like 'lead:%' or x.guess in (select q.person from app._inbox_people() q)))
    select count(distinct r.key) into v_link from r where case when r.sees is null then (select app._inbox_sees(p_staff, null, null)) else r.sees in (select app._inbox_seen(p_staff, (select array_agg(distinct x.sees) from r x where x.sees is not null))) end
      and (not r.aside or r.sees is not null or (select app._inbox_sees_aside(p_staff)));
    insert into app.inbox_links values (p_staff, v_link, now()) on conflict (staff) do update set n = excluded.n, at = excluded.at;
  end if;
  v_large := jsonb_build_object('link', v_link, 'waiting', app.inbox_waiting(p_staff), 'mine', (select count(*) from app._inbox_threads(p_staff, app._inbox_rows_of((select array_agg(distinct x.key) from app.inbox_row x where x.assigned_to = p_staff and x.key in (select w.key from app.inbox_wait w)))) t where t.waits and t.assigned_to = p_staff));
  if p_q is not null then select coalesce(array_agg(f.key), '{}') into v_find from app._inbox_find(p_q) f; end if;
  loop
    with p as materialized (select x.key, x.last_at, x.key in (select w.key from app.inbox_wait w) as waits from app.inbox_row x
        where case when p_q is not null then x.key in (select unnest(v_find)) or app._inbox_hit(p_q, v_t, v_n, v_whole, x.name, x.email, x.phone, x.words)
          else case p_tab when 'waiting' then true when 'mine' then x.assigned_to = p_staff when 'link' then x.guess is not null when 'aside' then x.aside else true end end),
      a as materialized (select p.key, p.last_at from p where p.waits order by p.last_at desc nulls last limit v_limit),
      b as materialized (select p.key, p.last_at from p where not p.waits and (p_tab <> 'waiting' or p_q is not null) order by p.last_at desc nulls last limit v_limit)
    select (select array_agg(distinct q.key) from (select a.key from a union all select b.key from b) q), (select min(a.last_at) from a), (select count(*) from a), (select min(b.last_at) from b), (select count(*) from b) into v_keys, v_a, v_na, v_b, v_nb;
    v_out := app._inbox_list(p_staff, p_tab, p_q, p_from, app._inbox_rows_of(v_keys), v_large || jsonb_build_object('cut_a', case when v_na >= v_limit then v_a end, 'cut_b', case when v_nb >= v_limit then v_b end));
    exit when (v_out #>> '{got,0}')::int >= v_need or v_na < v_limit and (v_nb < v_limit or (v_out #>> '{got,0}')::int + (v_out #>> '{got,1}')::int >= v_need);
    v_limit := v_limit * 4;
  end loop;
  return v_out - 'got';
end $$;

-- ---------------------------------------------------------------- 6. a message on a sale opens for the person who has the sale
select pg_temp.patch_fn('app.sale_message_from_seller(uuid,text)'::regprocedure, $o$declare s app.sale; v_id uuid;$o$, $n$declare s app.sale; v_id uuid; v_url text;$n$);
select pg_temp.patch_fn('app.sale_message_from_seller(uuid,text)'::regprocedure, $o$  insert into app.sale_message (sale_id, sender, body)$o$, $n$  -- the inbox is for Sales and Admin: when Intake or Finance has the sale, its own page opens
  v_url := case when exists (select 1 from app.staff x where x.id = s.owner_id and x.role not in ('sales', 'admin') and not x.owner) then '/staff/sales/' else '/staff/inbox?c=sale:' end || s.id;
  insert into app.sale_message (sale_id, sender, body)$n$);
select pg_temp.patch_fn('app.sale_message_from_seller(uuid,text)'::regprocedure, $o$'/staff/inbox?c=sale:' || s.id, 'normal'$o$, $n$v_url, 'normal'$n$);
select pg_temp.patch_fn('app.sale_message_from_seller(uuid,text)'::regprocedure, $o$'/staff/inbox?c=sale:' || s.id, s.owner_id$o$, $n$v_url, s.owner_id$n$);
update app.todo t set url = '/staff/sales/' || split_part(t.source, ':', 2) from app.staff x where x.id = t.assignee and x.role not in ('sales', 'admin') and not x.owner and t.source like 'sale_message:%' and t.done_at is null and t.url like '/staff/inbox?c=sale:%';

-- ---------------------------------------------------------------- 7. a reply sent twice
-- the newest message in the chat is the same words of the same person, written a moment ago. After a new question the same words are a new answer
create function app._chat_said(p_staff uuid, p_chat text, p_body text) returns boolean language sql stable set search_path = app, pg_temp as $$
  select coalesce((select m.sender = 'staff' and m.staff_id = p_staff and m.body = left(btrim(p_body), 2000) and m.at > now() - interval '2 minutes' from app.chat_message m where m.chat_id = p_chat::uuid order by m.id desc limit 1), false) $$;
select pg_temp.patch_fn('app.chat_reply(jsonb)'::regprocedure, $o$  if c.channel <> 'site' and coalesce(c.last_in_at$o$, $n$  if app._chat_said(app.staff_now(), c.id::text, p ->> 'body') then return jsonb_build_object('ok', true, 'again', true); end if;
  if c.channel <> 'site' and coalesce(c.last_in_at$n$);
select pg_temp.patch_fn('app.inbox_do(uuid,jsonb)'::regprocedure, $o$      if p ->> 'channel' = 'chat' then perform app._inbox_chat_do(p_staff, p ->> 'id', 'reply'$o$, $n$      if p ->> 'channel' = 'chat' then
        perform 1 from app.chat where id = (p ->> 'id')::uuid for update;   -- the second of two presses waits here for the first
        if app._chat_said(p_staff, p ->> 'id', p ->> 'body') then return jsonb_build_object('ok', true, 'again', true, 'c', v_key); end if;
      end if;
      if p ->> 'channel' = 'chat' then perform app._inbox_chat_do(p_staff, p ->> 'id', 'reply'$n$);

-- ---------------------------------------------------------------- 9. messages of the same moment
-- ord: the order of messages with one time in one conversation: chat messages as they were stored, elsewhere what they wrote before what we wrote
alter type app.inbox_line add attribute ord text;
set local check_function_bodies = off;   -- each part of a union gets its column by its own patch
create or replace function app._inbox_chat_lines(p_convs text[]) returns setof app.inbox_line language sql stable set search_path = app, pg_temp as $$
  select 'chat:' || m.chat_id, m.at, 'chat', m.sender <> 'visitor', case m.sender when 'staff' then app.first_name(s.name) when 'bot' then 'Assistant' end, null::text, m.body, false, null::text, lpad(m.id::text, 20, '0')
    from app.chat_message m left join app.staff s on s.id = m.staff_id where m.chat_id = any (app._inbox_ids(p_convs, 'chat')) $$;
select pg_temp.patch_fn('app._inbox_own_lines(text[])'::regprocedure, $o$app._inbox_form_words(l), false, null::text from l$o$, $n$app._inbox_form_words(l), false, null::text, '0' from l$n$);
select pg_temp.patch_fn('app._inbox_own_lines(text[])'::regprocedure, $o$null, n.body, true, null from l$o$, $n$null, n.body, true, null, '2' || n.id from l$n$);
select pg_temp.patch_fn('app._inbox_own_lines(text[])'::regprocedure, $o$s.code, m.body, false, null from s$o$, $n$s.code, m.body, false, null, case when m.sender = 'seller' then '0' else '1' end || m.id from s$n$);
select pg_temp.patch_fn('app._inbox_lines(text[])'::regprocedure, $o$then 'Set aside' end from$o$, $n$then 'Set aside' end, '1' || m.id from$n$);
select pg_temp.patch_fn('app._inbox_lines(text[])'::regprocedure, $o$then 'On its way' end$o$, $n$then 'On its way' end, '2' || lpad(s.id::text, 20, '0')$n$);
set local check_function_bodies = on;
select pg_temp.patch_fn('app.inbox_read(uuid,jsonb)'::regprocedure, $o$jsonb_agg(jsonb_strip_nulls(to_jsonb(l)) order by l.at), '[]') from (select * from app._inbox_lines(v_convs) x order by x.at desc limit 200) l)$o$,
  $n$jsonb_agg(jsonb_strip_nulls(to_jsonb(l) - 'ord') order by l.at, l.conv, l.ord), '[]') from (select * from app._inbox_lines(v_convs) x order by x.at desc, x.conv desc, x.ord desc limit 200) l)$n$);
-- a page of the history ends after the last message of a moment, never in the middle of it: the next page starts before that moment
select pg_temp.patch_fn('app.inbox_read(uuid,jsonb)'::regprocedure, $o$null::text as url, l.note, l.state, l.conv from$o$, $n$null::text as url, l.note, l.state, l.conv, l.ord from$n$);
select pg_temp.patch_fn('app.inbox_read(uuid,jsonb)'::regprocedure, $o$x.detail, x.url, false, null, null from$o$, $n$x.detail, x.url, false, null, null, null from$n$);
select pg_temp.patch_fn('app.inbox_read(uuid,jsonb)'::regprocedure, $o$      s as (select * from e order by e.at desc limit 41)
      select jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_strip_nulls(to_jsonb(x)) order by x.at desc), '[]') from (select * from s limit 40) x), 'more', (select count(*) > 40 from s)));$o$,
  $n$      s as (select e.*, rank() over (order by e.at desc) as place from e)
      select jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_strip_nulls(to_jsonb(x) - 'ord' - 'place') order by x.at desc, x.conv desc nulls last, x.ord desc, x.kind, x.title, x.detail), '[]') from s x where x.place <= 40), 'more', (select coalesce(bool_or(s.place > 40), false) from s)));$n$);
select pg_temp.patch_fn('app.inbox_read(uuid,jsonb)'::regprocedure, $o$order by q.at desc), '[]') from (select a.conv, min(a.channel)$o$, $n$order by q.at desc, q.conv), '[]') from (select a.conv, min(a.channel)$n$);
select pg_temp.patch_fn('app._inbox_raw(text[])'::regprocedure, $o$order by m.received_at desc)$o$, $n$order by m.received_at desc, m.id desc)$n$);
select pg_temp.patch_fn('app._inbox_raw(text[])'::regprocedure, $o$order by m.filed_at desc)$o$, $n$order by m.filed_at desc, m.id desc)$n$);
select pg_temp.patch_fn('app._inbox_raw(text[])'::regprocedure, $o$order by s.sent_at desc)$o$, $n$order by s.sent_at desc, s.id desc)$n$);
select pg_temp.patch_fn('app._inbox_own(text[])'::regprocedure, $o$order by x.o limit 1$o$, $n$order by x.o, x.seller_id limit 1$n$);
select pg_temp.patch_fn('app._inbox_own(text[])'::regprocedure, $o$order by e.created_at desc)$o$, $n$order by e.created_at desc, e.id desc)$n$);
select pg_temp.patch_fn('app._inbox_own(text[])'::regprocedure, $o$order by x.at desc))[1] as words from app.lead_note$o$, $n$order by x.at desc, x.id desc))[1] as words from app.lead_note$n$);
select pg_temp.patch_fn('app._inbox_own(text[])'::regprocedure, $o$(array_agg(x.body order by x.at desc))[1]$o$, $n$(array_agg(x.body order by x.at desc, x.sender = 'staff' desc, x.id desc))[1]$n$);
select pg_temp.patch_fn('app._inbox_own(text[])'::regprocedure, $o$(array_agg(x.sender = 'staff' order by x.at desc))[1]$o$, $n$(array_agg(x.sender = 'staff' order by x.at desc, x.sender = 'staff' desc, x.id desc))[1]$n$);
select pg_temp.patch_fn('app._inbox_ways(uuid,text,app.inbox_at[])'::regprocedure, $o$order by a.last_at desc limit 1$o$, $n$order by a.last_at desc, a.conv limit 1$n$);
select pg_temp.patch_fn('app._inbox_ways(uuid,text,app.inbox_at[])'::regprocedure, $o$order by e.wrote_at desc nulls last, e.n limit 1$o$, $n$order by e.wrote_at desc nulls last, e.n, e.conv limit 1$n$);
select pg_temp.patch_fn('app._inbox_ways(uuid,text,app.inbox_at[])'::regprocedure, $o$order by w.last_at desc nulls last)$o$, $n$order by w.last_at desc nulls last, w.channel)$n$);
select pg_temp.patch_fn('app._inbox_to(text,app.inbox_at[])'::regprocedure, $o$r.last_at desc limit 1$o$, $n$r.last_at desc, r.email limit 1$n$);
select pg_temp.patch_fn('app._inbox_card(text)'::regprocedure, $o$order by s.created_at desc), '[]') from (select * from app.sale x where x.seller_id = y.id order by x.created_at desc limit 5)$o$, $n$order by s.created_at desc, s.id), '[]') from (select * from app.sale x where x.seller_id = y.id order by x.created_at desc, x.id limit 5)$n$);
select pg_temp.patch_fn('app._inbox_events(text,timestamptz)'::regprocedure, $o$order by h.at desc limit 60$o$, $n$order by h.at desc, h.id desc limit 60$n$);
select pg_temp.patch_fn('app._inbox_events(text,timestamptz)'::regprocedure, $o$order by o.created_at desc limit 60$o$, $n$order by o.created_at desc, o.id limit 60$n$);
select pg_temp.patch_fn('app._inbox_lead_do(uuid,text,text)'::regprocedure, $o$order by n.at desc limit 1$o$, $n$order by n.at desc, n.id desc limit 1$n$);

-- ---------------------------------------------------------------- 10. the books
-- back_n: how many times this payout came back after it was sent. Each time it is sent has its own key in the books: the first is payout_sent:<id>, as before, the
-- next payout_sent:<id>:1. What came back is posted for each of those, also when it was sent again before the books looked
alter table app.payout add column back_n integer not null default 0 check (back_n >= 0);
update app.payout y set back_n = 1 where exists (select 1 from app.journal j where j.source_key = 'payout_back:' || y.id)
  or y.status <> 'sent' and exists (select 1 from app.journal j where j.source_key in ('payout_sent:' || y.id, 'correction:' || y.id));
create function app.payout_came_back() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$ begin new.back_n := old.back_n + 1; return new; end $$;
create trigger payout_came_back before update of status on app.payout for each row when (old.status = 'sent' and new.status <> 'sent') execute function app.payout_came_back();
create function app.payout_key(p_id uuid, p_n integer) returns text language sql immutable set search_path = app, pg_temp as $$ select p_id || case when p_n > 0 then ':' || p_n else '' end $$;
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $o$select 'payout_sent:' || y.id, 2, y.id::text from app.payout y where y.kind = 'payout' and y.status = 'sent' and not exists (select 1 from app.journal j where j.source_key = 'payout_sent:' || y.id)$o$,
  $n$select 'payout_sent:' || app.payout_key(y.id, y.back_n), 2, y.id::text from app.payout y where y.kind = 'payout' and y.status = 'sent' and not exists (select 1 from app.journal j where j.source_key = 'payout_sent:' || app.payout_key(y.id, y.back_n))$n$);
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $o$select 'payout_fee:' || y.id, 3$o$, $n$select 'payout_fee:' || app.payout_key(y.id, y.back_n), 3$n$);
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $o$j.source_key = 'payout_fee:' || y.id)$o$, $n$j.source_key = 'payout_fee:' || app.payout_key(y.id, y.back_n))$n$);
-- a correction that came back is taken out again the same way
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $o$select 'payout_back:' || y.id, 5, y.id::text from app.payout y where y.status = 'failed' and exists (select 1 from app.journal j where j.source_key = 'payout_sent:' || y.id)
      and not exists (select 1 from app.journal j where j.source_key = 'payout_back:' || y.id)$o$,
  $n$select 'payout_back:' || app.payout_key(y.id, b.n), 5, case y.kind when 'correction' then 'correction:' else 'payout_sent:' end || app.payout_key(y.id, b.n) from app.payout y cross join lateral generate_series(0, y.back_n - 1) b(n)
      where y.back_n > 0 and exists (select 1 from app.journal j where j.source_key = case y.kind when 'correction' then 'correction:' else 'payout_sent:' end || app.payout_key(y.id, b.n))
      and not exists (select 1 from app.journal j where j.source_key = 'payout_back:' || app.payout_key(y.id, b.n))$n$);
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $o$app.ledger_reverse('payout_sent:' || r.i, r.k, 'payout_back', app.ledger_day(now()), 'Payout came back for ' || coalesce((select s.code from app.payout y join app.sale s on s.id = y.sale_id where y.id = r.i::uuid), 'a sale'))$o$,
  $n$app.ledger_reverse(r.i, r.k, 'payout_back', app.ledger_day(now()), 'Payout came back for ' || coalesce((select s.code from app.payout y join app.sale s on s.id = y.sale_id where y.id = split_part(r.i, ':', 2)::uuid), 'a sale'))$n$);
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $o$select 'correction:' || y.id, 6, y.id::text from app.payout y where y.kind = 'correction' and y.status = 'sent' and not exists (select 1 from app.journal j where j.source_key = 'correction:' || y.id)$o$,
  $n$select 'correction:' || app.payout_key(y.id, y.back_n), 6, y.id::text from app.payout y where y.kind = 'correction' and y.status = 'sent' and not exists (select 1 from app.journal j where j.source_key = 'correction:' || app.payout_key(y.id, y.back_n))$n$);
-- 0183 and 0184 both took number 17, so an expense that was paid back was looked for among the corrections of partners and never posted
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $o$e.back_n, 17, e.id::text$o$, $n$e.back_n, 20, e.id::text$n$);
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $o$when 17 then perform app.ledger_post(r.k, 'expense'$o$, $n$when 20 then perform app.ledger_post(r.k, 'expense'$n$);

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and (p.proname like '\_inbox\_%' or p.proname in ('inbox_waiting', '_chat_said', 'payout_came_back', 'payout_key')) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
update app.schema_marker set version = 186, applied_at = now();
