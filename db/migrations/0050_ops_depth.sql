-- Release 4, part 5: the open operations and depth rows.
--   * Reading photos: an ID photo gives the name, birth date and expiry to check against the account; a device photo
--     (the settings screen or the back) gives the IMEI or serial and the model. Readings help a person decide, they
--     never approve anything, and they are cleared when the photo is purged.
--   * Guide rewrites: a section is queued (by Admin, or by the weekly upkeep for the oldest long sections), the model
--     writes a plainer version inside its daily allowance, and nothing changes until an Admin approves it.
--   * Guide screenshot upkeep: every portal page a guide section names has a screenshot record; a release marks them
--     due, the upkeep script takes them, and a failure retries on a ladder (1 hour, 6 hours, a day) before a To do.
--   * Partner CRM sync: each lead goes to the CRM once it is set up, and again when it changes, newest first.
--   * Languages: French pages (home and model value pages) with hreflang; a French opening for a model is drafted by
--     the model and published only when an Admin approves it.
--   * The finance model: assumptions an Admin sets, a 24-month forecast, and the actuals of each month filled by a
--     monthly job, side by side, as sheets to download.
-- From CarmaCars 0042/0290/0602 (vision), guide-rewrite job, 0048/0049/0059 (guide upkeep), 0147 (CRM sync),
-- 2004/2302 (languages), 0420/0421 (finance model and actuals), adapted to BuyBack nouns.

insert into app.setting (key, value, label, grp, is_public) values
  ('vision_on', 'true', 'Read ID and device photos to help the check (once the vision key is set on the server)', 'media', false),
  ('guide_rewrite_on', 'true', 'Let the assistant draft plainer guide sections for Admin to approve', 'guides', false),
  ('guide_rewrite_per_week', '2', 'Guide sections queued for a rewrite each week by the upkeep', 'guides', false),
  ('guide_shots_on', 'true', 'Keep guide screenshots current (the upkeep script takes them after each release)', 'guides', false),
  ('crm_sync_on', 'true', 'Send leads to the partner CRM (once its key is set on the server)', 'growth', false),
  ('lang_fr_on', 'true', 'Show the French pages (home and model values) and link them from the English pages', 'search', true),
  ('finance_actuals_day', '2', 'Day of the month the finance model takes last month''s actuals', 'money', false);

-- ------------------------------------------------------------------ reading photos
create table app.vision_read (
  doc_id     uuid primary key references app.document (id) on delete cascade,
  kind       text not null check (kind in ('id', 'device')),
  status     text not null default 'queued' check (status in ('queued', 'done', 'failed', 'cleared')),
  fields     jsonb not null default '{}',
  attempts   integer not null default 0,
  error      text,
  created_at timestamptz not null default now(),
  read_at    timestamptz
);
create index vision_read_queue on app.vision_read (created_at) where status = 'queued';
alter table app.vision_read enable row level security;
revoke all on app.vision_read from public, anon, authenticated;
create function app.vision_on_document() returns trigger language plpgsql security definer set search_path = app as $$
begin
  if tg_op = 'INSERT' and new.kind in ('id_front', 'device_photo', 'intake_photo') and app.setting_bool('vision_on', true) then
    insert into app.vision_read (doc_id, kind) values (new.id, case when new.kind = 'id_front' then 'id' else 'device' end) on conflict do nothing;
  elsif tg_op = 'UPDATE' and new.purged_at is not null and old.purged_at is null then
    update app.vision_read set fields = '{}', status = 'cleared' where doc_id = new.id;
  end if;
  return new;
end $$;
create trigger document_vision after insert or update of purged_at on app.document for each row execute function app.vision_on_document();
create function app.vision_take(p_limit integer) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('doc_id', v.doc_id, 'kind', v.kind, 'key', d.storage_key, 'content_type', d.content_type)), '[]') from (
    select * from app.vision_read where status = 'queued' and attempts < 3 and app.setting_bool('vision_on', true) order by created_at limit least(p_limit, 10)) v
  join app.document d on d.id = v.doc_id and d.purged_at is null $$;
