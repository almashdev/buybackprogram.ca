-- Release 4, part 4: the open marketing and media rows.
--   * Call me now on the site: the visitor leaves a number, Sales are rung in the portal at once and press Call (the hub
--     places the call on the shared line); a request nobody takes in time becomes a call-back lead with a To do.
--   * Intake photo touch-ups (before and after): a model straightens, lights and cleans the background of an original
--     intake or seller photo, never of an edited one; a person approves each result, the original is always kept.
--   * Short social videos: a script from our own prices for a model, rendered by the video service, with caption,
--     length and cover; scheduled into the next free posting slot and posted with the social posts.
--   * Event pages: buyback drives and trade-in days, published on /events with the date and place.
--   * Marketing photo scenes: a model of device placed in a scene (desk, flat lay, hand), approved before use, and the
--     marketing photo library (drive imports land here too).
--   * Advertising: campaigns per channel with a daily budget, spend and leads per day, an automatic pause when a
--     campaign costs more per lead than the setting, and a draft campaign when our price for a model rises.
--   * Directories and listing channels: the sign-up list with status and the standard answers, and a price feed per
--     channel behind its own token.
--   * Drive photo import: photos from a shared Google Drive folder into the marketing library (only the Drive API is
--     called, with the folder id; never the address a person typed).
-- From CarmaCars 0970/1880 (call), 0990/2100/2200/2400/2690 (photos), 2210/2220 (video), 1053 (scenes), 0167 (ads),
-- 0216 (channels), 0760 (drive import) and the events page, adapted to BuyBack nouns.

insert into app.setting (key, value, label, grp, is_public) values
  ('site_call_on', 'true', 'Show the Call me now button beside quotes and on the contact page', 'phone', true),
  ('site_call_ring_seconds', '90', 'Seconds a Call me now request rings Sales before it becomes a call-back', 'phone', false),
  ('photo_edit_on', 'true', 'Offer photo touch-ups (background, light, straighten) on intake and seller photos', 'media', false),
  ('video_on', 'true', 'Make short social videos from our prices (rendered once the video key is set on the server)', 'media', false),
  ('video_slots', '"11:30,19:00"', 'Posting slots for short videos, Toronto time (comma separated)', 'media', false),
  ('events_on', 'true', 'Show published events on /events', 'growth', true),
  ('scenes_on', 'true', 'Make marketing photos of device models in scenes (once the image key is set on the server)', 'media', false),
  ('ads_on', 'true', 'Run the advertising automation (spends only once the ad account keys are set on the server)', 'ads', false),
  ('ads_daily_cap_cents', '3000', 'Most all campaigns together may spend in one day, in cents', 'ads', false),
  ('ads_max_cents_per_lead', '2500', 'Pause a campaign whose cost per lead over 7 days is above this, in cents', 'ads', false),
  ('ads_price_rise_pct', '10', 'Draft a campaign when our top price for a model rises by this percent or more', 'ads', false),
  ('drive_import_on', 'true', 'Import photos from shared Google Drive folders into the marketing library', 'media', false);

-- ------------------------------------------------------------------ Call me now
create table app.site_call (
  id         uuid primary key default gen_random_uuid(),
  phone      text not null check (phone ~ '^\+[0-9]{8,15}$'),
  lead_id    uuid references app.lead (id) on delete set null,
  quote_id   uuid references app.quote (id) on delete set null,
  path       text check (length(path) <= 300),
  status     text not null default 'ringing' check (status in ('ringing', 'taken', 'missed')),
  taken_by   uuid references app.staff (id) on delete set null,
  taken_at   timestamptz,
  created_at timestamptz not null default now()
);
create index site_call_ringing on app.site_call (created_at) where status = 'ringing';
create index site_call_lead on app.site_call (lead_id);
create index site_call_quote on app.site_call (quote_id);
create index site_call_taken_by on app.site_call (taken_by);
alter table app.site_call enable row level security;
revoke all on app.site_call from public, anon, authenticated;

