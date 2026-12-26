-- 0135: each person's sort of each list, and the late work on Today (almash REQ-112). The first part is @almash/kit sql/list-sorts.sql.tmpl as it is.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- The sort each person chose for each list (kit list, REQ-112; reference platform REQ-1336). Apply after platform.sql.tmpl.
-- No placeholders. p_person is the id of the signed-in person, which the server reads from the session, never from the browser.
create table app.list_sort (
  person text not null check (char_length(person) between 1 and 80),
  list   text not null check (list ~ '^[a-z0-9-]{2,60}$'),
  sort   text not null check (sort in ('newest', 'oldest', 'az', 'usual')),
  at     timestamptz not null default now(),
  primary key (person, list)
);
alter table app.list_sort enable row level security;
revoke all on app.list_sort from public, anon, authenticated, service_role;
grant select on app.list_sort to service_role;

create function app.list_sorts(p_person text) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_object_agg(list, sort), '{}'::jsonb) from app.list_sort where person = p_person $$;

-- At most 300 lists a person: a new one past that takes the place of the oldest.
create function app.list_sort_save(p_person text, p_list text, p_sort text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into app.list_sort (person, list, sort) values (p_person, p_list, p_sort)
    on conflict (person, list) do update set sort = excluded.sort, at = now();
  delete from app.list_sort where person = p_person and list in
    (select list from app.list_sort where person = p_person order by at desc, list offset 300);
end $$;

revoke all on function app.list_sorts(text), app.list_sort_save(text, text, text) from public, anon, authenticated;
grant execute on function app.list_sorts(text), app.list_sort_save(text, text, text) to service_role;

-- here the web role reads no table directly, only the two functions
revoke select on app.list_sort from service_role;

-- ================================================================ late work
-- A device is late to arrive when its label went out more than ten days ago (the agents' list uses the same ten days), or the day of its drop-off is over.
create function app.sale_late(s app.sale) returns boolean language sql stable set search_path = app, pg_temp as $$
  select case s.status when 'label_sent' then s.label_sent_at < now() - interval '10 days'
    when 'dropoff_booked' then (s.dropoff_at at time zone 'America/Toronto')::date < (now() at time zone 'America/Toronto')::date else false end is true $$;
-- A payout is late past the promised hours (setting payout_promise_hours): the rule the payout list already marks with "late".
create function app.payout_late(y app.payout) returns boolean language sql stable set search_path = app, pg_temp as $$
  select y.status in ('due', 'ready', 'approved') and y.due_at < now() - make_interval(hours => app.setting_num('payout_promise_hours', 24)::integer) $$;
revoke all on function app.sale_late(app.sale), app.payout_late(app.payout) from public, anon, authenticated, service_role;

-- the two lists get a Late view, and Today counts exactly its rows
select pg_temp.patch_fn('app.sales_list(jsonb)'::regprocedure, $$('coming', array['accepted', 'label_sent', 'dropoff_booked']),$$, $$('coming', array['accepted', 'label_sent', 'dropoff_booked']), ('late', array['label_sent', 'dropoff_booked']),$$);
select pg_temp.patch_fn('app.sales_list(jsonb)'::regprocedure, $$'offers') and s.status = any (v.statuses)$$, $$'offers') and s.status = any (v.statuses) and (v.view <> 'late' or app.sale_late(s))$$);
select pg_temp.patch_fn('app.sales_list(jsonb)'::regprocedure, $$(select count(*) from app.sale s where s.status = any (v.statuses))$$, $$(select count(*) from app.sale s where s.status = any (v.statuses) and (v.view <> 'late' or app.sale_late(s)))$$);
select pg_temp.patch_fn('app.payouts_list(jsonb)'::regprocedure, $$'late', y.status in ('due', 'ready', 'approved') and y.due_at < now() - make_interval(hours => app.setting_num('payout_promise_hours', 24)::integer))$$, $$'late', app.payout_late(y.*::app.payout))$$);
select pg_temp.patch_fn('app.payouts_list(jsonb)'::regprocedure, $$when 'sent' then status = 'sent'$$, $$when 'sent' then status = 'sent' when 'late' then app.payout_late(payout)$$);
select pg_temp.patch_fn('app.today(jsonb)'::regprocedure, $$'coming', count(*) filter (where status in ('accepted', 'label_sent', 'dropoff_booked')),$$, $$'coming', count(*) filter (where status in ('accepted', 'label_sent', 'dropoff_booked')), 'late', count(*) filter (where app.sale_late(sale)),$$);
select pg_temp.patch_fn('app.today(jsonb)'::regprocedure, $$'to_approve', count(*) filter (where status = 'ready' and needs_approval),$$, $$'to_approve', count(*) filter (where status = 'ready' and needs_approval), 'late', count(*) filter (where app.payout_late(payout)),$$);

update app.schema_marker set version = 135, applied_at = now();