-- Only the known fields are kept, each cut to size: id (name, birth_date, expiry, doc_type), device (imei, serial, model).
create function app.vision_result(p jsonb) returns void language sql security definer set search_path = app as $$
  update app.vision_read set attempts = attempts + 1, read_at = now(), error = left(p ->> 'error', 300),
    status = case when (p ->> 'ok')::boolean then 'done' when attempts >= 2 then 'failed' else 'queued' end,
    fields = case when (p ->> 'ok')::boolean then (select coalesce(jsonb_object_agg(k, left(v, 80)), '{}') from jsonb_each_text(coalesce(p -> 'fields', '{}')) f(k, v)
      where k = any (case kind when 'id' then array['name', 'birth_date', 'expiry', 'doc_type'] else array['imei', 'serial', 'model'] end) and v <> '') else fields end
  where doc_id = (p ->> 'doc_id')::uuid and status = 'queued' $$;
-- What was read on a sale's photos, for Finance (ID) and Intake (device), with a match note for the ID name and the IMEI.
create function app.vision_for_sale(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('doc_id', v.doc_id, 'kind', v.kind, 'status', v.status, 'fields', v.fields,
    'name_matches', case when v.kind = 'id' and v.fields ? 'name' then app.norm(v.fields ->> 'name') = app.norm(se.name) end,
    'imei_matches', case when v.kind = 'device' and v.fields ? 'imei' then exists (select 1 from app.sale_device sd where sd.sale_id = s.id and sd.imei = v.fields ->> 'imei') end) order by d.created_at), '[]')
  from app.sale s join app.document d on d.sale_id = s.id join app.vision_read v on v.doc_id = d.id left join app.seller se on se.id = s.seller_id
  where s.id = (p ->> 'sale_id')::uuid and (v.kind = 'device' or app.staff_role_now() in ('admin', 'finance')) $$;

-- ------------------------------------------------------------------ guide rewrites
create table app.guide_rewrite (
  id          uuid primary key default gen_random_uuid(),
  section_id  uuid not null references app.guide_section (id) on delete cascade,
  note        text check (note is null or length(note) <= 300),
  draft_md    text check (draft_md is null or length(draft_md) <= 200000),
  source      text check (source in ('ai', 'none')),
  status      text not null default 'queued' check (status in ('queued', 'written', 'approved', 'rejected')),
  created_by  uuid references app.staff (id) on delete set null,
  decided_by  uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now(),
  decided_at  timestamptz
);
create unique index guide_rewrite_open on app.guide_rewrite (section_id) where status in ('queued', 'written');
create index guide_rewrite_by on app.guide_rewrite (created_by);
create index guide_rewrite_decided on app.guide_rewrite (decided_by);
alter table app.guide_rewrite enable row level security;
revoke all on app.guide_rewrite from public, anon, authenticated;
create function app.guide_rewrite_queue(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  if not app.setting_bool('guide_rewrite_on', true) then raise exception 'Guide rewrites are switched off in Settings.' using errcode = 'P0001'; end if;
  insert into app.guide_rewrite (section_id, note, created_by) select id, nullif(left(trim(p ->> 'note'), 300), ''), app.staff_now() from app.guide_section where id = (p ->> 'section_id')::uuid on conflict do nothing;
  if not found then raise exception 'That section already has a rewrite waiting, or was not found.' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true);
end $$;
create function app.guide_rewrite_take(p_limit integer) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'title', g.title, 'body_md', g.body_md, 'note', r.note)), '[]') from (
    select * from app.guide_rewrite where status = 'queued' and app.setting_bool('guide_rewrite_on', true) order by created_at limit least(p_limit, 5)) r join app.guide_section g on g.id = r.section_id $$;
create function app.guide_rewrite_written(p jsonb) returns void language sql security definer set search_path = app as $$
  update app.guide_rewrite set draft_md = p ->> 'draft_md', source = p ->> 'source', status = 'written' where id = (p ->> 'id')::uuid and status = 'queued' $$;
