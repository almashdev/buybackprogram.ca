-- 0091: The social plan moves to the kit (almash REQ-008, REQ-078: "Don't rebuild a feature everywhere it has to be
-- used."). 0090 wrote the plan's drafts into app.social_post; the plan's rules now live once in @almash/kit
-- sql/social-plan.sql.tmpl (kit 0.43.0), copied below unchanged, and BuyBack only configures it: its settings (Facebook,
-- the Growth page, Admin), its four pillars from our models and pages (app.social_plan_compose of 0090), the Admin's To do
-- and alert, and the publisher. An approved post becomes one scheduled row of app.social_post at its time (linked by
-- plan_post_id), so the publisher of 0043 sends it as before; set aside again, the row is cancelled; once sent, the plan
-- post reads "posted". Every plan row of 0090 is copied with its id and state; nothing is lost.
-- Backward compatible with the 0090 image: admin_do social_plan_decide and the job social_plan_job keep their names.
-- To drop one release later: function app.social_plan_decide(jsonb) and the columns app.social_post.plan_month and pillar.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- 0090's job carries the kit's name and is made again below; its writer is replaced by the kit's app.social_generate
drop function app.social_plan_job(), app.social_plan_make(jsonb);

-- from @almash/kit sql/social-plan.sql.tmpl (kit 0.43.0, almash REQ-008, REQ-078): the monthly social content plan with
-- an approval queue, built once for every brand. On and after the plan day the daily job writes next month's posts for
-- each channel (a pillar, a format, the caption with its hashtags, the time and the page it links to). Staff edit, write
-- again, approve or set aside each draft. Nothing is marked posted that was not approved first: a trigger holds the rule
-- for every writer. Apply after alerts.sql.tmpl (app.todo).
--
-- The brand configures it, never forks it. Five hooks keep the same signatures and are replaced in the brand's migration:
--   app.social_config()                     the brand's settings as jsonb (on, channels, per_channel, plan_day,
--                                           post_time, hashtags, hashtag_channels, video_channels, role, path)
--   app.social_compose(seed, channel, month) one post's words (pillar, format, caption, path). The default rotates over
--                                           the rows of app.social_topic, which the brand seeds in its own voice.
--   app.social_actor()                      the signed-in staff id (default none)
--   app.social_who(staff uuid)              the name shown beside a decision (default none)
--   app.social_after(event, p)              'ready' (month, count), 'decided' (id, do, month), 'cleared' (month): the
--                                           brand's To do, notice, live update and audit. The default writes and closes
--                                           one app.todo per month. Its jsonb answer is merged into social_generate's.
-- A replaced hook keeps the grants below (create or replace keeps them). A brand whose web app reaches the database only
-- through its door may revoke the lot from service_role, as its security test pins.
-- Calls: app.social_generate(p) and app.social_plan_job() (tick), app.social_plan(p) (staff read),
-- app.social_decide(p) (staff do: save, regenerate, approve, reject, posted, approve_all) and app.social_approvals()
-- (the hub's approvals feed: add it to app.internal_approvals and route 'social_post' in app.internal_approval_decide).

create table app.social_topic (
  id       bigint generated always as identity primary key,
  pillar   text not null check (length(pillar) between 3 and 80),
  format   text not null default 'photo' check (format in ('photo', 'carousel', 'video')),
  caption  text not null check (length(caption) between 10 and 2000),
  path     text check (path ~ '^(/[A-Za-z0-9/_?=&.-]*|https://[^ ]+)$' and length(path) <= 300),
  sort     integer not null default 0,
  active   boolean not null default true
);

create table app.social_plan_post (
  id          uuid primary key default gen_random_uuid(),
  month       date not null check (extract(day from month) = 1),
  channel     text not null check (channel ~ '^[a-z]{1,20}$'),
  day         date not null,
  post_time   time not null default '18:00',
  seed        integer not null default 0,
  pillar      text not null check (length(pillar) between 3 and 80),
  format      text not null check (format in ('photo', 'carousel', 'video')),
  caption     text not null check (length(caption) between 10 and 2200),
  path        text check (path ~ '^(/[A-Za-z0-9/_?=&.-]*|https://[^ ]+)$' and length(path) <= 300),
  status      text not null default 'draft' check (status in ('draft', 'approved', 'rejected', 'posted')),
  decided_by  uuid,
  decided_at  timestamptz,
  posted_at   timestamptz,
  posted_url  text check (posted_url ~ '^https://' and length(posted_url) <= 300),
  created_at  timestamptz not null default now(),
  unique (month, channel, day),
  check (date_trunc('month', day)::date = month)
);
create index social_plan_post_status on app.social_plan_post (status, day);
alter table app.social_topic enable row level security;
alter table app.social_plan_post enable row level security;
revoke all on app.social_topic, app.social_plan_post from public, anon, authenticated;
revoke all on sequence app.social_topic_id_seq from public, anon, authenticated;

-- nothing is marked posted that was not approved first, whoever writes the row
create function app.social_plan_guard() returns trigger language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  if new.status = 'posted' and old.status is distinct from 'posted' and old.status is distinct from 'approved' then
    raise exception 'Approve this post before it is marked as posted.' using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger social_plan_guard before update on app.social_plan_post for each row execute function app.social_plan_guard();

-- ------------------------------------------------------------------ hooks (the brand replaces these, same signatures)
create function app.social_config() returns jsonb language sql stable set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('on', true, 'channels', jsonb_build_array('instagram', 'facebook'), 'per_channel', 12, 'plan_day', 20,
    'post_time', '18:00', 'hashtags', '', 'hashtag_channels', jsonb_build_array('instagram', 'tiktok'), 'video_channels', jsonb_build_array('tiktok'),
    'role', 'admin', 'path', '/staff/social') $$;

create function app.social_actor() returns uuid language sql stable set search_path = pg_catalog, pg_temp as $$ select null::uuid $$;
create function app.social_who(p_staff uuid) returns text language sql stable set search_path = pg_catalog, pg_temp as $$ select null::text $$;

-- one post's words from a seed: the default rotates over the brand's topics; {month} and {year} name the plan month
create function app.social_compose(p_seed integer, p_channel text, p_month date) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare v_n integer; t record;
begin
  select count(*) into v_n from app.social_topic where active;
  if v_n = 0 then raise exception 'Add a social topic first.' using errcode = 'P0001'; end if;
  select * into t from app.social_topic where active order by sort, id offset (abs(p_seed) + extract(month from p_month)::integer) % v_n limit 1;
  return jsonb_build_object('pillar', t.pillar, 'format', t.format, 'path', t.path,
    'caption', replace(replace(t.caption, '{month}', to_char(p_month, 'FMMonth')), '{year}', to_char(p_month, 'YYYY')));
end $$;

create function app.social_after(p_event text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_month date := (p ->> 'month')::date;
begin
  if p_event = 'ready' and not exists (select 1 from app.todo t where t.source = 'social:' || v_month and t.done_at is null) then
    insert into app.todo (title, due, priority, source)
    values ('Approve the social plan for ' || to_char(v_month, 'FMMonth YYYY') || ' (' || (p ->> 'count') || ' posts)', v_month - 3, 2, 'social:' || v_month);
  elsif p_event = 'cleared' then
    update app.todo set done_at = now() where source = 'social:' || v_month and done_at is null;
  end if;
  return '{}'::jsonb;
end $$;

-- ------------------------------------------------------------------ rules (the brand never replaces these)
-- the channel's rules on a composed post: video channels post video, hashtag channels end with the hashtags
create function app.social_dress(x jsonb, p_channel text, c jsonb) returns jsonb language plpgsql immutable set search_path = pg_catalog, pg_temp as $$
declare v_tags text := btrim(coalesce(c ->> 'hashtags', '')); v_cap text := btrim(x ->> 'caption');
begin
  if coalesce(c -> 'hashtag_channels', '[]'::jsonb) ? p_channel and v_tags <> '' and position(v_tags in v_cap) = 0 then v_cap := v_cap || E'\n\n' || left(v_tags, 300); end if;
  return jsonb_build_object('pillar', left(x ->> 'pillar', 80), 'path', nullif(x ->> 'path', ''), 'caption', left(v_cap, 2200),
    'format', case when coalesce(c -> 'video_channels', '[]'::jsonb) ? p_channel then 'video' else coalesce(x ->> 'format', 'photo') end);
end $$;

-- Writes one month's drafts for every channel that has none, spread evenly over the month. Without p.month it writes
-- next month, and only on or after the plan day.
create function app.social_generate(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare c jsonb := app.social_config(); v_today date := (now() at time zone 'America/Toronto')::date; v_month date;
  v_n integer := least(greatest(coalesce((c ->> 'per_channel')::integer, 12), 1), 31); v_days integer; v_time time; ch text; i integer; v_made integer := 0; x jsonb;
begin
  begin v_month := date_trunc('month', nullif(p ->> 'month', '')::date)::date;
  exception when others then raise exception 'Choose a month.' using errcode = 'P0001'; end;
  if v_month is null then
    if extract(day from v_today) < least(greatest(coalesce((c ->> 'plan_day')::integer, 20), 1), 28) then return jsonb_build_object('created', 0); end if;
    v_month := (date_trunc('month', v_today) + interval '1 month')::date;
  end if;
  if not coalesce((c ->> 'on')::boolean, true) then return jsonb_build_object('created', 0, 'month', v_month); end if;
  begin v_time := coalesce(c ->> 'post_time', '18:00')::time; exception when others then v_time := '18:00'; end;
  v_days := extract(day from (v_month + interval '1 month - 1 day'))::integer;
  for ch in select distinct btrim(lower(e)) from jsonb_array_elements_text(coalesce(c -> 'channels', '[]'::jsonb)) e where btrim(lower(e)) ~ '^[a-z]{1,20}$' loop
    continue when exists (select 1 from app.social_plan_post s where s.month = v_month and s.channel = ch);
    for i in 0 .. v_n - 1 loop
      x := app.social_dress(app.social_compose(i, ch, v_month), ch, c);
      insert into app.social_plan_post (month, channel, day, post_time, seed, pillar, format, caption, path)
      values (v_month, ch, v_month + least((i * v_days) / v_n, v_days - 1), v_time, i, x ->> 'pillar', x ->> 'format', x ->> 'caption', x ->> 'path')
      on conflict do nothing;
      if found then v_made := v_made + 1; end if;
    end loop;
  end loop;
  if v_made > 0 then
    return jsonb_build_object('created', v_made, 'month', v_month) || coalesce(app.social_after('ready', jsonb_build_object('month', v_month, 'count', v_made)), '{}'::jsonb);
  end if;
  return jsonb_build_object('created', 0, 'month', v_month);
end $$;

create function app.social_plan_job() returns jsonb language sql security definer set search_path = pg_catalog, pg_temp as $$ select app.social_generate('{}'::jsonb) $$;

-- the staff page: one month (asked, else the first with drafts, else the latest), its counts and format mix, its posts
create function app.social_plan(p jsonb) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare v_month date; v_now date := date_trunc('month', now() at time zone 'America/Toronto')::date;
begin
  begin v_month := date_trunc('month', nullif(p ->> 'month', '')::date)::date; exception when others then v_month := null; end;
  v_month := coalesce(v_month, (select min(s.month) from app.social_plan_post s where s.month >= v_now and s.status = 'draft'),
    (select max(s.month) from app.social_plan_post s), v_now);
  return jsonb_build_object('month', v_month,
    'months', (select coalesce(jsonb_agg(m order by m desc), '[]'::jsonb) from (select distinct s.month m from app.social_plan_post s) z),
    'counts', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select s.status, count(*) n from app.social_plan_post s where s.month = v_month group by 1) z),
    'formats', (select coalesce(jsonb_object_agg(format, n), '{}'::jsonb) from (select s.format, count(*) n from app.social_plan_post s where s.month = v_month group by 1) z),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'channel', s.channel, 'day', s.day, 'time', to_char(s.post_time, 'HH24:MI'), 'pillar', s.pillar,
        'theme', s.pillar, 'format', s.format, 'caption', s.caption, 'path', s.path, 'status', s.status, 'by', app.social_who(s.decided_by), 'decided_at', s.decided_at,
        'posted_at', s.posted_at, 'posted_url', s.posted_url) order by s.day, s.channel), '[]'::jsonb) from app.social_plan_post s where s.month = v_month));
