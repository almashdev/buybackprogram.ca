-- 0090: The monthly social plan (almash REQ-008). Social posts were written one at a time by an Admin and posted by the
-- tick (0043, 0049). Now, on and after the plan day (setting, the 20th), the daily job writes next month's Facebook
-- posts as drafts: a pillar (a model page, how selling works, business fleets, before you sell), the text from our own
-- settings and model list, a link and a time. An Admin reads, edits, approves or sets aside each draft on Growth;
-- only an approved draft becomes "scheduled", and only a scheduled post is ever sent (social_due). Instagram needs a
-- picture, so the plan stays on Facebook until a picture is added by hand.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, grp, is_public) values
  ('social_plan_on', 'true', 'Write next month''s social plan as drafts on the plan day', 'growth', false),
  ('social_plan_posts', '12', 'Social plan: posts each month (1 to 31)', 'growth', false),
  ('social_plan_day', '20', 'Social plan: day of the month the next plan is written (1 to 28)', 'growth', false),
  ('social_plan_time', '"18:00"', 'Social plan: time of day each post goes out, Toronto time', 'growth', false);

alter table app.social_post add column plan_month date check (plan_month is null or extract(day from plan_month) = 1),
  add column pillar text check (pillar is null or length(pillar) between 3 and 80);
create index social_post_plan on app.social_post (plan_month) where plan_month is not null;

-- one draft from a seed: the pillar rotates over four, the model over the active models
create function app.social_plan_compose(p_seed integer, p_month date) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare m record; v_n integer; v_k integer := abs(p_seed) / 4; v_site text := 'https://buybackprogram.ca';
begin
  case abs(p_seed) % 4
    when 0 then
      select count(*) into v_n from app.device_model where active;
      select slug, name into m from app.device_model where active order by sort, slug offset (v_k + extract(month from p_month)::integer) % greatest(v_n, 1) limit 1;
      return jsonb_build_object('pillar', 'Model: ' || coalesce(m.name, 'Your phone'), 'link', case when m.slug is null then v_site || '/sell' else v_site || '/worth/' || m.slug end,
        'body', 'What is your ' || coalesce(m.name, 'phone') || ' worth today? See the price for every storage size and condition, get a quote in seconds and send it with a free prepaid label.');
    when 1 then
      return jsonb_build_object('pillar', 'How selling works', 'link', v_site || '/how-it-works',
        'body', 'Selling a phone, tablet or laptop with us: get a quote in seconds, send it with a free prepaid label, and get paid ' || app.setting_text('payout_time_text', 'once it is checked') || '.');
    when 2 then
      return jsonb_build_object('pillar', 'Business fleets', 'link', v_site || '/business',
        'body', 'Upgrading your company''s phones or laptops? Send us the list, get one offer for the whole fleet, and we collect, check and pay with a statement for your books.');
    else
      return jsonb_build_object('pillar', 'Before you sell', 'link', v_site || '/how-it-works',
        'body', case v_k % 2 when 0 then 'Before you sell: back up your photos, sign out of your Apple or Google account and turn off Find My. Then a factory reset, and it is ready to send.'
          else 'Tip: keep the box and the charger if you still have them, and take a photo of the screen turned on. It helps the check go faster.' end);
  end case;
end $$;

