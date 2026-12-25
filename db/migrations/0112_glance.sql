-- 0112 Glance (kit 0.70.0 sql/glance.sql.tmpl, REQ-120): what the phone app shows outside the app: the Home and Lock Screen widget, and
-- the Lock Screen and Dynamic Island card of a sale on its drop-off day and in the device check. The first part is the kit's; the second
-- is this business's: whose phone it is (always from the sign-in, never from the body), what a seller and a staff member may see there,
-- and the trigger that makes the next minute tick look at a seller's phones. Nothing here answers a name, an amount, a code, a phone
-- number or an address; the words are the server's (src/features/mobile/glance-view.ts). `session` is the sign-in behind the phone: a
-- seller session or a staff phone key. When that sign-in ends, the tick stops showing anything to the phone by itself.
create table app.glance_phone (
  token          text primary key check (length(token) between 20 and 4096 and token !~ '\s'),
  who            text not null check (who ~ '^[a-z][a-z_]{1,19}:\S.{0,199}$'),
  session        text check (length(session) <= 100),
  platform       text not null check (platform in ('ios', 'android')),
  app            text check (length(app) <= 40),
  start_token    text check (start_token ~ '^[0-9a-f]{20,}$' and length(start_token) <= 600),
  activity       text check (length(activity) between 1 and 80),
  activity_token text check (activity_token ~ '^[0-9a-f]{20,}$' and length(activity_token) <= 600),
  activity_at    timestamptz,
  key            text check (length(key) <= 100),
  said           text check (length(said) <= 4096),
  checked_at     timestamptz,
  opened_at      timestamptz not null default now(),
  created_at     timestamptz not null default now()
);
create index glance_phone_who on app.glance_phone (who);
create index glance_phone_due on app.glance_phone (checked_at nulls first) where platform = 'ios';
create table app.glance_card (
  token    text not null references app.glance_phone (token) on delete cascade,
  key      text not null check (key ~ '^[a-z][a-z_]{1,23}:[A-Za-z0-9-]{1,64}$'),
  given_at timestamptz not null default now(),
  ended_at timestamptz,
  ended    text check (ended in ('done', 'swiped', 'eight_hours', 'refused')),
  primary key (token, key)
);
create table app.glance_send (
  id      bigint generated always as identity primary key,
  token   text not null references app.glance_phone (token) on delete cascade,
  event   text not null check (event in ('start', 'update', 'end')),
  key     text not null,
  outcome text not null check (outcome in ('sent', 'gone', 'refused', 'retry')),
  error   text check (length(error) <= 300),
  at      timestamptz not null default now()
);
create index glance_send_token on app.glance_send (token);
create index glance_send_at on app.glance_send (at);
alter table app.glance_phone enable row level security;
alter table app.glance_card enable row level security;
alter table app.glance_send enable row level security;
revoke all on app.glance_phone, app.glance_card, app.glance_send from public, anon, authenticated, service_role;

-- the running card of a phone is over: why goes on the card, the phone's slot is free
create function app.glance_over(p_token text, p_why text) returns void
language sql security definer set search_path = app, pg_temp as $$
  update app.glance_card c set ended_at = now(), ended = p_why from app.glance_phone g where g.token = p_token and c.token = g.token and c.key = g.key and c.ended_at is null;
  update app.glance_phone set activity = null, activity_token = null, activity_at = null, key = null, said = null where token = p_token;
$$;