-- The server has checked the bot check and the number. Sales get an urgent alert on every open portal page.
create function app.site_call_start(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_phone text := p ->> 'phone'; v_lead jsonb; v_id uuid; q app.quote; s record;
begin
  if not app.setting_bool('site_call_on', true) then raise exception 'Calls are not offered right now. Leave your number and we call you back.' using errcode = 'P0001'; end if;
  if v_phone !~ '^\+[0-9]{8,15}$' then raise exception 'Enter a mobile number with the area code.' using errcode = 'P0001'; end if;
  if not app.rate_limit('site_call:' || coalesce(p ->> 'ip_key', 'unknown'), 3, interval '1 day') then
    raise exception 'We already have your number. A person calls you %.', app.setting_text('reply_time_text', 'soon') using errcode = 'P0001'; end if;
  select * into q from app.quote where id = nullif(p ->> 'quote_id', '')::uuid;
  v_lead := app.lead_capture(jsonb_build_object('kind', case when q.id is not null then 'sell' else 'contact' end, 'form', 'call_now', 'phone', v_phone, 'quote_id', q.id,
    'message', 'Asked to be called now' || case when q.id is not null then ' about this quote.' else '.' end, 'path', left(p ->> 'path', 300), 'visitor', left(p ->> 'visitor', 64),
    'dedupe_key', 'callnow:' || v_phone || ':' || app.today_toronto()));
  insert into app.site_call (phone, lead_id, quote_id, path) values (v_phone, (v_lead ->> 'id')::uuid, q.id, left(p ->> 'path', 300)) returning id into v_id;
  for s in select id from app.staff where active and (role in ('sales', 'admin') or owner) loop
    insert into app.alert (staff_id, code, tier, title, url, grp) values (s.id, 'staff_site_call', 'urgent', 'Call me now: a visitor is waiting for a call', '/staff/leads/' || (v_lead ->> 'id'), 'site');
  end loop;
  perform app.live_bump(array['alerts', 'leads']);
  return jsonb_build_object('ok', true, 'ring_seconds', app.setting_num('site_call_ring_seconds', 90));
end $$;
-- Sales press Call on the lead: the request is theirs and the lead is claimed for them.
create function app.site_call_take(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare c app.site_call;
begin
  update app.site_call set status = 'taken', taken_by = app.staff_now(), taken_at = now() where lead_id = (p ->> 'lead_id')::uuid and status in ('ringing', 'missed') returning * into c;
  if c.id is not null then update app.lead set owner_id = coalesce(owner_id, app.staff_now()) where id = c.lead_id; end if;
  return jsonb_build_object('ok', true, 'taken', c.id is not null);
end $$;
-- Every minute: a request nobody took in time becomes a call-back with a To do.
create function app.site_calls_tick() returns jsonb
language plpgsql security definer set search_path = app as $$
declare c app.site_call; n integer := 0;
begin
  for c in update app.site_call set status = 'missed' where status = 'ringing' and created_at < now() - make_interval(secs => app.setting_num('site_call_ring_seconds', 90)) returning * loop
    update app.lead set next_step = 'Call back' where id = c.lead_id;
    insert into app.todo (title, due, priority, source, kind, role, url) values ('Call back a visitor who asked to be called now', app.today_toronto(), 1, 'sitecall:' || c.id, 'task', 'sales', '/staff/leads/' || c.lead_id) on conflict do nothing;
    n := n + 1;
  end loop;
  if n > 0 then perform app.live_bump(array['todos']); end if;
  return jsonb_build_object('missed', n);
end $$;

-- ------------------------------------------------------------------ photo touch-ups (before and after)
create table app.photo_edit (
  id          uuid primary key default gen_random_uuid(),
  doc_id      uuid not null references app.document (id) on delete cascade,
  kind        text not null default 'clean' check (kind in ('clean', 'light', 'straighten')),
  status      text not null default 'queued' check (status in ('queued', 'done', 'approved', 'rejected', 'failed')),
  result_key  text unique check (result_key is null or result_key ~ '^edits/[0-9a-f-]{36}\.(jpg|png)$'),
  content_type text check (content_type is null or content_type in ('image/jpeg', 'image/png')),
  attempts    integer not null default 0,
  error       text,
  requested_by uuid references app.staff (id) on delete set null,
  decided_by  uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  unique (doc_id, kind)
);
create index photo_edit_queue on app.photo_edit (created_at) where status = 'queued';
create index photo_edit_requested on app.photo_edit (requested_by);
create index photo_edit_decided on app.photo_edit (decided_by);
alter table app.photo_edit enable row level security;
revoke all on app.photo_edit from public, anon, authenticated;
create function app.photo_edit_request(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare d app.document; v_kind text := coalesce(nullif(p ->> 'kind', ''), 'clean');
begin
  if not app.setting_bool('photo_edit_on', true) then raise exception 'Photo touch-ups are switched off in Settings.' using errcode = 'P0001'; end if;
  select * into d from app.document where id = (p ->> 'doc_id')::uuid and purged_at is null;
  -- originals only: a touch-up is always made from the photo as it was taken
  if d.id is null or d.kind not in ('intake_photo', 'device_photo') then raise exception 'Choose an intake or seller photo of the device.' using errcode = 'P0001'; end if;
  if v_kind not in ('clean', 'light', 'straighten') then raise exception 'Choose the touch-up.' using errcode = 'P0001'; end if;
  insert into app.photo_edit (doc_id, kind, requested_by) values (d.id, v_kind, app.staff_now())
  on conflict (doc_id, kind) do update set status = 'queued', attempts = 0, error = null, result_key = null where app.photo_edit.status in ('rejected', 'failed');
  return jsonb_build_object('ok', true);
end $$;
create function app.photo_edit_take(p_limit integer) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'key', d.storage_key, 'content_type', d.content_type)), '[]') from (
    select * from app.photo_edit where status = 'queued' and attempts < 3 and app.setting_bool('photo_edit_on', true) order by created_at limit least(p_limit, 10)) e
  join app.document d on d.id = e.doc_id and d.purged_at is null $$;
create function app.photo_edit_result(p jsonb) returns void language sql security definer set search_path = app as $$
  update app.photo_edit set status = case when (p ->> 'ok')::boolean then 'done' when attempts >= 2 then 'failed' else 'queued' end, attempts = attempts + 1,
    result_key = case when (p ->> 'ok')::boolean then p ->> 'key' end, content_type = case when (p ->> 'ok')::boolean then p ->> 'content_type' end, error = left(p ->> 'error', 300)
  where id = (p ->> 'id')::uuid and status = 'queued' $$;
create function app.photo_edit_decide(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  update app.photo_edit set status = case when (p ->> 'approve')::boolean then 'approved' else 'rejected' end, decided_by = app.staff_now(), decided_at = now()
  where id = (p ->> 'id')::uuid and status = 'done';
  if not found then raise exception 'Only a finished touch-up can be approved or rejected.' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true);
end $$;
create function app.photo_edits_list(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'doc_id', e.doc_id, 'kind', e.kind, 'status', e.status, 'error', e.error, 'sale_code', s.code, 'sale_id', s.id, 'created_at', e.created_at) order by e.created_at desc), '[]')
  from (select * from app.photo_edit where (p ->> 'sale_id') is null or doc_id in (select id from app.document where sale_id = (p ->> 'sale_id')::uuid) order by created_at desc limit 60) e
  join app.document d on d.id = e.doc_id left join app.sale s on s.id = d.sale_id $$;