end $$;

create function app.social_decide(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare s app.social_plan_post; v_do text := coalesce(p ->> 'do', ''); x jsonb; v_seed integer; v_url text := nullif(btrim(coalesce(p ->> 'url', '')), ''); c jsonb;
begin
  begin select * into s from app.social_plan_post where id = (p ->> 'id')::uuid for update; exception when invalid_text_representation then s := null; end;
  if s.id is null then raise exception 'That post was not found.' using errcode = 'P0001'; end if;
  if v_do = 'save' then
    if s.status = 'posted' then raise exception 'This post is already out.' using errcode = 'P0001'; end if;
    if length(btrim(coalesce(p ->> 'caption', ''))) < 10 then raise exception 'Write the caption (at least a sentence).' using errcode = 'P0001'; end if;
    update app.social_plan_post set caption = left(btrim(p ->> 'caption'), 2200), status = 'draft', decided_by = null, decided_at = null where id = s.id;
  elsif v_do = 'regenerate' then
    if s.status not in ('draft', 'rejected') then raise exception 'Only a draft or a post set aside can be written again.' using errcode = 'P0001'; end if;
    c := app.social_config();
    -- the next seed whose words differ, so writing again always changes the post and keeps its day and channel
    for i in 1 .. 50 loop
      v_seed := s.seed + i;
      x := app.social_dress(app.social_compose(v_seed, s.channel, s.month), s.channel, c);
      exit when x ->> 'caption' is distinct from s.caption;
    end loop;
    update app.social_plan_post set seed = v_seed, pillar = x ->> 'pillar', format = x ->> 'format', caption = x ->> 'caption', path = x ->> 'path',
      status = 'draft', decided_by = null, decided_at = null where id = s.id;
  elsif v_do in ('approve', 'reject') then
    if s.status = 'posted' then raise exception 'This post is already out.' using errcode = 'P0001'; end if;
    update app.social_plan_post set status = case v_do when 'approve' then 'approved' else 'rejected' end, decided_by = app.social_actor(), decided_at = now() where id = s.id;
  elsif v_do = 'posted' then
    if s.status = 'posted' then raise exception 'This post is already marked as posted.' using errcode = 'P0001'; end if;
    if v_url is not null and (v_url !~ '^https://' or length(v_url) > 300) then raise exception 'Paste the full post address, starting with https://.' using errcode = 'P0001'; end if;
    update app.social_plan_post set status = 'posted', posted_at = now(), posted_url = v_url where id = s.id;
  elsif v_do = 'approve_all' then
    update app.social_plan_post set status = 'approved', decided_by = app.social_actor(), decided_at = now() where month = s.month and status = 'draft';
  else raise exception 'That action is not available.' using errcode = 'P0001';
  end if;
  perform app.social_after('decided', jsonb_build_object('id', s.id, 'do', v_do, 'month', s.month, 'channel', s.channel, 'day', s.day));
  if not exists (select 1 from app.social_plan_post x2 where x2.month = s.month and x2.status = 'draft') then
    perform app.social_after('cleared', jsonb_build_object('month', s.month));
  end if;
  return jsonb_build_object('id', s.id, 'do', v_do);
end $$;

-- the drafts as items of the hub's approvals feed (hub-bridge.sql.tmpl shape), decided in the hub as 'social_post:<id>'
create function app.social_approvals() returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(x order by x ->> 'raised_at' desc), '[]'::jsonb) from (
    select jsonb_build_object('id', 'social_post:' || s.id, 'kind', 'social_post', 'title', initcap(s.channel) || ' post for ' || to_char(s.day, 'FMMon FMDD'),
             'detail', left(s.caption, 280), 'amount_cents', null, 'currency', null, 'money', false, 'decide', 'hub',
             'role', coalesce(app.social_config() ->> 'role', 'admin'), 'requested_by', 'Social plan',
             'url', coalesce(app.social_config() ->> 'path', '/staff/social') || '?month=' || s.month,
             'raised_at', s.created_at, 'due_at', (s.day + s.post_time) at time zone 'America/Toronto') x
      from app.social_plan_post s where s.status = 'draft' order by s.day limit 100) q $$;

