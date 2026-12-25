-- 0102: the Live map on the shared street map (REQ-112). From the kit's sql/live-map.sql.tmpl (0.54.0).
-- What changes: visits are kept in app.visit_live (place to about 1 km, 8 days) and app.live_map answers the shared map. The old
-- function of that name (visitors now with the models they looked at, their intent and their lead) becomes app.live_visitors behind
-- the same door route, so the list under the map, the phone app and the image before this one keep working. A lead keeps the
-- visit's daily key, so it takes its place and page from the visit also when the visitor did not accept analytics. An open page
-- now says so every 45 seconds, so "on the site now" is 2 quiet minutes everywhere, not 5. The visits already stored move over.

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

-- ---------------------------------------------------------------- the list under the map keeps its data, under its own name
alter function app.live_map(jsonb) rename to live_visitors;
update app.door_route set fn = 'app.live_visitors' where route = 'staff_read:live_map';
-- the shared map draws the towns: a reader that says so is not sent them (the image before this one still draws them)
select pg_temp.patch_fn('app.live_visitors(jsonb)'::regprocedure, $o$'places', (select$o$, $n$'minutes', greatest(app.setting_num('live_map_minutes', 15)::integer, 1), 'places', (select$n$);
select pg_temp.patch_fn('app.live_visitors(jsonb)'::regprocedure, $o$>= 40000)$o$, $n$>= 40000 and not p ? 'list')$n$);
select pg_temp.patch_fn('app.live_visitors(jsonb)'::regprocedure, $o$lat is not null) d))$o$, $n$lat is not null and not p ? 'list') d))$n$);

-- a heartbeat keeps the visit open without telling every staff screen to reload; two quiet minutes and the person is gone
select pg_temp.patch_fn('app.track_batch(jsonb)'::regprocedure, $o$  perform app.live_bump(array['visitors']);$o$,
  $n$  if (p ->> 'end') = '1' or jsonb_array_length(coalesce(p -> 'events', '[]'::jsonb)) > 0 then perform app.live_bump(array['visitors']); end if;$n$);
select pg_temp.patch_fn('app.visitors_live(jsonb)'::regprocedure, $o$last_at > now() - interval '5 minutes'$o$, $n$last_at > now() - interval '2 minutes'$n$);
select pg_temp.patch_fn('app.visitors_live(jsonb)'::regprocedure, $o$last_at <= now() - interval '5 minutes'$o$, $n$last_at <= now() - interval '2 minutes'$n$);
select pg_temp.patch_fn('app.today(jsonb)'::regprocedure, $o$app.visitor_session where last_at > now() - interval '5 minutes'$o$, $n$app.visitor_session where last_at > now() - interval '2 minutes'$n$);

-- ---------------------------------------------------------------- a lead keeps the key of its visit
alter table app.lead add column visit_key text check (visit_key ~ '^d-[A-Za-z0-9_-]{8,62}$');
comment on column app.lead.visit_key is 'The daily anonymous key of the visit this lead came from (a new one each day): the Live map finds the visit by it.';
select pg_temp.patch_fn('app.lead_capture(jsonb)'::regprocedure, $o$intent_level, first_reply_due_at, next_step, dedupe_key, bonus_code)$o$, $n$intent_level, first_reply_due_at, next_step, dedupe_key, visit_key, bonus_code)$n$);
select pg_temp.patch_fn('app.lead_capture(jsonb)'::regprocedure, $o$ else 'Email the offer' end, v_dedupe, $o$, $n$ else 'Email the offer' end, v_dedupe, case when p ->> 'visit_key' ~ '^d-[A-Za-z0-9_-]{8,62}$' then p ->> 'visit_key' end, $n$);