-- Writes one month's drafts. Without p_month it writes next month, only on or after the plan day and only once.
create function app.social_plan_make(p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_today date := (now() at time zone 'America/Toronto')::date; v_month date; v_n integer := least(greatest(app.setting_num('social_plan_posts', 12)::integer, 1), 31);
  v_days integer; v_time time; i integer; x jsonb; v_made integer := 0; s record;
begin
  begin v_month := date_trunc('month', nullif(p ->> 'month', '')::date)::date;
  exception when others then raise exception 'Choose a month.' using errcode = 'P0001'; end;
  if v_month is null then
    if extract(day from v_today) < least(greatest(app.setting_num('social_plan_day', 20)::integer, 1), 28) then return jsonb_build_object('created', 0); end if;
    v_month := (date_trunc('month', v_today) + interval '1 month')::date;
  end if;
  if not app.setting_bool('social_plan_on', true) or exists (select 1 from app.social_post where plan_month = v_month) then return jsonb_build_object('created', 0, 'month', v_month); end if;
  begin v_time := app.setting_text('social_plan_time', '18:00')::time; exception when others then v_time := '18:00'; end;
  v_days := extract(day from (v_month + interval '1 month - 1 day'))::integer;
  for i in 0 .. v_n - 1 loop
    x := app.social_plan_compose(i, v_month);
    insert into app.social_post (body, link, channels, publish_at, status, plan_month, pillar)
    values (x ->> 'body', x ->> 'link', array['facebook'], ((v_month + least((i * v_days) / v_n, v_days - 1)) + v_time) at time zone 'America/Toronto', 'draft', v_month, x ->> 'pillar');
    v_made := v_made + 1;
  end loop;
  insert into app.todo (title, due, priority, source) values ('Approve the social plan for ' || to_char(v_month, 'FMMonth YYYY') || ' on Growth (' || v_made || ' posts)', v_month - 3, 2, 'social_plan:' || v_month);
  for s in select id from app.staff where active and (role in ('admin', 'sales') or owner) loop
    insert into app.alert (staff_id, code, tier, title, url, grp) values (s.id, 'social_plan_ready', 'normal', 'The social plan for ' || to_char(v_month, 'FMMonth YYYY') || ' is ready to approve', '/admin/growth', 'growth');
  end loop;
  perform app.live_bump(array['todos', 'alerts']);
  return jsonb_build_object('created', v_made, 'month', v_month);
end $$;
create function app.social_plan_job() returns jsonb language sql security definer set search_path = app, pg_temp as $$ select app.social_plan_make('{}'::jsonb) $$;

-- Admin: approve (the draft is scheduled at its time), save an edit (stays a draft), or set it aside (cancelled).
create function app.social_plan_decide(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.social_post; v_do text := coalesce(p ->> 'do', ''); v_body text := btrim(coalesce(p ->> 'body', ''));
begin
  begin select * into s from app.social_post where id = (p ->> 'id')::uuid and status = 'draft' for update; exception when invalid_text_representation then s := null; end;
  if s.id is null then raise exception 'That draft is no longer waiting.' using errcode = 'P0001'; end if;
  if v_do = 'save' then
    if length(v_body) < 10 then raise exception 'Write the post (at least a sentence).' using errcode = 'P0001'; end if;
    if v_body ~ ('[' || chr(8212) || chr(8211) || ']') then raise exception 'Use a comma or a full stop instead of a long dash.' using errcode = 'P0001'; end if;
    update app.social_post set body = left(v_body, 2000) where id = s.id;
  elsif v_do = 'approve' then
    if s.publish_at < now() then raise exception 'Its time has passed: set it aside and write a new post.' using errcode = 'P0001'; end if;
    update app.social_post set status = 'scheduled', created_by = app.staff_now() where id = s.id;
  elsif v_do = 'reject' then
    update app.social_post set status = 'cancelled', created_by = app.staff_now() where id = s.id;
  else raise exception 'That action is not available.' using errcode = 'P0001';
  end if;
  if s.plan_month is not null and not exists (select 1 from app.social_post x where x.plan_month = s.plan_month and x.status = 'draft') then
    update app.todo set done_at = now() where source = 'social_plan:' || s.plan_month and done_at is null;
  end if;
  perform app.live_bump(array['todos']);
  return jsonb_build_object('ok', true);
end $$;

-- the Growth list carries the plan's pillar, so a draft reads as part of the plan
select pg_temp.patch_fn('app.social_list(jsonb)'::regprocedure, $o$'status', status,$o$, $o$'status', status, 'pillar', pillar,$o$);

insert into app.door_route (route, fn, roles, refusal) values ('admin_do:social_plan_decide', 'app.social_plan_decide', null, null);
revoke all on function app.social_plan_compose(integer, date), app.social_plan_make(jsonb), app.social_plan_job(), app.social_plan_decide(jsonb) from public, anon, authenticated;
grant execute on function app.social_plan_job() to service_role;
update app.schema_marker set version = 90, applied_at = now();
