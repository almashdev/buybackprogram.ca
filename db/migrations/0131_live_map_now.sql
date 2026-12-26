-- 0131: the Live map a few seconds behind (REQ-112). The kit's sql/live-map-now.sql.tmpl (0.74.0): a small read of who is on the
-- site at this moment. app.live_map(jsonb) gives it for part 'now' and checks the person first, as for the whole map.
-- docs/changes/2026-12-25-0131_live_map_now.md.
create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- Open visits only (the index on last_seen), one per person, with the id of the pin the whole map gives them: the newest lead or
-- order of that visitor, else the visit. It shows nothing the whole map does not. `mark` moves when a lead or an order came in
-- (the newest and how many, each kind by itself, so a date in the future hides nothing): the page then reads the whole map.
create function app.live_map_now() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  with
  mine as materialized (select m.id, m.kind, m.visitor, m.at from app.live_map_pins(((now() at time zone 'America/Toronto')::date - 6)::timestamp at time zone 'America/Toronto') m where m.kind in ('lead', 'order')),
  person as (select distinct on (x.visitor) x.* from app.visit_live x where x.ended_at is null and x.last_seen > now() - interval '2 minutes' order by x.visitor, x.last_seen desc),
  who as (select distinct on (m.visitor) m.visitor, m.kind, m.id from mine m where m.visitor in (select visitor from person) order by m.visitor, m.at desc nulls last, m.id),
  here as (
    select coalesce(w.kind || ':' || w.id, 'visit:' || p.id) as id, coalesce(w.kind, 'visitor') as kind, p.lat, p.lng, p.city, p.region, p.country, true as live, p.path, p.device, p.source,
      extract(epoch from now() - p.first_seen)::integer as seconds, p.last_seen as at
      from person p left join who w on w.visitor = p.visitor order by p.last_seen desc limit 600)
  select jsonb_build_object('at', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'live_now', (select count(*) from person),
    'mark', coalesce((select string_agg(concat_ws(' ', q.kind, extract(epoch from q.at), q.n), ' ' order by q.kind) from (select kind, max(at) as at, count(distinct id) as n from mine group by kind) q), ''),
    'now', coalesce((select jsonb_agg(to_jsonb(here) order by at desc) from here), '[]'::jsonb))
$$;

select pg_temp.patch_fn('app.live_map(jsonb)'::regprocedure, $o$  return app.live_map_data();$o$, $n$  if p ->> 'part' = 'now' then return app.live_map_now(); end if;
  return app.live_map_data();$n$);
revoke all on function app.live_map_now() from public, anon, authenticated;
grant execute on function app.live_map_now() to service_role;

update app.schema_marker set version = 131, applied_at = now();