-- ---------------------------------------------------------------- the shared map
create table app.visit_live (
  id         bigint generated always as identity primary key,
  session    text not null check (session ~ '^[A-Za-z0-9_-]{8,64}$'),
  visitor    text not null check (visitor ~ '^[A-Za-z0-9_-]{8,64}$'),
  first_seen timestamptz not null default now(),
  last_seen  timestamptz not null default now(),
  ended_at   timestamptz,
  path       text not null check (path ~ '^/[^?#[:space:]]*$' and length(path) <= 300),
  source     text check (source ~ '^[a-z0-9_]{1,20}$'),
  device     text check (device in ('phone', 'tablet', 'desktop')),
  country    text check (country ~ '^[A-Z]{2}$'),
  region     text check (region ~ '^[A-Z0-9]{1,3}$'),
  city       text check (length(city) <= 80),
  lat        numeric(5, 2) check (lat between -90 and 90),
  lng        numeric(5, 2) check (lng between -180 and 180),
  pages      integer not null default 1,
  check ((lat is null) = (lng is null))
);
create index visit_live_session on app.visit_live (session, last_seen desc);
create index visit_live_visitor on app.visit_live (visitor, last_seen desc);
create index visit_live_seen on app.visit_live (last_seen desc);
comment on table app.visit_live is 'The Live map: one visit (a new one after 30 quiet minutes). The visitor key is the daily anonymous hash; the place is rounded to 0.01 degree (about 1 km). Deleted after 8 days.';
alter table app.visit_live enable row level security;
revoke all on app.visit_live from public, anon, authenticated;

-- One sign of life from a page: event page (opened), beat (still open, every 45 seconds) or end (closed). Called by the brand's
-- beacon route after the bot check; false when it was not kept. One address starts at most 40 visits and opens 600 pages an hour.
create function app.visit_seen(p jsonb) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  v_session text := p ->> 'session';
  v_visitor text := p ->> 'visitor';
  v_event text := coalesce(p ->> 'event', 'page');
  v_path text := regexp_replace(split_part(split_part(coalesce(p ->> 'path', ''), '?', 1), '#', 1), '/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{24,})', '/private', 'gi');
  v_lat numeric := case when p ->> 'lat' ~ '^-?\d{1,2}(\.\d+)?$' then round((p ->> 'lat')::numeric, 2) end;
  v_lng numeric := case when p ->> 'lng' ~ '^-?\d{1,3}(\.\d+)?$' then round((p ->> 'lng')::numeric, 2) end;
  r app.visit_live;
begin
  if v_event not in ('page', 'beat', 'end') or v_session is null or v_visitor is null
     or v_session !~ '^[A-Za-z0-9_-]{8,64}$' or v_visitor !~ '^[A-Za-z0-9_-]{8,64}$' then return false; end if;
  v_path := left(v_path, 300);
  if v_path !~ '^/[^?#[:space:]]*$' then v_path := null; end if;
  if v_lat is null or v_lng is null or abs(v_lat) > 90 or abs(v_lng) > 180 then v_lat := null; v_lng := null; end if;
  perform pg_advisory_xact_lock(hashtextextended('visit:' || v_session, 0));
  select * into r from app.visit_live where session = v_session and visitor = v_visitor and last_seen > now() - interval '30 minutes' order by last_seen desc limit 1;
  if v_event = 'end' then
    if r.id is null or r.ended_at is not null then return false; end if;
    update app.visit_live set ended_at = now(), last_seen = now() where id = r.id;
    perform app.live_bump(array['visitors']);
    return true;
  end if;
  if r.id is null then
    if v_path is null or not app.rate_limit('visit-new:' || v_visitor, 40, interval '1 hour') then return false; end if;
    insert into app.visit_live (session, visitor, path, source, device, country, region, city, lat, lng) values (v_session, v_visitor, v_path,
      case when p ->> 'source' ~ '^[a-z0-9_]{1,20}$' then p ->> 'source' end, case when p ->> 'device' in ('phone', 'tablet', 'desktop') then p ->> 'device' end,
      case when p ->> 'country' ~ '^[A-Z]{2}$' then p ->> 'country' end, case when p ->> 'region' ~ '^[A-Z0-9]{1,3}$' then p ->> 'region' end,
      nullif(left(btrim(p ->> 'city'), 80), ''), v_lat, v_lng);
    perform app.live_bump(array['visitors']);
    return true;
  end if;
  -- a beat: at most one write in 15 seconds, and it says nothing new unless the person had left the map
  if v_event = 'beat' then
    if r.ended_at is null and r.last_seen > now() - interval '15 seconds' then return true; end if;
    update app.visit_live set last_seen = now(), ended_at = null where id = r.id;
    if r.ended_at is not null or r.last_seen < now() - interval '2 minutes' then perform app.live_bump(array['visitors']); end if;
    return true;
  end if;
  if not app.rate_limit('visit:' || v_visitor, 600, interval '1 hour') then return false; end if;
  update app.visit_live set last_seen = now(), ended_at = null, path = coalesce(v_path, path), pages = pages + 1,
    lat = coalesce(lat, v_lat), lng = case when lat is null then v_lng else lng end, city = coalesce(city, nullif(left(btrim(p ->> 'city'), 80), '')) where id = r.id;
  perform app.live_bump(array['visitors']);
  return true;