-- The file to show: the original and the result of one touch-up (staff only, through the server).
create function app.photo_edit_files(p_id uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('before', d.storage_key, 'before_type', d.content_type, 'after', e.result_key, 'after_type', e.content_type)
  from app.photo_edit e join app.document d on d.id = e.doc_id where e.id = p_id and d.purged_at is null $$;

-- ------------------------------------------------------------------ marketing photos: scenes, library, drive imports
create table app.marketing_scene (
  slug    text primary key check (slug ~ '^[a-z][a-z0-9-]{2,40}$'),
  label   text not null check (length(label) between 3 and 80),
  prompt  text not null check (length(prompt) between 20 and 600),
  active  boolean not null default true
);
insert into app.marketing_scene values
  ('desk', 'On an office desk', 'The device lies on a clean light wooden office desk beside a notebook and a coffee cup, soft daylight from a window, no people, no logos other than the device.', true),
  ('flat-lay', 'Flat lay on a plain background', 'Top-down flat lay of the device on a plain warm grey background with soft shadows, centred, no props, no text.', true),
  ('in-hand', 'Held in a hand', 'A hand holds the device in front of a softly blurred living room, screen dark, natural light, no face visible.', true),
  ('box', 'Ready to ship', 'The device sits beside an open plain brown shipping box with paper padding on a table, bright and tidy, no labels or brand names.', true);
create table app.drive_import (
  id          uuid primary key default gen_random_uuid(),
  folder_id   text not null check (folder_id ~ '^[A-Za-z0-9_-]{10,80}$'),
  status      text not null default 'queued' check (status in ('queued', 'done', 'failed')),
  found       integer not null default 0,
  added       integer not null default 0,
  error       text,
  created_by  uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now(),
  done_at     timestamptz
);
create index drive_import_queue on app.drive_import (created_at) where status = 'queued';
create index drive_import_by on app.drive_import (created_by);
create table app.marketing_photo (
  id          uuid primary key default gen_random_uuid(),
  source      text not null check (source in ('scene', 'drive')),
  scene       text references app.marketing_scene (slug) on delete set null,
  model_id    uuid references app.device_model (id) on delete set null,
  import_id   uuid references app.drive_import (id) on delete set null,
  drive_file  text check (drive_file is null or drive_file ~ '^[A-Za-z0-9_-]{10,120}$'),
  label       text not null check (length(label) between 3 and 160),
  status      text not null default 'queued' check (status in ('queued', 'done', 'approved', 'rejected', 'failed')),
  key         text unique check (key is null or key ~ '^marketing/[0-9a-f-]{36}\.(jpg|png)$'),
  content_type text check (content_type is null or content_type in ('image/jpeg', 'image/png')),
  attempts    integer not null default 0,
  error       text,
  created_by  uuid references app.staff (id) on delete set null,
  decided_by  uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (import_id, drive_file)
);
create unique index marketing_photo_scene_once on app.marketing_photo (model_id, scene) where source = 'scene' and status <> 'rejected';
create index marketing_photo_queue on app.marketing_photo (created_at) where status = 'queued';
create index marketing_photo_model on app.marketing_photo (model_id);
create index marketing_photo_scene_ix on app.marketing_photo (scene);
create index marketing_photo_import on app.marketing_photo (import_id);
create index marketing_photo_by on app.marketing_photo (created_by);
create index marketing_photo_decided on app.marketing_photo (decided_by);
alter table app.marketing_scene enable row level security; alter table app.drive_import enable row level security; alter table app.marketing_photo enable row level security;
revoke all on app.marketing_scene, app.drive_import, app.marketing_photo from public, anon, authenticated;

create function app.marketing_photo_queue(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare m app.device_model; sc app.marketing_scene;
begin
  if not app.setting_bool('scenes_on', true) then raise exception 'Marketing scenes are switched off in Settings.' using errcode = 'P0001'; end if;
  select * into m from app.device_model where slug = p ->> 'model' and active;
  select * into sc from app.marketing_scene where slug = p ->> 'scene' and active;
  if m.id is null or sc.slug is null then raise exception 'Choose a model and a scene.' using errcode = 'P0001'; end if;
  insert into app.marketing_photo (source, scene, model_id, label, created_by) values ('scene', sc.slug, m.id, m.name || ': ' || sc.label, app.staff_now()) on conflict do nothing;
  if not found then raise exception 'That model already has a photo in that scene.' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true);
end $$;
create function app.marketing_photo_take(p_limit integer) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'source', x.source, 'prompt', sc.prompt, 'model', m.name, 'drive_file', x.drive_file)), '[]') from (
    select * from app.marketing_photo where status = 'queued' and attempts < 3 order by created_at limit least(p_limit, 10)) x
  left join app.marketing_scene sc on sc.slug = x.scene left join app.device_model m on m.id = x.model_id $$;
create function app.marketing_photo_result(p jsonb) returns void language sql security definer set search_path = app as $$
  update app.marketing_photo set status = case when (p ->> 'ok')::boolean then 'done' when attempts >= 2 then 'failed' else 'queued' end, attempts = attempts + 1,
    key = case when (p ->> 'ok')::boolean then p ->> 'key' end, content_type = case when (p ->> 'ok')::boolean then p ->> 'content_type' end, error = left(p ->> 'error', 300)
  where id = (p ->> 'id')::uuid and status = 'queued' $$;
create function app.marketing_photo_decide(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  update app.marketing_photo set status = case when (p ->> 'approve')::boolean then 'approved' else 'rejected' end, decided_by = app.staff_now() where id = (p ->> 'id')::uuid and status = 'done';
  if not found then raise exception 'Only a finished photo can be approved or rejected.' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true);