revoke all on function app.social_plan_guard(), app.social_config(), app.social_actor(), app.social_who(uuid), app.social_compose(integer, text, date),
  app.social_after(text, jsonb), app.social_dress(jsonb, text, jsonb), app.social_generate(jsonb), app.social_plan_job(), app.social_plan(jsonb),
  app.social_decide(jsonb), app.social_approvals() from public, anon, authenticated;
grant select, insert, update on app.social_topic, app.social_plan_post to service_role;
grant usage on sequence app.social_topic_id_seq to service_role;
grant execute on function app.social_config(), app.social_actor(), app.social_who(uuid), app.social_compose(integer, text, date), app.social_after(text, jsonb), app.social_dress(jsonb, text, jsonb),
  app.social_generate(jsonb), app.social_plan_job(), app.social_plan(jsonb), app.social_decide(jsonb), app.social_approvals() to service_role;

-- ------------------------------------------------------------------ BuyBack configures the kit
alter table app.social_plan_post add constraint social_plan_post_decided_by_fkey foreign key (decided_by) references app.staff (id) on delete set null;
create index social_plan_post_staff on app.social_plan_post (decided_by);
alter table app.social_post add column plan_post_id uuid unique references app.social_plan_post (id) on delete set null;

-- Facebook only: Instagram needs a picture, added by hand on Growth
create or replace function app.social_config() returns jsonb language sql stable set search_path = app, pg_temp as $$
  select jsonb_build_object('on', app.setting_bool('social_plan_on', true), 'channels', '["facebook"]'::jsonb, 'per_channel', app.setting_num('social_plan_posts', 12)::integer,
    'plan_day', app.setting_num('social_plan_day', 20)::integer, 'post_time', app.setting_text('social_plan_time', '18:00'), 'hashtags', '',
    'hashtag_channels', '[]'::jsonb, 'video_channels', '[]'::jsonb, 'role', 'admin', 'path', '/admin/growth') $$;