-- p: who, token, platform, app, start (or null), draws (false: the phone does not keep the card's drawing code, so none is started)
create function app.glance_phone_put(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  v_token text := btrim(coalesce(p ->> 'token', ''));
  v_who   text := p ->> 'who';
  v_draws boolean := coalesce((p ->> 'draws')::boolean, true);
  v_start text := lower(nullif(p ->> 'start', ''));
  v_old   text;
  g       app.glance_phone;
begin
  if coalesce(p ->> 'platform', '') not in ('ios', 'android') or length(v_token) < 20 or v_token ~ '\s' or coalesce(v_who, '') !~ '^[a-z][a-z_]{1,19}:\S' then
    raise exception 'This phone could not be set up. Update the app and try again.' using errcode = '22023';
  end if;
  if v_start !~ '^[0-9a-f]{20,}$' or length(v_start) > 600 then v_start := null; end if;
  select who into v_old from app.glance_phone where token = v_token for update;
  -- another person signed in on the phone: the cards of the one before are not theirs
  if v_old is distinct from v_who then delete from app.glance_phone where token = v_token; end if;
  insert into app.glance_phone as t (token, who, platform, app, start_token) values (v_token, v_who, p ->> 'platform', left(p ->> 'app', 40), case when v_draws then v_start end)
  on conflict (token) do update set platform = excluded.platform, app = excluded.app, opened_at = now(),
    -- the app hands the start token over when Apple gives it, which is not at every open
    start_token = case when v_draws then coalesce(excluded.start_token, t.start_token) end
  returning * into g;
  -- ten phones a person, the ones opened last: nobody can fill the tick with phones
  delete from app.glance_phone where token in (select token from app.glance_phone where who = v_who and token <> v_token order by opened_at desc, token offset 9);
  if g.activity_at < now() - interval '8 hours' then perform app.glance_over(v_token, 'eight_hours'); g.key := null; end if;
  return jsonb_build_object('showing', g.key, 'seen', (select coalesce(jsonb_agg(c.key order by c.given_at), '[]'::jsonb) from app.glance_card c where c.token = v_token));
end $$;

-- p: who, token, and either {key, activity, live} (the card runs; `live` is Apple's token, which can come later) or {over: 'swiped'} (it is not on
-- the phone any more) or {over: 'done'} (the app ended it: nothing is in progress)
create function app.glance_card_put(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  g      app.glance_phone;
  v_key  text := p ->> 'key';
  v_id   text := left(p ->> 'activity', 80);
  v_live text := lower(nullif(p ->> 'live', ''));
begin
  select * into g from app.glance_phone where token = p ->> 'token' and who = p ->> 'who' for update;
  if g.token is null then return jsonb_build_object('ok', false); end if;
  if p ->> 'over' in ('swiped', 'done') then
    perform app.glance_over(g.token, p ->> 'over');
    return jsonb_build_object('ok', true);
  end if;
  if coalesce(v_key, '') !~ '^[a-z][a-z_]{1,23}:[A-Za-z0-9-]{1,64}$' or coalesce(v_id, '') = '' or v_live !~ '^[0-9a-f]{20,}$' or length(v_live) > 600 then
    raise exception 'This card could not be kept.' using errcode = '22023';
  end if;
  insert into app.glance_card (token, key) values (g.token, v_key) on conflict do nothing;
  update app.glance_phone set key = v_key, said = case when key = v_key and activity = v_id then said end, activity = v_id,
    activity_token = coalesce(v_live, case when activity = v_id then activity_token end),
    -- a card the server started has no token until the app has seen it: its 8 hours began when it was sent
    activity_at = case when activity = v_id or (activity is null and key = v_key) then coalesce(activity_at, now()) else now() end
  where token = g.token;
  return jsonb_build_object('ok', true);
end $$;

create function app.glance_phone_drop(p_who text, p_token text) returns void
language sql security definer set search_path = app, pg_temp as $$ delete from app.glance_phone where token = p_token and who = coalesce(p_who, who) $$;

create function app.glance_nudge(p_who text) returns void
language sql security definer set search_path = app, pg_temp as $$ update app.glance_phone set checked_at = null where who = p_who and platform = 'ios' and checked_at is not null $$;

create function app.glance_due(p_limit integer default 100) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb;
begin
  delete from app.glance_phone where opened_at < now() - interval '90 days';
  delete from app.glance_send where at < now() - interval '14 days';
  perform app.glance_over(token, 'eight_hours') from app.glance_phone where activity_at < now() - interval '8 hours';
  with due as (
    select token from app.glance_phone
     where platform = 'ios' and (start_token is not null or activity_token is not null) and (checked_at is null or checked_at < now() - interval '5 minutes')
     order by checked_at nulls first limit least(greatest(coalesce(p_limit, 100), 1), 500) for update skip locked),
  u as (update app.glance_phone g set checked_at = now() from due where g.token = due.token returning g.*)
  select coalesce(jsonb_agg(jsonb_build_object('token', u.token, 'who', u.who, 'app', u.app, 'start', u.start_token, 'activity', u.activity_token, 'activity_at', u.activity_at,
           'key', u.key, 'hash', u.said, 'seen', (select coalesce(jsonb_agg(c.key), '[]'::jsonb) from app.glance_card c where c.token = u.token)) order by u.token), '[]'::jsonb)
    into v from u;
  return v;
end $$;

-- p: [{token, event, key, hash, outcome, error}] (kit glance runLive)
create function app.glance_result(p jsonb) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare r jsonb; n integer := 0; v_token text; v_event text; v_out text;
begin
  for r in select * from jsonb_array_elements(coalesce(p, '[]'::jsonb)) loop
    v_token := r ->> 'token'; v_event := r ->> 'event'; v_out := r ->> 'outcome';
    continue when not exists (select 1 from app.glance_phone where token = v_token);
    insert into app.glance_send (token, event, key, outcome, error) values (v_token, v_event, left(coalesce(r ->> 'key', ''), 100), v_out, left(r ->> 'error', 300));
    n := n + 1;
    continue when v_out = 'retry'; -- our side or an outage: nothing changed, the next look tries again
    if v_event = 'start' then
      -- a refused start is not repeated either; the phone's start token goes only when Apple no longer knows it
      insert into app.glance_card (token, key, ended_at, ended) values (v_token, r ->> 'key', case when v_out <> 'sent' then now() end, case when v_out <> 'sent' then 'refused' end) on conflict do nothing;
      if v_out = 'sent' then update app.glance_phone set key = r ->> 'key', said = r ->> 'hash', activity = null, activity_token = null, activity_at = now() where token = v_token;
      elsif v_out = 'gone' then update app.glance_phone set start_token = null where token = v_token; end if;
    elsif v_out <> 'sent' then
      perform app.glance_over(v_token, 'swiped'); -- Apple no longer knows the card: it was swiped away or it ended
    elsif v_event = 'end' then
      perform app.glance_over(v_token, 'done');
    else
      insert into app.glance_card (token, key) values (v_token, r ->> 'key') on conflict do nothing;
      update app.glance_phone set key = r ->> 'key', said = r ->> 'hash' where token = v_token;
    end if;
  end loop;
  return n;
end $$;

-- ------------------------------------------------------------------ whose phone it is
-- the person behind a sign-in, or null when it has ended: a closed or old session, a deleted seller, a revoked key, a staff member who is suspended
create function app.glance_who(p_kind text, p_session text) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select case p_kind
    when 'seller' then (select 'seller:' || s.id from app.seller_session x join app.seller s on s.id = x.seller_id where x.token_hash = p_session and x.expires_at > now() and s.deleted_at is null)
    when 'staff' then (select 'staff:' || s.id from app.api_key k join app.staff s on s.id = k.staff_id
      where k.id::text = p_session and k.revoked_at is null and (k.expires_at is null or k.expires_at > now()) and s.active and s.suspended_at is null) end $$;

-- the app opened: keep the phone (one with no Firebase token is only read) and answer what it shows. p: kind, session, and what the phone says of itself
create function app.glance_open(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_who text := app.glance_who(p ->> 'kind', p ->> 'session'); v jsonb := '{"showing": null, "seen": []}';
begin
  if v_who is null then perform app.glance_phone_drop(null, p ->> 'token'); return jsonb_build_object('ok', false); end if;
  if length(coalesce(p ->> 'token', '')) >= 20 then
    -- a staff phone has the widget and no card, so the tick has nothing to look at
    v := app.glance_phone_put(p || jsonb_build_object('who', v_who, 'start', case when p ->> 'kind' = 'seller' then p ->> 'start' end));
    update app.glance_phone set session = p ->> 'session' where token = btrim(p ->> 'token');
  end if;
  return v || jsonb_build_object('ok', true, 'facts', app.glance_facts(v_who));
end $$;
create function app.glance_card_of(p jsonb) returns jsonb language sql security definer set search_path = app, pg_temp as $$
  select app.glance_card_put(p || jsonb_build_object('who', app.glance_who(p ->> 'kind', p ->> 'session'))) $$;
-- nobody is signed in on the phone any more. Its Firebase token is the only proof it can still give, and all this does is forget it
create function app.glance_forget(p_token text) returns jsonb language sql security definer set search_path = app, pg_temp as $$
  with d as (delete from app.glance_phone where token = p_token returning 1) select jsonb_build_object('n', (select count(*) from d)) $$;

-- the minute tick: glance_due without the phones whose sign-in has ended. One that still shows a card is handed over once more as nobody's, so the card ends
create function app.glance_look(p_limit integer default 100) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  delete from app.glance_phone g where g.activity_token is null and app.glance_who(split_part(g.who, ':', 1), g.session) is distinct from g.who;
  return (select coalesce(jsonb_agg(case when app.glance_who(split_part(g.who, ':', 1), g.session) = g.who then d else d || '{"who": "nobody:0", "start": null}' end), '[]'::jsonb)
            from jsonb_array_elements(app.glance_due(p_limit)) d join app.glance_phone g on g.token = d ->> 'token');
end $$;

-- ------------------------------------------------------------------ what a phone may know: models, times, states
-- one device: its model's name and, when a device of that model is in the shop now, that listing's photo (a
-- listing typed by hand has the model in its title only). More than one device: only how many
create function app.glance_thing(p_model uuid, p_quantity integer) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('n', p_quantity, 'item', case when p_quantity = 1 then (select name from app.device_model where id = p_model) end,
    'photo', case when p_quantity = 1 then (select h.id from app.resale_photo h join app.resale_item i on i.id = h.item_id
      where (i.model_id = p_model or (i.model_id is null and i.title = (select name from app.device_model where id = p_model))) and i.status in ('listed', 'reserved') order by i.listed_at desc nulls last, h.sort, h.created_at limit 1) end) $$;
create function app.glance_sale_thing(p_sale uuid, p_quantity integer) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.glance_thing((select coalesce(d.model_id, (select m.id from app.device_model m where m.name = d.model_name order by m.active desc limit 1)) from app.sale_device d where d.sale_id = p_sale order by d.n limit 1), p_quantity) $$;

create function app.glance_seller(p_seller uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('kind', 'seller', 'sales', coalesce(jsonb_agg(app.glance_sale_thing(s.id, s.quantity) || jsonb_build_object('id', s.id, 'status', s.status,
      'dropoff_at', case when s.status = 'dropoff_booked' then s.dropoff_at end,
      'answer_by', case s.status when 'offered' then s.expires_at when 'final_offer_sent' then s.final_offer_at + make_interval(days => greatest(app.setting_num('final_offer_days', 7)::integer, 1)) end,
      -- what waits for the seller, most pressing first
      'needs', to_jsonb(array_remove(array[
        case when s.status = 'offered' then 'offer' end,
        case when s.status = 'final_offer_sent' then 'final_offer' end,
        case when w.going and not exists (select 1 from app.agreement a where a.sale_id = s.id) then 'sign' end,
        case when s.status = 'label_sent' then 'ship' end,
        case when w.going and x.payout_method is null then 'payout' end,
        case when w.going and app.setting_bool('id_check_required', true) and (x.id_verified_until is null or x.id_verified_until <= now())
          and (select c.status from app.identity_check c where c.seller_id = x.id order by c.created_at desc limit 1) is distinct from 'pending' then 'id' end], null))
    ) order by s.updated_at desc), '[]'::jsonb))
  from app.seller x join (select * from app.sale where seller_id = p_seller and not (status = 'offered' and expires_at <= now())
      and status in ('requested', 'offered', 'accepted', 'label_sent', 'dropoff_booked', 'received', 'inspected', 'final_offer_sent', 'final_offer_accepted', 'return_due') order by updated_at desc limit 20) s on s.seller_id = x.id,
    lateral (select s.status in ('accepted', 'label_sent', 'dropoff_booked', 'received', 'inspected', 'final_offer_accepted') going) w
  where x.id = p_seller $$;

-- what waits for a role, the longest wait first, and the next drop-offs. The same lists as the portal's pages show that role
create function app.glance_staff(p_staff uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  with me as (select id, case when owner then 'admin' else role end role from app.staff where id = p_staff),
  w as (
    select 'lead' what, l.id, l.created_at since, (select m.id from app.device_model m where m.slug = l.device ->> 'model') model, case when l.device ->> 'quantity' ~ '^\d{1,4}$' then (l.device ->> 'quantity')::integer else 1 end n
      from app.lead l, me where me.role in ('sales', 'admin') and l.owner_id is null and l.status in ('new', 'contacted', 'qualified', 'quoted')
    union all select 'chat', c.id, coalesce(c.waiting_since, c.last_at), null, 1 from app.chat c, me where me.role in ('sales', 'admin') and c.status = 'waiting' and (me.role = 'admin' or c.owner_id is null or c.owner_id = me.id)
    union all select 'price', s.id, s.created_at, null, s.quantity from app.sale s, me where me.role in ('sales', 'admin') and s.status = 'requested' and (me.role = 'admin' or s.owner_id is null or s.owner_id = me.id)
    union all select case s.status when 'received' then 'check' when 'return_due' then 'return' else 'arrange' end, s.id, s.updated_at, null, s.quantity from app.sale s, me
      where me.role in ('intake', 'admin') and (s.status in ('received', 'return_due') or (s.status = 'accepted' and exists (select 1 from app.agreement a where a.sale_id = s.id)))
    -- Finance has done its part of a payout that waits for an Admin
    union all select case when y.status = 'ready' and y.needs_approval then 'approve' else 'payout' end, y.sale_id, y.created_at, null, s.quantity from app.payout y join app.sale s on s.id = y.sale_id, me
      where me.role in ('finance', 'admin') and y.status in ('due', 'ready', 'approved', 'failed') and (me.role = 'admin' or not (y.status = 'ready' and y.needs_approval))
    union all select 'id', i.id, i.created_at, null, 1 from app.identity_check i, me where me.role in ('finance', 'admin') and i.status = 'pending')
  select jsonb_build_object('kind', 'staff', 'role', (select role from me), 'waiting', (select count(*) from w),
    'first', (select coalesce(jsonb_agg(jsonb_build_object('what', f.what, 'id', f.id, 'since', f.since)
        || case when f.what in ('chat', 'id') then '{"n": 1, "item": null, "photo": null}' when f.what = 'lead' then app.glance_thing(f.model, f.n) else app.glance_sale_thing(f.id, f.n) end order by f.since, f.id), '[]'::jsonb)
      from (select * from w order by since, id limit 3) f),
    'next', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'at', s.dropoff_at) || app.glance_sale_thing(s.id, s.quantity) order by s.dropoff_at, s.id), '[]'::jsonb)
      from (select * from app.sale where status = 'dropoff_booked' and dropoff_at >= now() order by dropoff_at, id limit 2) s)) $$;

create function app.glance_facts(p_who text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select case split_part(p_who, ':', 1) when 'seller' then app.glance_seller(split_part(p_who, ':', 2)::uuid) when 'staff' then app.glance_staff(split_part(p_who, ':', 2)::uuid) else '{"kind": "nobody"}' end $$;
-- every model name the site knows: the only words beside the fixed phrases a widget may show
create function app.glance_items() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$ select coalesce(jsonb_agg(distinct name), '[]'::jsonb) from app.device_model $$;

-- a change to a sale is looked at on the next minute, not in five
create function app.glance_on_sale() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.glance_nudge('seller:' || new.seller_id);
  if tg_op = 'UPDATE' and old.seller_id is distinct from new.seller_id then perform app.glance_nudge('seller:' || old.seller_id); end if;
  return null;
end $$;
create trigger sale_glance after insert or update of status, dropoff_at, seller_id on app.sale for each row execute function app.glance_on_sale();

revoke all on function app.glance_over(text, text), app.glance_phone_put(jsonb), app.glance_card_put(jsonb), app.glance_phone_drop(text, text), app.glance_nudge(text), app.glance_due(integer), app.glance_result(jsonb),
  app.glance_who(text, text), app.glance_open(jsonb), app.glance_card_of(jsonb), app.glance_forget(text), app.glance_look(integer), app.glance_thing(uuid, integer), app.glance_sale_thing(uuid, integer), app.glance_seller(uuid),
  app.glance_staff(uuid), app.glance_facts(text), app.glance_items(), app.glance_on_sale() from public, anon, authenticated, service_role;
grant execute on function app.glance_open(jsonb), app.glance_card_of(jsonb), app.glance_forget(text), app.glance_look(integer), app.glance_result(jsonb), app.glance_facts(text), app.glance_items() to service_role;

-- ------------------------------------------------------------------ alerts that opened no page
-- The company statement's To do and alert named /admin/money, which does not exist: the page is /staff/money.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('app.statement_draft_job()'::regprocedure, '/admin/money?month=', '/staff/money?month=');
update app.todo set url = replace(url, '/admin/money?', '/staff/money?') where url like '/admin/money?%';
update app.alert set url = replace(url, '/admin/money?', '/staff/money?') where url like '/admin/money?%';
-- Sales got "the social plan is ready to approve", on a page only an Admin may open: it goes to Admins.
select pg_temp.patch_fn('app.social_after(text, jsonb)'::regprocedure, $o$(st.role in ('admin', 'sales') or st.owner)$o$, $n$(st.role = 'admin' or st.owner)$n$);
update app.alert a set read_at = now() from app.staff s where s.id = a.staff_id and a.code = 'social_plan_ready' and a.read_at is null and s.role <> 'admin' and not s.owner;

update app.schema_marker set version = 112, applied_at = now();