end $$;
-- Public: an approved marketing photo (for posts and pages). Anything else is not found.
create function app.marketing_photo_public(p_id uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('key', key, 'content_type', content_type) from app.marketing_photo where id = p_id and status = 'approved' and key is not null $$;
-- For Admin (the server checks the role): a finished photo waiting for approval.
create function app.marketing_photo_check(p_id uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('key', key, 'content_type', content_type) from app.marketing_photo where id = p_id and status in ('done', 'approved') and key is not null $$;

create function app.drive_import_start(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_folder text := substring(coalesce(p ->> 'folder', '') from '(?:folders/|id=|^)([A-Za-z0-9_-]{10,80})(?:[/?#].*)?$');
begin
  if not app.setting_bool('drive_import_on', true) then raise exception 'Drive imports are switched off in Settings.' using errcode = 'P0001'; end if;
  if v_folder is null then raise exception 'Paste the link of a shared Google Drive folder.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.drive_import where folder_id = v_folder and status = 'queued') then raise exception 'That folder is already waiting to be imported.' using errcode = 'P0001'; end if;
  insert into app.drive_import (folder_id, created_by) values (v_folder, app.staff_now());
  return jsonb_build_object('ok', true, 'folder_id', v_folder);
end $$;
create function app.drive_import_take() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'folder_id', folder_id)), '[]') from (select * from app.drive_import where status = 'queued' and app.setting_bool('drive_import_on', true) order by created_at limit 1) x $$;
-- p: id, ok, error, files: [{ id, name }] (images only, listed by the Drive API). Each file becomes a library photo to fetch.
create function app.drive_import_result(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare i app.drive_import; f jsonb; n integer := 0;
begin
  select * into i from app.drive_import where id = (p ->> 'id')::uuid and status = 'queued';
  if i.id is null then return jsonb_build_object('added', 0); end if;
  if not (p ->> 'ok')::boolean then update app.drive_import set status = 'failed', error = left(p ->> 'error', 300), done_at = now() where id = i.id; return jsonb_build_object('added', 0); end if;
  for f in select * from jsonb_array_elements(coalesce(p -> 'files', '[]')) limit 200 loop
    if (f ->> 'id') ~ '^[A-Za-z0-9_-]{10,120}$' then
      insert into app.marketing_photo (source, import_id, drive_file, label, created_by) values ('drive', i.id, f ->> 'id', left(coalesce(nullif(trim(f ->> 'name'), ''), 'Drive photo'), 160), i.created_by) on conflict do nothing;
      if found then n := n + 1; end if;
    end if;
  end loop;
  update app.drive_import set status = 'done', found = jsonb_array_length(coalesce(p -> 'files', '[]')), added = n, done_at = now() where id = i.id;
  return jsonb_build_object('added', n);
end $$;

-- ------------------------------------------------------------------ short social videos and the posting slots
alter table app.social_post add column video_url text check (video_url is null or video_url ~ '^https://');
create table app.social_video (
  id          uuid primary key default gen_random_uuid(),
  model_id    uuid references app.device_model (id) on delete set null,
  title       text not null check (length(title) between 5 and 100),
  script      jsonb not null,
  seconds     integer not null default 20 check (seconds in (15, 20, 30, 45, 60)),
  caption     text not null check (length(caption) between 10 and 2000),
  cover_text  text not null check (length(cover_text) between 3 and 60),
  status      text not null default 'queued' check (status in ('queued', 'ready', 'scheduled', 'posted', 'failed', 'cancelled')),
  video_url   text check (video_url is null or video_url ~ '^https://'),
  attempts    integer not null default 0,
  error       text,
  post_id     uuid unique references app.social_post (id) on delete set null,
  created_by  uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index social_video_queue on app.social_video (created_at) where status = 'queued';
create index social_video_model on app.social_video (model_id);
create index social_video_by on app.social_video (created_by);
alter table app.social_video enable row level security;
revoke all on app.social_video from public, anon, authenticated;
-- The script is built from the price table only: the hook, three price lines, the steps, the ask. Nothing invented.
create function app.video_draft(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare m app.device_model; v_lo integer; v_hi integer; v_top record; v_secs integer := coalesce(nullif(p ->> 'seconds', '')::integer, 20); v_id uuid;
begin
  if not app.setting_bool('video_on', true) then raise exception 'Short videos are switched off in Settings.' using errcode = 'P0001'; end if;
  if v_secs not in (15, 20, 30, 45, 60) then raise exception 'Choose a length of 15, 20, 30, 45 or 60 seconds.' using errcode = 'P0001'; end if;
  select * into m from app.device_model where slug = p ->> 'model' and active;
  if m.id is null then raise exception 'Choose a model.' using errcode = 'P0001'; end if;
  select min(price_cents), max(price_cents) into v_lo, v_hi from app.device_price where model_id = m.id and active;
  if v_hi is null then raise exception 'That model has no current price, so there is nothing to show.' using errcode = 'P0001'; end if;
  select storage, condition, price_cents into v_top from app.device_price where model_id = m.id and active order by price_cents desc limit 1;
  insert into app.social_video (model_id, title, script, seconds, caption, cover_text, created_by) values (m.id, 'What your ' || m.name || ' is worth', jsonb_build_array(
      jsonb_build_object('s', 0, 'text', 'What is your ' || m.name || ' worth today?'),
      jsonb_build_object('s', 3, 'text', 'Up to ' || app.money(v_hi) || ' for the ' || v_top.storage || ' in top condition.'),
      jsonb_build_object('s', 7, 'text', 'From ' || app.money(v_lo) || ', even cracked.'),
      jsonb_build_object('s', 11, 'text', 'Quote in seconds, free prepaid label, paid ' || app.setting_text('payout_time_text', 'fast') || '.'),
      jsonb_build_object('s', greatest(v_secs - 4, 14), 'text', 'Get your quote at buybackprogram.ca')),
    v_secs, 'Our offer for a used ' || m.name || ' today: ' || app.money(v_lo) || ' to ' || app.money(v_hi) || ' by storage and condition. Get your quote in seconds and ship it free.',
    left(m.name || ' ' || app.money(v_hi), 60), app.staff_now()) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;
create function app.video_take() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'script', script, 'seconds', seconds, 'cover_text', cover_text)), '[]') from (
    select * from app.social_video where status = 'queued' and attempts < 3 and app.setting_bool('video_on', true) order by created_at limit 2) x $$;
create function app.video_result(p jsonb) returns void language sql security definer set search_path = app as $$
  update app.social_video set status = case when (p ->> 'ok')::boolean then 'ready' when attempts >= 2 then 'failed' else 'queued' end, attempts = attempts + 1,
    video_url = case when (p ->> 'ok')::boolean then p ->> 'url' end, error = left(p ->> 'error', 300) where id = (p ->> 'id')::uuid and status = 'queued' $$;
-- The next free posting slot (Toronto time) from the setting, at least 10 minutes away, one video per slot.
create function app.video_next_slot() returns timestamptz language sql stable security definer set search_path = app as $$
  select min(t) from (
    select ((app.today_toronto() + d) + s::time) at time zone 'America/Toronto' t
    from generate_series(0, 14) d, unnest(string_to_array(replace(app.setting_text('video_slots', '11:30,19:00'), ' ', ''), ',')) s where s ~ '^[0-2][0-9]:[0-5][0-9]$') x
  where t > now() + interval '10 minutes' and not exists (select 1 from app.social_video v join app.social_post sp on sp.id = v.post_id where sp.publish_at = x.t and sp.status in ('scheduled', 'posted')) $$;