create or replace function app.social_actor() returns uuid language sql stable set search_path = app, pg_temp as $$ select app.staff_now() $$;
create or replace function app.social_who(p_staff uuid) returns text language sql stable set search_path = app, pg_temp as $$ select st.name from app.staff st where st.id = p_staff $$;

-- the four pillars of 0090 (a model page, how selling works, business fleets, before you sell)
create or replace function app.social_compose(p_seed integer, p_channel text, p_month date) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('pillar', x ->> 'pillar', 'format', 'photo', 'caption', x ->> 'body', 'path', x ->> 'link') from app.social_plan_compose(p_seed, p_month) x $$;

-- An approved post still ahead is one scheduled row for the publisher, at its time; any other state cancels a waiting row.
create function app.social_plan_send(p_month date) returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into app.social_post (body, link, channels, publish_at, status, plan_month, pillar, created_by, plan_post_id)
  select left(s.caption, 2000), s.path, array['facebook'], (s.day + s.post_time) at time zone 'America/Toronto', 'scheduled', s.month, s.pillar, s.decided_by, s.id
    from app.social_plan_post s
   where s.month = p_month and s.status = 'approved' and s.channel = 'facebook' and (s.day + s.post_time) at time zone 'America/Toronto' > now()
  on conflict (plan_post_id) do update set body = excluded.body, link = excluded.link, publish_at = excluded.publish_at, pillar = excluded.pillar,
    created_by = excluded.created_by, status = 'scheduled'
    where app.social_post.status in ('draft', 'scheduled', 'cancelled');
  update app.social_post sp set status = 'cancelled' from app.social_plan_post s
   where sp.plan_post_id = s.id and s.month = p_month and s.status <> 'approved' and sp.status in ('draft', 'scheduled');