-- Approving puts the new text live (the server renders it with the guide renderer first); the next release brings it
-- into docs/guides so the repo stays the source.
create function app.guide_rewrite_decide(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare r app.guide_rewrite;
begin
  select * into r from app.guide_rewrite where id = (p ->> 'id')::uuid and status = 'written';
  if r.id is null then raise exception 'Only a written draft can be approved or rejected.' using errcode = 'P0001'; end if;
  if (p ->> 'approve')::boolean then
    if r.source <> 'ai' or coalesce(p ->> 'html', '') = '' then raise exception 'This draft has no new text to approve. Reject it.' using errcode = 'P0001'; end if;
    update app.guide_section set body_md = r.draft_md, html = p ->> 'html' where id = r.section_id;
  end if;
  update app.guide_rewrite set status = case when (p ->> 'approve')::boolean then 'approved' else 'rejected' end, decided_by = app.staff_now(), decided_at = now() where id = r.id;
  insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'guide_rewrite_decide', r.section_id::text, jsonb_build_object('approve', (p ->> 'approve')::boolean));
  return jsonb_build_object('ok', true);
end $$;
create function app.guide_rewrite_get(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('id', r.id, 'draft_md', r.draft_md, 'source', r.source, 'status', r.status) from app.guide_rewrite r where r.id = (p ->> 'id')::uuid $$;

-- ------------------------------------------------------------------ guide screenshot upkeep
create table app.guide_shot (
  portal       text not null,
  section_slug text not null,
  page_path    text not null check (page_path ~ '^/(staff|admin|account)(/[a-z0-9_-]*)*$'),
  status       text not null default 'due' check (status in ('current', 'due', 'failed', 'given_up')),
  attempts     integer not null default 0,
  next_try_at  timestamptz not null default now(),
  last_error   text,
  shot_at      timestamptz,
  release      integer,
  primary key (portal, section_slug, page_path),
  foreign key (portal, section_slug) references app.guide_section (portal, slug) on delete cascade
);
create index guide_shot_due on app.guide_shot (next_try_at) where status in ('due', 'failed');
alter table app.guide_shot enable row level security;
revoke all on app.guide_shot from public, anon, authenticated;
-- The page each section shows (the screenshot to keep current); a section may also name a portal path in its text.
create table app.guide_page (
  portal       text not null,
  section_slug text not null,
  page_path    text not null check (page_path ~ '^/(staff|admin|account)(/[a-z0-9_-]*)*$'),
  primary key (portal, section_slug, page_path)
);
alter table app.guide_page enable row level security;
revoke all on app.guide_page from public, anon, authenticated;
insert into app.guide_page values
  ('admin', 'getting-started', '/admin'), ('admin', 'settings', '/admin/settings'), ('admin', 'approve', '/staff/payouts'), ('admin', 'search', '/admin/seo'), ('admin', 'health', '/admin/health'),
  ('admin', 'academy', '/admin/academy'), ('admin', 'growth', '/admin/growth'), ('admin', 'usage', '/admin/usage'), ('admin', 'api', '/admin/api'), ('admin', 'social', '/admin/growth'),
  ('admin', 'openings', '/admin/seo'), ('admin', 'kpis', '/admin/kpis'), ('admin', 'marketing', '/admin/marketing'), ('admin', 'guide-upkeep', '/admin/guides'), ('admin', 'finance-model', '/admin/model'),
  ('staff', 'getting-started', '/staff'), ('staff', 'new-lead', '/staff/leads'), ('staff', 'offer', '/staff/sales'), ('staff', 'prices', '/staff/prices'), ('staff', 'intake', '/staff/intake'),
  ('staff', 'identity', '/staff/identity'), ('staff', 'payouts', '/staff/payouts'), ('staff', 'risk', '/staff/risk'), ('staff', 'bulk', '/staff/business'), ('staff', 'chats', '/staff/chats'),
  ('staff', 'reviews', '/staff/reviews'), ('staff', 'todos', '/staff/todos'), ('staff', 'connect', '/staff/connect'), ('staff', 'live-map', '/staff/live-map'), ('staff', 'scorecard', '/staff/scorecard'),
  ('staff', 'commissions', '/staff/commissions'), ('staff', 'money', '/staff/money'), ('staff', 'call-now', '/staff/leads'), ('staff', 'touch-ups', '/staff/intake'),
  ('seller', 'getting-started', '/account'), ('seller', 'rewards', '/account/rewards');

-- The pages each section names, each marked due when the release is newer than the shot.
create function app.guide_shots_sync() returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_rel integer := (select version from app.schema_marker); n integer;
begin
  insert into app.guide_shot (portal, section_slug, page_path, release)
  select gp.portal, gp.section_slug, gp.page_path, v_rel from app.guide_page gp join app.guide_section g on g.portal = gp.portal and g.slug = gp.section_slug
  union select g.portal, g.slug, m[1], v_rel from app.guide_section g, regexp_matches(g.body_md, '(/(?:staff|admin|account)(?:/[a-z0-9_-]+)*)', 'g') m on conflict do nothing;
  delete from app.guide_shot s where not exists (select 1 from app.guide_page gp where (gp.portal, gp.section_slug, gp.page_path) = (s.portal, s.section_slug, s.page_path))
    and not exists (select 1 from app.guide_section g where g.portal = s.portal and g.slug = s.section_slug and position(s.page_path in g.body_md) > 0);
  update app.guide_shot set status = 'due', attempts = 0, next_try_at = now(), release = v_rel where status = 'current' and coalesce(release, 0) < v_rel;
  get diagnostics n = row_count;
  return jsonb_build_object('due', (select count(*) from app.guide_shot where status in ('due', 'failed')), 'marked', n);
end $$;
create function app.guide_shots_take(p_limit integer) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('portal', portal, 'section', section_slug, 'path', page_path)), '[]') from (
    select * from app.guide_shot where status in ('due', 'failed') and next_try_at <= now() and app.setting_bool('guide_shots_on', true) order by next_try_at limit least(p_limit, 50)) x $$;