create function app.video_schedule(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v app.social_video; v_at timestamptz; v_post uuid; m app.device_model;
begin
  select * into v from app.social_video where id = (p ->> 'id')::uuid and status = 'ready';
  if v.id is null or v.video_url is null then raise exception 'Only a rendered video can be scheduled.' using errcode = 'P0001'; end if;
  v_at := coalesce(app.video_next_slot(), now() + interval '1 hour');
  select * into m from app.device_model where id = v.model_id;
  insert into app.social_post (body, link, video_url, channels, publish_at, created_by)
  values (v.caption, case when m.slug is not null then 'https://buybackprogram.ca/worth/' || m.slug end, v.video_url, array['facebook'], v_at, app.staff_now()) returning id into v_post;
  update app.social_video set status = 'scheduled', post_id = v_post where id = v.id;
  return jsonb_build_object('ok', true, 'publish_at', v_at);
end $$;
create function app.video_cancel(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v app.social_video;
begin
  update app.social_video set status = 'cancelled' where id = (p ->> 'id')::uuid and status in ('queued', 'ready', 'scheduled', 'failed') returning * into v;
  if v.id is null then raise exception 'That video cannot be cancelled now.' using errcode = 'P0001'; end if;
  update app.social_post set status = 'cancelled' where id = v.post_id and status = 'scheduled';
  return jsonb_build_object('ok', true);
end $$;
-- A posted social post marks its video posted.
create function app.social_video_posted() returns trigger language plpgsql security definer set search_path = app as $$
begin
  if new.status = 'posted' and old.status is distinct from 'posted' then update app.social_video set status = 'posted' where post_id = new.id; end if;
  return new;
end $$;
create trigger social_post_video after update of status on app.social_post for each row execute function app.social_video_posted();
create or replace function app.social_due() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'body', body, 'link', link, 'image_url', image_url, 'video_url', video_url, 'channels', to_jsonb(channels))), '[]') from (
    select * from app.social_post where status = 'scheduled' and publish_at <= now() and app.setting_bool('social_on', true)
      and (select count(*) from app.social_post where status = 'posted' and posted_at >= date_trunc('day', now() at time zone 'America/Toronto') at time zone 'America/Toronto') < app.setting_num('social_posts_per_day', 3)
    order by publish_at limit 1) x $$;

-- ------------------------------------------------------------------ events
create table app.marketing_event (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{2,60}$'),
  title       text not null check (length(title) between 5 and 90),
  summary     text not null check (length(summary) between 20 and 300),
  body        text not null default '' check (length(body) <= 4000),
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  place_name  text not null check (length(place_name) between 2 and 120),
  address     text not null check (length(address) between 5 and 200),
  town        text not null check (length(town) between 2 and 60),
  status      text not null default 'draft' check (status in ('draft', 'published', 'cancelled')),
  created_by  uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index marketing_event_public on app.marketing_event (starts_at) where status = 'published';
create index marketing_event_by on app.marketing_event (created_by);
alter table app.marketing_event enable row level security;
revoke all on app.marketing_event from public, anon, authenticated;
create function app.event_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_start timestamptz; v_end timestamptz; v_slug text := lower(trim(coalesce(p ->> 'slug', '')));
begin
  begin v_start := ((p ->> 'starts_at') || ':00')::timestamp at time zone 'America/Toronto'; v_end := ((p ->> 'ends_at') || ':00')::timestamp at time zone 'America/Toronto';
  exception when others then v_start := null; end;
  if v_start is null or v_end is null or v_end <= v_start then raise exception 'Give when it starts and when it ends.' using errcode = 'P0001'; end if;
  if v_slug !~ '^[a-z0-9][a-z0-9-]{2,60}$' then raise exception 'Give the page address in lower case words joined by dashes.' using errcode = 'P0001'; end if;
  if concat(p ->> 'title', p ->> 'summary', p ->> 'body') ~ ('[' || chr(8212) || chr(8211) || ']') then raise exception 'Use a comma or a full stop instead of a long dash.' using errcode = 'P0001'; end if;
  insert into app.marketing_event (slug, title, summary, body, starts_at, ends_at, place_name, address, town, created_by)
  values (v_slug, trim(p ->> 'title'), trim(p ->> 'summary'), coalesce(trim(p ->> 'body'), ''), v_start, v_end, trim(p ->> 'place_name'), trim(p ->> 'address'), trim(p ->> 'town'), app.staff_now())
  on conflict (slug) do update set title = excluded.title, summary = excluded.summary, body = excluded.body, starts_at = excluded.starts_at, ends_at = excluded.ends_at,
    place_name = excluded.place_name, address = excluded.address, town = excluded.town, updated_at = now();
  return jsonb_build_object('ok', true);
exception when check_violation or not_null_violation then raise exception 'Fill in the title, a short summary, the place, the address and the town.' using errcode = 'P0001';
end $$;
create function app.event_status(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  if (p ->> 'status') not in ('draft', 'published', 'cancelled') then raise exception 'Choose draft, published or cancelled.' using errcode = 'P0001'; end if;
  update app.marketing_event set status = p ->> 'status', updated_at = now() where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That event was not found.' using errcode = 'P0001'; end if;
  insert into app.indexnow_queue (path) select '/events/' || slug from app.marketing_event where id = (p ->> 'id')::uuid on conflict do nothing;
  return jsonb_build_object('ok', true);
end $$;
-- Public: published events that have not ended (and the one asked for, even when it has ended, to show it is over).
create function app.events_public() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'title', title, 'summary', summary, 'starts_at', starts_at, 'ends_at', ends_at, 'place_name', place_name, 'town', town, 'updated_at', updated_at) order by starts_at), '[]')
  from app.marketing_event where status = 'published' and ends_at > now() and app.setting_bool('events_on', true) $$;
create function app.event_public(p_slug text) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('slug', slug, 'title', title, 'summary', summary, 'body', body, 'starts_at', starts_at, 'ends_at', ends_at, 'place_name', place_name, 'address', address, 'town', town, 'over', ends_at <= now())
  from app.marketing_event where slug = p_slug and status = 'published' and app.setting_bool('events_on', true) $$;