end $$;

-- One pin for each lead, and one for each sale in place of its lead. The title is the device from the price table or the shop,
-- never words a person typed or a company's name (a business sale's own title holds it). A sale of an account with a town in its address stands on that town when no visit gives a place.
create function app.live_map_pins(p_from timestamptz) returns table (id text, kind text, at timestamptz, level text, visitor text, title text, href text, source text,
  lat double precision, lng double precision, city text, region text, country text)
language sql stable security definer set search_path = app, pg_temp as $$
  with seen as (
    select l.*, coalesce((select v.visitor from app.visit_live v where v.visitor = l.visitor limit 1), l.visit_key, l.visitor) as visit from app.lead l
    where l.created_at >= p_from or l.id in (select o.lead_id from app.sale o where o.created_at >= p_from))
  select l.id::text, 'lead', l.created_at, case l.intent_level when 'cold' then 'cool' else l.intent_level end, l.visit,
    case when l.device ? 'model' or l.device ? 'lines' or l.device ? 'item' then l.device ->> 'model_name'
      else case l.kind when 'sell' then 'Sell request' when 'bulk' then 'Business quote' when 'ask_us' then 'Asked for a price' when 'buy' then 'Wants to buy a device'
        when 'call' then 'Phone call' when 'callback' then 'Asked for a call back' when 'chat' then 'Chat' when 'partner' then 'Partner' else 'Contact message' end end,
    '/staff/leads/' || l.id, l.source_channel, null::double precision, null::double precision, null::text, null::text, null::text
  from seen l where l.created_at >= p_from and l.status <> 'spam' and l.merged_into is null and not exists (select 1 from app.sale s where s.lead_id = l.id)
  union all
  select s.id::text, 'order', s.created_at, null, l.visit, case s.kind when 'bulk' then 'Business sale, ' || s.quantity || ' devices' else s.title end, '/staff/sales/' || s.id, l.source_channel, t.lat, t.lng, t.name, t.province, case when t.name is not null then 'CA' end
  from app.sale s left join seen l on l.id = s.lead_id left join app.seller x on x.id = s.seller_id and x.deleted_at is null
    left join lateral (select p.lat::double precision as lat, p.lng::double precision as lng, p.name, p.province from app.place p
      where p.lat is not null and lower(p.name) = lower(btrim(x.address ->> 'city')) and p.province = coalesce(upper(nullif(x.address ->> 'province', '')), 'ON')
        and not exists (select 1 from app.visit_live v where v.visitor = l.visit and v.lat is not null) limit 1) t on true
  where s.created_at >= p_from and s.status <> 'cancelled' $$;