-- The retry ladder: 1 hour, then 6 hours, then a day; after the fourth failure the shot is given up and Admin gets a To do.
create function app.guide_shot_result(p jsonb) returns void
language plpgsql security definer set search_path = app as $$
declare s app.guide_shot;
begin
  if (p ->> 'ok')::boolean then
    update app.guide_shot set status = 'current', attempts = 0, last_error = null, shot_at = now(), release = (select version from app.schema_marker)
    where portal = p ->> 'portal' and section_slug = p ->> 'section' and page_path = p ->> 'path';
    return;
  end if;
  update app.guide_shot set attempts = attempts + 1, last_error = left(p ->> 'error', 300),
    status = case when attempts + 1 >= 4 then 'given_up' else 'failed' end,
    next_try_at = now() + case attempts + 1 when 1 then interval '1 hour' when 2 then interval '6 hours' else interval '1 day' end
  where portal = p ->> 'portal' and section_slug = p ->> 'section' and page_path = p ->> 'path' returning * into s;
  if s.status = 'given_up' then
    insert into app.todo (title, due, priority, source, kind, role, url) values ('A guide screenshot keeps failing: ' || s.page_path, app.today_toronto() + 2, 3, 'guideshot:' || s.portal || ':' || s.section_slug || ':' || s.page_path, 'task', 'admin', '/admin/guides') on conflict do nothing;
  end if;
end $$;
-- Clearing the queue: given-up and failed shots start again from the first rung.
create function app.guide_shots_retry(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare n integer;
begin
  update app.guide_shot set status = 'due', attempts = 0, next_try_at = now(), last_error = null where status in ('failed', 'given_up');
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'requeued', n);
end $$;
-- Weekly upkeep: the oldest long sections without a recent rewrite are queued; the shots are synced.
create function app.guides_upkeep_tick() returns jsonb
language plpgsql security definer set search_path = app as $$
declare n integer := 0;
begin
  perform app.guide_shots_sync();
  if app.setting_bool('guide_rewrite_on', true) and extract(isodow from app.today_toronto()) = 1 then
    insert into app.guide_rewrite (section_id, note)
    select g.id, 'Weekly upkeep: make it plainer and shorter' from app.guide_section g
    where length(g.body_md) > 1200 and not exists (select 1 from app.guide_rewrite r where r.section_id = g.id and (r.status in ('queued', 'written') or r.created_at > now() - interval '90 days'))
    order by g.portal, g.sort limit app.setting_num('guide_rewrite_per_week', 2)::integer on conflict do nothing;
    get diagnostics n = row_count;
  end if;
  return jsonb_build_object('queued', n);