-- ------------------------------------------------------------------ advertising
create table app.ad_campaign (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique default ('ad-' || substr(md5(gen_random_uuid()::text), 1, 8)),
  channel     text not null check (channel in ('google', 'meta')),
  kind        text not null check (kind in ('model', 'brand', 'business', 'price_rise')),
  model_id    uuid references app.device_model (id) on delete set null,
  headline    text not null check (length(headline) between 5 and 90),
  body        text not null check (length(body) between 10 and 300),
  daily_cents integer not null check (daily_cents between 100 and 100000),
  status      text not null default 'draft' check (status in ('draft', 'active', 'paused', 'ended')),
  paused_reason text,
  external_id text,
  created_by  uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index ad_campaign_rise_once on app.ad_campaign (model_id) where kind = 'price_rise' and status in ('draft', 'active');
create index ad_campaign_model on app.ad_campaign (model_id);
create index ad_campaign_by on app.ad_campaign (created_by);
create table app.ad_day (
  campaign_id uuid not null references app.ad_campaign (id) on delete cascade,
  day         date not null,
  spend_cents integer not null default 0 check (spend_cents >= 0),
  clicks      integer not null default 0,
  primary key (campaign_id, day)
);
alter table app.ad_campaign enable row level security; alter table app.ad_day enable row level security;
revoke all on app.ad_campaign, app.ad_day from public, anon, authenticated;
-- Leads from a campaign: its code in the lead's campaign tag (utm_campaign on the ad's link).
create function app.ad_leads(p_code text, p_from date) returns integer language sql stable security definer set search_path = app as $$
  select count(*)::integer from app.lead where utm ->> 'campaign' = p_code and created_at >= p_from::timestamp at time zone 'America/Toronto' $$;
create function app.ad_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_model uuid := (select id from app.device_model where slug = nullif(p ->> 'model', ''));
begin
  if (p ->> 'channel') not in ('google', 'meta') or (p ->> 'kind') not in ('model', 'brand', 'business') then raise exception 'Choose the channel and the kind of campaign.' using errcode = 'P0001'; end if;
  if (p ->> 'kind') = 'model' and v_model is null then raise exception 'Choose the model the campaign is for.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'daily_cents', '') !~ '^[0-9]+$' then raise exception 'Give the daily budget in dollars.' using errcode = 'P0001'; end if;
  if concat(p ->> 'headline', p ->> 'body') ~ ('[' || chr(8212) || chr(8211) || ']') then raise exception 'Use a comma or a full stop instead of a long dash.' using errcode = 'P0001'; end if;
  insert into app.ad_campaign (channel, kind, model_id, headline, body, daily_cents, created_by) values (p ->> 'channel', p ->> 'kind', v_model, trim(p ->> 'headline'), trim(p ->> 'body'), (p ->> 'daily_cents')::integer, app.staff_now());
  return jsonb_build_object('ok', true);
exception when check_violation then raise exception 'Write a headline (5 to 90 letters), the text (10 to 300) and a budget of $1 to $1,000 a day.' using errcode = 'P0001';
end $$;
create function app.ad_status(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  if (p ->> 'status') not in ('active', 'paused', 'ended') then raise exception 'Choose active, paused or ended.' using errcode = 'P0001'; end if;
  update app.ad_campaign set status = p ->> 'status', paused_reason = case when p ->> 'status' = 'paused' then 'Paused by ' || coalesce((select name from app.staff where id = app.staff_now()), 'Admin') end, updated_at = now()
  where id = (p ->> 'id')::uuid and status <> 'ended';
  if not found then raise exception 'That campaign has ended or was not found.' using errcode = 'P0001'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'ad_status', p ->> 'id', p);
  return jsonb_build_object('ok', true);
end $$;
-- The server pushes campaigns to the ad accounts (adapter) and brings back the day's spend: p: [{ id, day, spend_cents, clicks, external_id }]
create function app.ads_sync_rows() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'code', c.code, 'channel', c.channel, 'headline', c.headline, 'body', c.body, 'daily_cents', c.daily_cents, 'status', c.status, 'external_id', c.external_id,
    'link', 'https://buybackprogram.ca' || coalesce('/worth/' || m.slug, case c.kind when 'business' then '/business' else '/' end) || '?utm_source=' || c.channel || '&utm_medium=cpc&utm_campaign=' || c.code)), '[]')
  from app.ad_campaign c left join app.device_model m on m.id = c.model_id where c.status in ('active', 'paused') and app.setting_bool('ads_on', true) $$;
create function app.ads_synced(p jsonb) returns void language sql security definer set search_path = app as $$
  with r as (select * from jsonb_to_recordset(coalesce(p, '[]')) as x(id uuid, day date, spend_cents integer, clicks integer, external_id text))
  , u as (update app.ad_campaign c set external_id = coalesce(r.external_id, c.external_id) from r where c.id = r.id and r.external_id is not null)
  insert into app.ad_day (campaign_id, day, spend_cents, clicks) select r.id, r.day, greatest(r.spend_cents, 0), greatest(r.clicks, 0) from r where r.day is not null and exists (select 1 from app.ad_campaign where id = r.id)
  on conflict (campaign_id, day) do update set spend_cents = excluded.spend_cents, clicks = excluded.clicks $$;