-- What the map shows. No sign-in check here: for the brand's own internal route to the hub (signed there), never a browser's.
create function app.live_map_data() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  with
  tz as (select ((now() at time zone 'America/Toronto')::date) as today),
  span as (select (today - 6)::timestamp at time zone 'America/Toronto' as from_at, today from tz),
  v as materialized (select x.*, (x.ended_at is null and x.last_seen > now() - interval '2 minutes') as live from app.visit_live x, span where x.last_seen >= span.from_at),
  person as materialized (select distinct on (visitor) * from v order by visitor, live desc, last_seen desc),
  mine as materialized (select * from (select m.*, row_number() over (partition by m.kind, m.id) as n from app.live_map_pins((select from_at from span)) m where m.kind in ('lead', 'order')) q where q.n = 1 order by q.at desc nulls last limit 400),
  pins as (
    select m.kind || ':' || m.id as id, m.kind, coalesce(round(m.lat::numeric, 2), p.lat) as lat, coalesce(round(m.lng::numeric, 2), p.lng) as lng,
      case when m.lat is null then p.city else m.city end as city, case when m.lat is null then p.region else m.region end as region, case when m.lat is null then p.country else m.country end as country,
      case when m.level in ('hot', 'warm', 'cool') then m.level end as level, coalesce(p.live, false) and row_number() over (partition by m.visitor order by m.at desc nulls last, m.id) = 1 as live, p.path, left(m.title, 120) as title,
      case when m.href ~ '^/[^/\\]' then m.href end as href, extract(epoch from (case when p.live then now() else p.last_seen end) - p.first_seen)::integer as seconds, p.device,
      coalesce(m.source, p.source) as source, m.at, 0 as ord
      from mine m left join person p on p.visitor = m.visitor
    union all
    select * from (
      select 'visit:' || p.id, 'visitor', p.lat, p.lng, p.city, p.region, p.country, null, p.live, p.path, null, null,
        extract(epoch from (case when p.live then now() else p.last_seen end) - p.first_seen)::integer, p.device, p.source, p.last_seen, 1
        from person p where not exists (select 1 from mine m where m.visitor = p.visitor) order by p.live desc, p.last_seen desc limit 600) q)
  select jsonb_build_object('at', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'stale', false,
    'live_now', (select count(distinct visitor) from v where live),
    'today', (select count(distinct visitor) from v, span where (v.last_seen at time zone 'America/Toronto')::date = span.today),
    'days', (select jsonb_agg(jsonb_build_object('day', d.day, 'n', d.n) order by d.day) from (
               select g::date as day, count(distinct v.visitor) as n from span, generate_series(span.today - 6, span.today, interval '1 day') g
                 left join v on (v.last_seen at time zone 'America/Toronto')::date = g::date group by 1) d),
    'unplaced', (select count(*) from pins where lat is null or lng is null),
    'pins', coalesce((select jsonb_agg(to_jsonb(pins) - 'ord' order by live desc, ord, at desc nulls last) from pins), '[]'::jsonb))
$$;

-- The staff read: {by, aal}. The database checks the person again, whatever the route did.
create function app.live_map(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  if p ->> 'aal' is distinct from 'aal2' then raise exception 'Confirm your second step to continue.' using errcode = '42501'; end if;
  if not exists (select 1 from app.staff s where s.id::text = p ->> 'by' and s.active and s.suspended_at is null and ((s.owner or s.role = 'admin') or s.role = 'sales')) then
    raise exception 'You do not have access.' using errcode = '42501';
  end if;
  return app.live_map_data();
end $$;

-- The brand's daily job: visits older than 8 days go. Returns how many.
create function app.visit_live_purge() returns integer
language sql security definer set search_path = app, pg_temp as $$
  with d as (delete from app.visit_live where last_seen < now() - interval '8 days' returning 1) select count(*)::integer from d $$;

do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('visit_seen', 'live_map_pins', 'live_map_data', 'live_map', 'visit_live_purge') loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
    execute format('grant execute on function %s to service_role', r.sig);
  end loop;
end $$;

select pg_temp.patch_fn('app.purge_small()'::regprocedure, $o$  delete from app.visitor_signal where$o$, $n$  perform app.visit_live_purge();
  delete from app.visitor_signal where$n$);

-- the visits of the last 7 days, so the map opens with them
insert into app.visit_live (session, visitor, first_seen, last_seen, ended_at, path, device, country, region, city, lat, lng, pages)
select s.sid::text, s.vid, s.first_at, s.last_at, s.last_at, left(split_part(split_part(s.path, '?', 1), '#', 1), 300), case when s.device in ('phone', 'tablet', 'desktop') then s.device end,
  s.country, case when s.region ~ '^[A-Z0-9]{1,3}$' then s.region end, s.city, case when s.lng is not null then s.lat end, case when s.lat is not null then s.lng end, greatest(s.pages, 1)
from app.visitor_session s
where s.last_at > now() - interval '8 days' and s.vid ~ '^[A-Za-z0-9_-]{8,64}$' and split_part(split_part(s.path, '?', 1), '#', 1) ~ '^/[^?#[:space:]]*$'
  and s.path !~ '^/(admin|staff|account|sso|sign-in|api|app|internal)(/|$)' and (s.lat is null or abs(s.lat) <= 90) and (s.lng is null or abs(s.lng) <= 180);

update app.schema_marker set version = 102, applied_at = now();