end $$;
create function app.guides_admin(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'sections', (select jsonb_agg(jsonb_build_object('id', id, 'portal', portal, 'title', title, 'chars', length(body_md)) order by portal, sort) from app.guide_section),
    'rewrites', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'title', g.title, 'portal', g.portal, 'note', r.note, 'status', r.status, 'source', r.source, 'draft', left(r.draft_md, 600), 'created_at', r.created_at) order by r.created_at desc), '[]')
      from (select * from app.guide_rewrite order by created_at desc limit 30) r join app.guide_section g on g.id = r.section_id),
    'shots', (select jsonb_build_object('current', count(*) filter (where status = 'current'), 'due', count(*) filter (where status = 'due'), 'failed', count(*) filter (where status = 'failed'), 'given_up', count(*) filter (where status = 'given_up')) from app.guide_shot),
    'problems', (select coalesce(jsonb_agg(jsonb_build_object('path', page_path, 'section', section_slug, 'status', status, 'attempts', attempts, 'next_try_at', next_try_at, 'error', last_error) order by next_try_at), '[]')
      from (select * from app.guide_shot where status in ('failed', 'given_up') order by next_try_at limit 30) x)) $$;

-- ------------------------------------------------------------------ partner CRM sync
create table app.crm_link (
  lead_id     uuid primary key references app.lead (id) on delete cascade,
  external_id text,
  synced_at   timestamptz,
  synced_hash text,
  attempts    integer not null default 0,
  error       text
);
alter table app.crm_link enable row level security;
revoke all on app.crm_link from public, anon, authenticated;
-- What the CRM gets: no message text, only the contact, the kind, the device and value, the status and the owner.
create function app.crm_payload(l app.lead) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('id', l.id, 'name', l.name, 'email', l.email, 'phone', l.phone, 'kind', l.kind, 'company', l.company, 'device', l.device ->> 'model_name', 'value_cents', l.value_cents,
    'status', l.status, 'intent', l.intent_level, 'owner', (select name from app.staff where id = l.owner_id), 'created_at', l.created_at) $$;
create function app.crm_take(p_limit integer) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('lead_id', x.id, 'external_id', x.external_id, 'hash', x.h, 'body', x.body)), '[]') from (
    select l.id, c.external_id, md5(app.crm_payload(l)::text) h, app.crm_payload(l) body from app.lead l left join app.crm_link c on c.lead_id = l.id
    where app.setting_bool('crm_sync_on', true) and l.status <> 'spam' and l.created_at > now() - interval '180 days' and coalesce(c.attempts, 0) < 5
      and (c.synced_hash is distinct from md5(app.crm_payload(l)::text)) order by l.created_at desc limit least(p_limit, 50)) x $$;
create function app.crm_result(p jsonb) returns void language sql security definer set search_path = app as $$
  insert into app.crm_link (lead_id, external_id, synced_at, synced_hash, attempts, error)
  select (p ->> 'lead_id')::uuid, p ->> 'external_id', case when (p ->> 'ok')::boolean then now() end, case when (p ->> 'ok')::boolean then p ->> 'hash' end, case when (p ->> 'ok')::boolean then 0 else 1 end, left(p ->> 'error', 300)
  where exists (select 1 from app.lead where id = (p ->> 'lead_id')::uuid)
  on conflict (lead_id) do update set external_id = coalesce(excluded.external_id, app.crm_link.external_id), synced_at = coalesce(excluded.synced_at, app.crm_link.synced_at),
    synced_hash = coalesce(excluded.synced_hash, app.crm_link.synced_hash), attempts = case when (p ->> 'ok')::boolean then 0 else app.crm_link.attempts + 1 end, error = excluded.error $$;