end $$;

-- the publisher sent it: the plan post reads posted. Staff cancelled it on Growth: the plan post is set aside, so a later
-- decision in that month never schedules it again.
create function app.social_plan_sent() returns trigger language plpgsql set search_path = app, pg_temp as $$
begin
  if new.plan_post_id is not null and new.status = 'posted' and old.status is distinct from 'posted' then
    update app.social_plan_post set status = 'posted', posted_at = coalesce(new.posted_at, now()) where id = new.plan_post_id and status = 'approved';
  elsif new.plan_post_id is not null and new.status = 'cancelled' and old.status = 'scheduled' then
    update app.social_plan_post set status = 'rejected', decided_by = app.staff_now(), decided_at = now() where id = new.plan_post_id and status = 'approved';
  end if;
  return new;
end $$;
create trigger social_post_plan_sent after update of status on app.social_post for each row execute function app.social_plan_sent();

-- the Admin's To do and alert for a new plan, the long dash rule and the time rule of 0090, the publisher's rows
create or replace function app.social_after(p_event text, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_month date := (p ->> 'month')::date; s app.social_plan_post;
begin
  if p_event = 'ready' then
    if not exists (select 1 from app.todo t where t.source = 'social_plan:' || v_month and t.done_at is null) then
      insert into app.todo (title, due, priority, source) values ('Approve the social plan for ' || to_char(v_month, 'FMMonth YYYY') || ' on Growth (' || (p ->> 'count') || ' posts)', v_month - 3, 2, 'social_plan:' || v_month);
    end if;
    insert into app.alert (staff_id, code, tier, title, url, grp)
    select st.id, 'social_plan_ready', 'normal', 'The social plan for ' || to_char(v_month, 'FMMonth YYYY') || ' is ready to approve', '/admin/growth?month=' || v_month, 'growth'
      from app.staff st where st.active and (st.role in ('admin', 'sales') or st.owner);
    perform app.live_bump(array['todos', 'alerts']);
  elsif p_event = 'decided' then
    select * into s from app.social_plan_post where id = (p ->> 'id')::uuid;
    if p ->> 'do' = 'save' and s.caption ~ ('[' || chr(8212) || chr(8211) || ']') then
      raise exception 'Use a comma or a full stop instead of a long dash.' using errcode = 'P0001'; end if;
    if p ->> 'do' = 'approve' and (s.day + s.post_time) at time zone 'America/Toronto' < now() then
      raise exception 'Its time has passed: set it aside and write a new post.' using errcode = 'P0001'; end if;
    -- approve all leaves a draft whose time has passed as a draft (it could never be sent)
    if p ->> 'do' = 'approve_all' then
      update app.social_plan_post x set status = 'draft', decided_by = null, decided_at = null
       where x.month = s.month and x.status = 'approved' and x.decided_at = now() and (x.day + x.post_time) at time zone 'America/Toronto' < now()
         and not exists (select 1 from app.social_post sp where sp.plan_post_id = x.id and sp.status in ('scheduled', 'posted', 'failed'));
    end if;
    perform app.social_plan_send(s.month);
    perform app.live_bump(array['todos']);
  elsif p_event = 'cleared' then
    update app.todo set done_at = now() where source = 'social_plan:' || v_month and done_at is null;
  end if;
  return '{}'::jsonb;
end $$;

-- every plan row of 0090, with its id and state (scheduled or failed: approved; cancelled: set aside)
insert into app.social_plan_post (id, month, channel, day, post_time, seed, pillar, format, caption, path, status, decided_by, posted_at, created_at)
select sp.id, sp.plan_month, 'facebook', (sp.publish_at at time zone 'America/Toronto')::date, (sp.publish_at at time zone 'America/Toronto')::time, 0,
       coalesce(sp.pillar, 'Social post'), 'photo', sp.body, sp.link,
       case sp.status when 'draft' then 'draft' when 'cancelled' then 'rejected' when 'posted' then 'posted' else 'approved' end,
       case when sp.status <> 'draft' then sp.created_by end, sp.posted_at, sp.created_at
  from app.social_post sp where sp.plan_month is not null
on conflict do nothing;
update app.social_post sp set plan_post_id = sp.id where sp.plan_month is not null and exists (select 1 from app.social_plan_post n where n.id = sp.id);
do $$ begin
  if exists (select 1 from app.social_post where plan_month is not null and plan_post_id is null) then
    raise exception 'a 0090 plan row was not copied (two posts on one day?): copy it by hand before this migration';
  end if;
end $$;

-- the 0090 image's door name answers through the kit (body is the caption)
create or replace function app.social_plan_decide(p jsonb) returns jsonb language sql security definer set search_path = app, pg_temp as $$
  select app.social_decide((p - 'body') || case when p ? 'body' then jsonb_build_object('caption', p ->> 'body') else '{}'::jsonb end) $$;

insert into app.door_route (route, fn, roles, refusal) values ('admin_read:social_plan', 'app.social_plan', null, null), ('admin_do:social_decide', 'app.social_decide', null, null);

-- the hub: drafts in its approvals feed, approved or set aside there by an Admin through the door
insert into app.hub_door_allow (call, name, area, label, path) values
  ('admin_read', 'social_plan', 'content', 'Social plan', '/admin/growth'),
  ('admin_do', 'social_decide', 'content', 'Social plan decide', '/admin/growth')
on conflict do nothing;
select pg_temp.patch_fn('app.internal_approvals()'::regprocedure,
  $old$    limit 200) q(x)$old$,
  $new$    union all
    select x from jsonb_array_elements(app.social_approvals()) x
    limit 200) q(x)$new$);