-- Daily rules: pause what costs too much per lead, stop at the daily cap, draft a campaign when a model's top price rises.
create function app.ads_tick() returns jsonb
language plpgsql security definer set search_path = app as $$
declare c record; v_paused integer := 0; v_drafted integer := 0; v_max integer := app.setting_num('ads_max_cents_per_lead', 2500)::integer; v_spend bigint; m record;
begin
  if not app.setting_bool('ads_on', true) then return jsonb_build_object('on', false); end if;
  for c in select a.*, coalesce((select sum(spend_cents) from app.ad_day where campaign_id = a.id and day > app.today_toronto() - 7), 0) spend7 from app.ad_campaign a where a.status = 'active' loop
    if c.spend7 >= v_max and c.spend7 > v_max * greatest(app.ad_leads(c.code, app.today_toronto() - 6), 0) then
      update app.ad_campaign set status = 'paused', paused_reason = 'Cost per lead over 7 days above ' || app.money(v_max), updated_at = now() where id = c.id;
      v_paused := v_paused + 1;
    end if;
  end loop;
  select coalesce(sum(spend_cents), 0) into v_spend from app.ad_day where day = app.today_toronto();
  if v_spend >= app.setting_num('ads_daily_cap_cents', 3000) then
    update app.ad_campaign set status = 'paused', paused_reason = 'Daily cap for all campaigns reached', updated_at = now() where status = 'active';
  end if;
  for m in select dm.id, dm.name, dm.slug, max(p.price_cents) now_top,
      (select max(h.price_cents) from app.device_price h where h.model_id = dm.id and h.set_on <= app.today_toronto() - 7) week_top
    from app.device_model dm join app.device_price p on p.model_id = dm.id and p.active where dm.active group by dm.id loop
    if m.week_top is not null and m.now_top >= m.week_top * (1 + app.setting_num('ads_price_rise_pct', 10) / 100.0) then
      insert into app.ad_campaign (channel, kind, model_id, headline, body, daily_cents) values ('google', 'price_rise', m.id, left('We now pay up to ' || app.money(m.now_top) || ' for a ' || m.name, 90),
        left('Our offer for a used ' || m.name || ' went up. Get your quote in seconds and ship it free.', 300), 1000) on conflict do nothing;
      if found then v_drafted := v_drafted + 1; end if;
    end if;
  end loop;
  if v_paused + v_drafted > 0 then
    insert into app.todo (title, due, priority, source, kind, role, url) values ('Check advertising: ' || v_paused || ' paused, ' || v_drafted || ' drafted', app.today_toronto(), 2, 'ads:' || app.today_toronto(), 'task', 'admin', '/admin/marketing') on conflict do nothing;
  end if;
  return jsonb_build_object('paused', v_paused, 'drafted', v_drafted);
end $$;

-- ------------------------------------------------------------------ directories and listing channels
create table app.directory (
  slug        text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{1,40}$'),
  name        text not null,
  url         text not null check (url ~ '^https://'),
  kind        text not null check (kind in ('map', 'directory', 'review', 'social')),
  status      text not null default 'to_do' check (status in ('to_do', 'submitted', 'live', 'not_used')),
  listing_url text check (listing_url is null or listing_url ~ '^https://'),
  note        text check (note is null or length(note) <= 300),
  updated_at  timestamptz not null default now()
);
insert into app.directory (slug, name, url, kind) values
  ('google-business', 'Google Business Profile', 'https://business.google.com', 'map'), ('bing-places', 'Bing Places', 'https://www.bingplaces.com', 'map'),
  ('apple-business', 'Apple Business Connect', 'https://businessconnect.apple.com', 'map'), ('yelp', 'Yelp', 'https://biz.yelp.ca', 'review'),
  ('yellow-pages', 'Yellow Pages Canada', 'https://www.yellowpages.ca', 'directory'), ('411', '411.ca', 'https://www.411.ca', 'directory'),
  ('bbb', 'Better Business Bureau', 'https://www.bbb.org', 'review'), ('facebook', 'Facebook page', 'https://www.facebook.com', 'social'),
  ('foursquare', 'Foursquare', 'https://foursquare.com', 'map'), ('hotfrog', 'Hotfrog Canada', 'https://www.hotfrog.ca', 'directory'),
  ('cylex', 'Cylex Canada', 'https://www.cylex-canada.ca', 'directory'), ('trustpilot', 'Trustpilot', 'https://business.trustpilot.com', 'review');
create table app.listing_channel (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(name) between 2 and 80),
  token       text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  format      text not null default 'json' check (format in ('json', 'csv')),
  active      boolean not null default true,
  pulls       integer not null default 0,
  last_pull_at timestamptz,
  created_at  timestamptz not null default now()
);
alter table app.directory enable row level security; alter table app.listing_channel enable row level security;
revoke all on app.directory, app.listing_channel from public, anon, authenticated;
create function app.directory_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  if (p ->> 'status') not in ('to_do', 'submitted', 'live', 'not_used') then raise exception 'Choose the status.' using errcode = 'P0001'; end if;
  if nullif(p ->> 'listing_url', '') is not null and (p ->> 'listing_url') !~ '^https://' then raise exception 'The listing link starts with https://' using errcode = 'P0001'; end if;
  update app.directory set status = p ->> 'status', listing_url = nullif(trim(p ->> 'listing_url'), ''), note = nullif(left(trim(p ->> 'note'), 300), ''), updated_at = now() where slug = p ->> 'slug';
  if not found then raise exception 'That directory was not found.' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true);