create function app.crm_status(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('on', app.setting_bool('crm_sync_on', true), 'synced', count(*) filter (where synced_at is not null), 'failing', count(*) filter (where attempts > 0), 'last', max(synced_at)) from app.crm_link $$;

-- ------------------------------------------------------------------ French pages
create table app.model_intro_fr (
  model_id    uuid primary key references app.device_model (id) on delete cascade,
  body        text not null check (length(body) between 40 and 700),
  status      text not null default 'written' check (status in ('written', 'approved', 'rejected')),
  source      text not null check (source in ('ai', 'admin')),
  decided_by  uuid references app.staff (id) on delete set null,
  updated_at  timestamptz not null default now()
);
create index model_intro_fr_decided on app.model_intro_fr (decided_by);
alter table app.model_intro_fr enable row level security;
revoke all on app.model_intro_fr from public, anon, authenticated;
-- Models with an approved English opening and no French one yet, for the translation job.
create function app.fr_intro_take(p_limit integer) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('model_id', m.id, 'name', m.name, 'intro', m.intro)), '[]') from (
    select * from app.device_model m where m.active and m.intro is not null and app.setting_bool('lang_fr_on', true) and not exists (select 1 from app.model_intro_fr f where f.model_id = m.id) order by m.sort limit least(p_limit, 5)) m $$;
create function app.fr_intro_written(p jsonb) returns void language sql security definer set search_path = app as $$
  insert into app.model_intro_fr (model_id, body, source) values ((p ->> 'model_id')::uuid, left(p ->> 'body', 700), 'ai') on conflict (model_id) do nothing $$;