select pg_temp.patch_fn('app.internal_approval_decide(uuid, text, boolean, text, text)'::regprocedure,
  $old$    when 'other' then raise exception 'Open it in BuyBack Program to see the page or the picture.' using errcode = 'P0001';$old$,
  $new$    when 'social_post' then
      perform app._hub_door(p_staff, 'admin_do', 'social_decide', jsonb_build_object('id', v_ref, 'do', case when p_approve then 'approve' else 'reject' end));
    when 'other' then raise exception 'Open it in BuyBack Program to see the page or the picture.' using errcode = 'P0001';$new$);

-- the web app reaches the plan through the door; only the job is called by the tick (db/tests/02_security.sql pins the list)
revoke all on function app.social_plan_guard(), app.social_config(), app.social_actor(), app.social_who(uuid), app.social_compose(integer, text, date),
  app.social_after(text, jsonb), app.social_dress(jsonb, text, jsonb), app.social_generate(jsonb), app.social_plan(jsonb), app.social_decide(jsonb),
  app.social_approvals(), app.social_plan_send(date), app.social_plan_sent(), app.social_plan_decide(jsonb) from public, anon, authenticated, service_role;
revoke all on function app.social_plan_job() from public, anon, authenticated;
grant execute on function app.social_plan_job() to service_role;
revoke all on app.social_topic, app.social_plan_post from service_role;
revoke all on sequence app.social_topic_id_seq from service_role;

update app.schema_marker set version = 91, applied_at = now();