end $$;
create function app.channel_add(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  if length(trim(coalesce(p ->> 'name', ''))) < 2 then raise exception 'Name the channel.' using errcode = 'P0001'; end if;
  insert into app.listing_channel (name, format) values (trim(p ->> 'name'), case when p ->> 'format' = 'csv' then 'csv' else 'json' end);
  return jsonb_build_object('ok', true);
end $$;
create function app.channel_off(p jsonb) returns jsonb language sql security definer set search_path = app as $$
  update app.listing_channel set active = false where id = (p ->> 'id')::uuid; select jsonb_build_object('ok', true) $$;
-- Public by token: every model we buy with its current price range, for a directory or a partner site.
create function app.channel_feed(p_token text) returns jsonb
language plpgsql security definer set search_path = app as $$
declare ch app.listing_channel;
begin
  update app.listing_channel set pulls = pulls + 1, last_pull_at = now() where token = p_token and active returning * into ch;
  if ch.id is null then return null; end if;
  return jsonb_build_object('format', ch.format, 'rows', coalesce((select jsonb_agg(to_jsonb(x) order by x.model) from (
    select m.name model, m.type_id type, 'https://buybackprogram.ca/worth/' || m.slug url, round(min(p.price_cents) / 100.0, 2) low_cad, round(max(p.price_cents) / 100.0, 2) high_cad, max(p.set_on) set_on
    from app.device_model m join app.device_price p on p.model_id = m.id and p.active where m.active group by m.id) x), '[]'));
end $$;

-- ------------------------------------------------------------------ the Admin read for the marketing page
create function app.marketing_view(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'events', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'slug', slug, 'title', title, 'starts_at', starts_at, 'ends_at', ends_at, 'town', town, 'status', status) order by starts_at desc), '[]') from (select * from app.marketing_event order by starts_at desc limit 30) e),
    'videos', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'title', v.title, 'seconds', v.seconds, 'caption', v.caption, 'cover_text', v.cover_text, 'status', v.status, 'error', v.error, 'script', v.script, 'publish_at', sp.publish_at) order by v.created_at desc), '[]')
      from (select * from app.social_video order by created_at desc limit 30) v left join app.social_post sp on sp.id = v.post_id),
    'next_slot', app.video_next_slot(),
    'scenes', (select jsonb_agg(jsonb_build_object('slug', slug, 'label', label) order by label) from app.marketing_scene where active),
    'models', (select jsonb_agg(jsonb_build_object('slug', slug, 'name', name) order by name) from app.device_model where active),
    'photos', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'label', label, 'source', source, 'status', status, 'error', error) order by created_at desc), '[]') from (select * from app.marketing_photo order by created_at desc limit 60) x),
    'imports', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'folder_id', folder_id, 'status', status, 'found', found, 'added', added, 'error', error, 'created_at', created_at) order by created_at desc), '[]') from (select * from app.drive_import order by created_at desc limit 10) x),
    'ads', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'code', c.code, 'channel', c.channel, 'kind', c.kind, 'headline', c.headline, 'daily_cents', c.daily_cents, 'status', c.status, 'paused_reason', c.paused_reason,
        'spend7', coalesce((select sum(spend_cents) from app.ad_day where campaign_id = c.id and day > app.today_toronto() - 7), 0), 'leads7', app.ad_leads(c.code, app.today_toronto() - 6)) order by c.created_at desc), '[]') from app.ad_campaign c where c.status <> 'ended'),
    'ads_rules', jsonb_build_object('cap', app.setting_num('ads_daily_cap_cents', 3000), 'max_per_lead', app.setting_num('ads_max_cents_per_lead', 2500), 'rise_pct', app.setting_num('ads_price_rise_pct', 10)),
    'directories', (select jsonb_agg(to_jsonb(d) order by d.status = 'live', d.name) from app.directory d),
    'channels', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'token', token, 'format', format, 'active', active, 'pulls', pulls, 'last_pull_at', last_pull_at) order by created_at desc), '[]') from app.listing_channel),
    'answers', jsonb_build_object('name', 'BuyBack Program', 'website', 'https://buybackprogram.ca', 'phone', app.setting_text('site_phone', '647-575-3377'), 'email', app.setting_text('site_email', 'info@buybackprogram.ca'),
      'category', 'Electronics buyer; cell phone store; computer store', 'area', app.setting_text('site_area', 'Toronto and the GTA'),
      'description', 'BuyBack Program buys used phones, tablets and laptops across Canada. Instant quotes from a price table, a free prepaid label, a careful inspection and a data wipe, and fast payment.')) $$;

insert into app.door_route (route, fn, roles, refusal) values
  ('staff_do:site_call_take', 'app.site_call_take', array['sales'], 'This is for Sales and administrators.'),
  ('staff_do:photo_edit_request', 'app.photo_edit_request', array['intake'], 'This is for Intake and administrators.'),
  ('staff_do:photo_edit_decide', 'app.photo_edit_decide', array['intake'], 'This is for Intake and administrators.'),
  ('staff_read:photo_edits_list', 'app.photo_edits_list', array['intake'], 'This is for Intake and administrators.'),
  ('admin_read:marketing_view', 'app.marketing_view', null, null),
  ('admin_do:marketing_photo_queue', 'app.marketing_photo_queue', null, null),
  ('admin_do:marketing_photo_decide', 'app.marketing_photo_decide', null, null),
  ('admin_do:drive_import_start', 'app.drive_import_start', null, null),
  ('admin_do:video_draft', 'app.video_draft', null, null),
  ('admin_do:video_schedule', 'app.video_schedule', null, null),
  ('admin_do:video_cancel', 'app.video_cancel', null, null),
  ('admin_do:event_save', 'app.event_save', null, null),
  ('admin_do:event_status', 'app.event_status', null, null),
  ('admin_do:ad_save', 'app.ad_save', null, null),
  ('admin_do:ad_status', 'app.ad_status', null, null),
  ('admin_do:directory_set', 'app.directory_set', null, null),
  ('admin_do:channel_add', 'app.channel_add', null, null),
  ('admin_do:channel_off', 'app.channel_off', null, null);

revoke all on function app.site_call_start(jsonb), app.site_call_take(jsonb), app.site_calls_tick(), app.photo_edit_request(jsonb), app.photo_edit_take(integer), app.photo_edit_result(jsonb), app.photo_edit_decide(jsonb),
  app.photo_edits_list(jsonb), app.photo_edit_files(uuid), app.marketing_photo_queue(jsonb), app.marketing_photo_take(integer), app.marketing_photo_result(jsonb), app.marketing_photo_decide(jsonb), app.marketing_photo_public(uuid), app.marketing_photo_check(uuid),
  app.drive_import_start(jsonb), app.drive_import_take(), app.drive_import_result(jsonb), app.video_draft(jsonb), app.video_take(), app.video_result(jsonb), app.video_next_slot(), app.video_schedule(jsonb), app.video_cancel(jsonb),
  app.social_video_posted(), app.social_due(), app.event_save(jsonb), app.event_status(jsonb), app.events_public(), app.event_public(text), app.ad_leads(text, date), app.ad_save(jsonb), app.ad_status(jsonb), app.ads_sync_rows(), app.ads_synced(jsonb),
  app.ads_tick(), app.directory_set(jsonb), app.channel_add(jsonb), app.channel_off(jsonb), app.channel_feed(text), app.marketing_view(jsonb) from public, anon, authenticated;
grant execute on function app.site_call_start(jsonb), app.site_calls_tick(), app.photo_edit_take(integer), app.photo_edit_result(jsonb), app.photo_edit_files(uuid), app.marketing_photo_take(integer), app.marketing_photo_result(jsonb),
  app.marketing_photo_public(uuid), app.marketing_photo_check(uuid), app.drive_import_take(), app.drive_import_result(jsonb), app.video_take(), app.video_result(jsonb), app.social_due(), app.events_public(), app.event_public(text), app.ads_sync_rows(), app.ads_synced(jsonb),
  app.ads_tick(), app.channel_feed(text) to service_role;
update app.schema_marker set version = 49, applied_at = now();