create function app.fr_intro_decide(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  if nullif(trim(p ->> 'body'), '') is not null then
    if length(trim(p ->> 'body')) not between 40 and 700 or trim(p ->> 'body') ~ ('[' || chr(8212) || chr(8211) || ']') then raise exception 'Write 40 to 700 letters, without long dashes.' using errcode = 'P0001'; end if;
    update app.model_intro_fr set body = trim(p ->> 'body'), source = 'admin' where model_id = (p ->> 'model_id')::uuid;
  end if;
  update app.model_intro_fr set status = case when (p ->> 'approve')::boolean then 'approved' else 'rejected' end, decided_by = app.staff_now(), updated_at = now() where model_id = (p ->> 'model_id')::uuid;
  if not found then raise exception 'That opening was not found.' using errcode = 'P0001'; end if;
  insert into app.indexnow_queue (path) select '/fr/valeur/' || slug from app.device_model where id = (p ->> 'model_id')::uuid;
  return jsonb_build_object('ok', true);
end $$;
create function app.fr_intros_list(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('on', app.setting_bool('lang_fr_on', true), 'rows', coalesce((select jsonb_agg(jsonb_build_object('model_id', f.model_id, 'name', m.name, 'slug', m.slug, 'body', f.body, 'status', f.status, 'source', f.source) order by f.status = 'written' desc, m.name)
    from app.model_intro_fr f join app.device_model m on m.id = f.model_id), '[]')) $$;
create function app.fr_intro(p_slug text) returns text language sql stable security definer set search_path = app as $$
  select f.body from app.model_intro_fr f join app.device_model m on m.id = f.model_id where m.slug = p_slug and f.status = 'approved' $$;

-- ------------------------------------------------------------------ the finance model
create table app.finance_assumption (
  key    text primary key check (key ~ '^[a-z_]{3,40}$'),
  label  text not null,
  unit   text not null check (unit in ('devices', 'cents', 'pct')),
  value  numeric not null check (value >= 0),
  sort   integer not null
);
-- your defaults, confirm: they are a starting point for the model, not facts
insert into app.finance_assumption values
  ('devices_start', 'Devices bought in the first month', 'devices', 40, 1),
  ('growth_pct', 'Growth in devices bought, each month', 'pct', 8, 2),
  ('avg_buy_cents', 'Average payout per device', 'cents', 22000, 3),
  ('shop_share_pct', 'Share of devices sold in our shop (the rest wholesale)', 'pct', 40, 4),
  ('shop_margin_pct', 'Shop margin over the payout', 'pct', 35, 5),
  ('wholesale_margin_pct', 'Wholesale margin over the payout', 'pct', 12, 6),
  ('shipping_cents', 'Shipping and handling per device', 'cents', 1500, 7),
  ('fixed_cents', 'Fixed costs each month (staff, rent, software)', 'cents', 400000, 8),
  ('marketing_cents', 'Marketing each month', 'cents', 150000, 9);
create table app.finance_actual (
  month       date primary key check (extract(day from month) = 1),
  devices     integer not null,
  bought_cents bigint not null,
  sold_cents  bigint not null,
  costs_cents bigint not null,
  taken_at    timestamptz not null default now()
);
alter table app.finance_assumption enable row level security; alter table app.finance_actual enable row level security;
revoke all on app.finance_assumption, app.finance_actual from public, anon, authenticated;
create function app.fa(p_key text) returns numeric language sql stable security definer set search_path = app as $$ select value from app.finance_assumption where key = p_key $$;
-- 24 months from this month: devices grow by the rate; revenue is the payout plus the blended margin; costs are
-- shipping per device, fixed and marketing.
create function app.finance_forecast() returns table (month date, devices integer, bought_cents bigint, sold_cents bigint, costs_cents bigint, net_cents bigint)
language sql stable security definer set search_path = app as $$
  with s as (select date_trunc('month', now() at time zone 'America/Toronto')::date m0,
    (app.fa('shop_share_pct') / 100) * (app.fa('shop_margin_pct') / 100) + (1 - app.fa('shop_share_pct') / 100) * (app.fa('wholesale_margin_pct') / 100) margin),
  g as (select (s.m0 + make_interval(months => i))::date as month, round(app.fa('devices_start') * power(1 + app.fa('growth_pct') / 100, i))::integer devices, s.margin from s, generate_series(0, 23) i)
  select g.month, g.devices, (devices * app.fa('avg_buy_cents'))::bigint, round(devices * app.fa('avg_buy_cents') * (1 + margin))::bigint,
    (devices * app.fa('shipping_cents') + app.fa('fixed_cents') + app.fa('marketing_cents'))::bigint,
    (round(devices * app.fa('avg_buy_cents') * (1 + margin)) - devices * app.fa('avg_buy_cents') - devices * app.fa('shipping_cents') - app.fa('fixed_cents') - app.fa('marketing_cents'))::bigint
  from g $$;
-- Monthly job: last month's actuals from paid devices, shop sales and the statement's money out (expenses, commissions).
create function app.finance_actuals_job() returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_month date := (date_trunc('month', now() at time zone 'America/Toronto') - interval '1 month')::date; st jsonb;
begin
  if extract(day from now() at time zone 'America/Toronto') < app.setting_num('finance_actuals_day', 2) then return jsonb_build_object('taken', false); end if;
  st := app.statement_lines(v_month);
  insert into app.finance_actual (month, devices, bought_cents, sold_cents, costs_cents)
  values (v_month,
    (select count(*) from app.sale_device sd join app.sale s on s.id = sd.sale_id where s.status in ('paid_out', 'closed') and not sd.missing
      and s.paid_at >= v_month::timestamp at time zone 'America/Toronto' and s.paid_at < (v_month + interval '1 month')::timestamp at time zone 'America/Toronto'),
    coalesce((select sum((l ->> 'cents')::bigint) from jsonb_array_elements(st -> 'lines') l where l ->> 'gl' in ('5000', '5010')), 0),
    coalesce((select sum((l ->> 'cents')::bigint) from jsonb_array_elements(st -> 'lines') l where l ->> 'side' = 'in'), 0),
    coalesce((select sum((l ->> 'cents')::bigint) from jsonb_array_elements(st -> 'lines') l where l ->> 'side' = 'out' and l ->> 'gl' not in ('5000', '5010')), 0))
  on conflict (month) do update set devices = excluded.devices, bought_cents = excluded.bought_cents, sold_cents = excluded.sold_cents, costs_cents = excluded.costs_cents, taken_at = now();
  return jsonb_build_object('taken', true, 'month', v_month);
end $$;
create function app.finance_model(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'assumptions', (select jsonb_agg(to_jsonb(a) order by sort) from app.finance_assumption a),
    'forecast', (select jsonb_agg(to_jsonb(f) order by f.month) from app.finance_forecast() f),
    'actuals', (select coalesce(jsonb_agg(jsonb_build_object('month', month, 'devices', devices, 'bought_cents', bought_cents, 'sold_cents', sold_cents, 'costs_cents', costs_cents, 'net_cents', sold_cents - bought_cents - costs_cents) order by month desc), '[]') from app.finance_actual)) $$;
create function app.finance_assumption_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare a app.finance_assumption;
begin
  select * into a from app.finance_assumption where key = p ->> 'key';
  if a.key is null then raise exception 'That assumption was not found.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'value', '') !~ '^[0-9]+(\.[0-9]+)?$' or (a.unit = 'pct' and (p ->> 'value')::numeric > 100) then raise exception 'Give a number (a percent is 0 to 100).' using errcode = 'P0001'; end if;
  update app.finance_assumption set value = (p ->> 'value')::numeric where key = a.key;
  insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'finance_assumption_set', a.key, jsonb_build_object('from', a.value, 'to', (p ->> 'value')::numeric));
  return jsonb_build_object('ok', true);
end $$;

insert into app.door_route (route, fn, roles, refusal) values
  ('staff_read:vision_for_sale', 'app.vision_for_sale', array['intake', 'finance'], 'This is for Intake, Finance and administrators.'),
  ('admin_read:guides_admin', 'app.guides_admin', null, null),
  ('admin_read:guide_rewrite_get', 'app.guide_rewrite_get', null, null),
  ('admin_do:guide_rewrite_queue', 'app.guide_rewrite_queue', null, null),
  ('admin_do:guide_rewrite_decide', 'app.guide_rewrite_decide', null, null),
  ('admin_do:guide_shots_retry', 'app.guide_shots_retry', null, null),
  ('admin_read:crm_status', 'app.crm_status', null, null),
  ('admin_read:fr_intros_list', 'app.fr_intros_list', null, null),
  ('admin_do:fr_intro_decide', 'app.fr_intro_decide', null, null),
  ('staff_read:finance_model', 'app.finance_model', array['finance'], 'This is for Finance and administrators.'),
  ('admin_do:finance_assumption_set', 'app.finance_assumption_set', null, null);

revoke all on function app.vision_on_document(), app.vision_take(integer), app.vision_result(jsonb), app.vision_for_sale(jsonb), app.guide_rewrite_queue(jsonb), app.guide_rewrite_take(integer), app.guide_rewrite_written(jsonb),
  app.guide_rewrite_decide(jsonb), app.guide_rewrite_get(jsonb), app.guide_shots_sync(), app.guide_shots_take(integer), app.guide_shot_result(jsonb), app.guide_shots_retry(jsonb), app.guides_upkeep_tick(), app.guides_admin(jsonb),
  app.crm_payload(app.lead), app.crm_take(integer), app.crm_result(jsonb), app.crm_status(jsonb), app.fr_intro_take(integer), app.fr_intro_written(jsonb), app.fr_intro_decide(jsonb), app.fr_intros_list(jsonb), app.fr_intro(text),
  app.fa(text), app.finance_forecast(), app.finance_actuals_job(), app.finance_model(jsonb), app.finance_assumption_set(jsonb) from public, anon, authenticated;
grant execute on function app.vision_take(integer), app.vision_result(jsonb), app.guide_rewrite_take(integer), app.guide_rewrite_written(jsonb), app.guide_shots_take(integer), app.guide_shot_result(jsonb), app.guides_upkeep_tick(),
  app.crm_take(integer), app.crm_result(jsonb), app.fr_intro_take(integer), app.fr_intro_written(jsonb), app.fr_intro(text), app.finance_actuals_job() to service_role;
update app.schema_marker set version = 50, applied_at = now();
